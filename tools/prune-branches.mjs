// 병합을 마친 PR 의 갈래와 worktree 를 이 PC 에서 치운다. 갈래 · worktree 가 쌓이지 않게 한다.
//
// 쓰는 법:  node tools/prune-branches.mjs           (치운다)
//           node tools/prune-branches.mjs --dry     (치울 것만 보여 준다)
//           node tools/prune-branches.mjs --quiet   (지운 것만 찍는다. 세션 시작 훅용이라 남긴 까닭까지 찍으면 세션마다 소음이 된다)
//
// 지우는 것: PR 이 병합됐고, 로컬 갈래 끝이 그 PR 의 마지막 커밋과 같은 갈래 (squash 병합이라 `git branch --merged` 로는 못 가린다).
//   - 그 갈래가 worktree 에 걸려 있으면 worktree 도 지운다. 단 아래면 남긴다:
//     고치고 커밋하지 않은 파일이 있다 · 최근 IDLE_HOURS 안에 바뀐 파일이 있다 (다른 세션이 아직 그 폴더에서 일하는 중일 수 있다)
//   - 원격 갈래가 남아 있고 끝이 같으면 원격도 지운다 (automerge 가 놓친 것).
//   - 본 저장소 옆 `<저장소>-*` 폴더 가운데 worktree 로 등록되지 않은 빈 폴더 (지울 때 다른 세션이 열어 두어 껍데기만 남은 것).
//     안에 node_modules 연결 하나만 남은 것도 지운다. 아직 그 세션이 열려 있으면 지워지지 않으니 다음에 다시 해 본다.
// 남기는 것: main · 지금 체크아웃한 갈래 · PR 이 없거나 열렸거나 닫힌(병합 안 됨) 갈래 · PR 뒤에 커밋을 더한 갈래.
//
// worktree 의 node_modules 는 본 저장소 node_modules 로 가는 연결(정션)이다. 그대로 지우면 따라 들어가 본 저장소 것을 지울 수 있어
// 연결만 먼저 끊는다.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, rmdirSync, statSync, unlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const IDLE_HOURS = 3;
const SKIP_DIRS = new Set([".git", "node_modules", "target", "dist"]);
const dry = process.argv.includes("--dry");
const quiet = process.argv.includes("--quiet");

const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const tryGit = (...a) => { try { return git(...a); } catch { return null; } };
const said = [];
const say = (s) => said.push(s);
const keep = (s) => { if (!quiet) said.push(s); };

try { git("fetch", "--prune", "--quiet", "origin"); } catch { /* 망이 없으면 지난 원격 상태로 본다 */ }

let merged;
try {
  merged = JSON.parse(execFileSync("gh", ["pr", "list", "--state", "merged", "--limit", "200", "--json", "number,headRefName,headRefOid,isCrossRepository"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
} catch (e) {
  if (!quiet) console.error("gh 로 병합된 PR 을 읽지 못해 아무것도 지우지 않는다:", e.message.split("\n")[0]);
  process.exit(0);
}
// 같은 갈래 이름이 PR 여럿에 쓰였으면 가장 최근 PR 을 본다
const prOf = new Map();
for (const p of merged) if (!p.isCrossRepository && !(prOf.get(p.headRefName)?.number > p.number)) prOf.set(p.headRefName, p);

// worktree 목록: 갈래 → 폴더
const wtOf = new Map();
const wtDirs = new Set();
const here = resolve(git("rev-parse", "--show-toplevel"));
const main = dirname(resolve(git("rev-parse", "--path-format=absolute", "--git-common-dir")));
let path = null;
for (const line of git("worktree", "list", "--porcelain").split("\n")) {
  if (line.startsWith("worktree ")) wtDirs.add(path = resolve(line.slice(9)));
  else if (line.startsWith("branch refs/heads/")) wtOf.set(line.slice(18), path);
}

const branches = git("for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads").split("\n").filter(Boolean).map((l) => l.split(" "));
const remotes = new Map(git("for-each-ref", "--format=%(refname:short) %(objectname)", "refs/remotes/origin").split("\n").filter(Boolean).map((l) => l.split(" ")).map(([r, s]) => [r.slice(7), s]));
const current = tryGit("branch", "--show-current");

for (const [name, sha] of branches) {
  if (name === "main" || name === current) continue;
  const pr = prOf.get(name);
  if (!pr) continue;
  if (pr.headRefOid !== sha) { keep(`남김 ${name}: #${pr.number} 병합 뒤 커밋이 더 있다`); continue; }

  const wt = wtOf.get(name);
  if (wt) {
    if (wt === here) continue;
    const why = busy(wt);
    if (why) { keep(`남김 ${name} (${wt}): ${why}`); continue; }
    // 그 폴더에서 vite 가 돌면 잠긴 파일 때문에 지우다 만다. 그러면 갈래도 남긴다
    const err = dry ? null : removeWorktree(wt);
    if (err) { say(`남김 ${name} (${wt}): worktree 를 지우지 못했다. ${err}`); continue; }
  }
  if (!dry) git("branch", "-D", name);
  say(`${dry ? "지울" : "지움"} ${name} (#${pr.number})${wt ? ` · worktree ${wt}` : ""}`);
}

// 원격에 남은 병합된 갈래 (로컬 갈래가 없던 것 포함)
for (const [name, sha] of remotes) {
  const pr = prOf.get(name);
  if (name === "HEAD" || name === "main" || !pr || pr.headRefOid !== sha) continue;
  if (!dry) { try { git("push", "--quiet", "origin", "--delete", name); } catch { continue; } }
  say(`${dry ? "지울" : "지움"} 원격 ${name} (#${pr.number})`);
}

if (!dry) tryGit("worktree", "prune");
sweepShells();
if (said.length || !quiet) console.log(said.length ? `갈래 정리:\n- ${said.join("\n- ")}` : "갈래 정리: 치울 것이 없다");

// 다른 세션이 쓰는 중일 수 있으면 그 까닭을 준다
function busy(dir) {
  if (!existsSync(dir)) return null;
  const dirty = tryGit("-C", dir, "status", "--porcelain");
  if (dirty === null) return "git 상태를 읽지 못했다";
  if (dirty) return "커밋하지 않은 변경이 있다";
  const since = Date.now() - IDLE_HOURS * 3600e3;
  const recent = newest(dir, since);
  return recent ? `${IDLE_HOURS}시간 안에 바뀐 파일이 있다 (${recent})` : null;
}

function newest(dir, since) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) { const hit = newest(p, since); if (hit) return hit; }
    else if (statSync(p).mtimeMs > since) return p;
  }
  return null;
}

function removeWorktree(dir) {
  const nm = join(dir, "node_modules");
  // 연결(정션 · 심볼릭 링크)만 끊는다. 진짜 폴더면 worktree remove 가 그 worktree 것만 지운다
  try {
    if (existsSync(nm) && lstatSync(nm).isSymbolicLink()) unlinkSync(nm);
    git("worktree", "remove", dir);
    return null;
  } catch (e) {
    return (e.stderr?.toString() || e.message).trim().split("\n")[0];
  }
}

// worktree 를 지울 때 다른 세션이 그 폴더를 열어 두면 빈 껍데기 폴더가 남는다
function sweepShells() {
  const parent = dirname(main);
  const prefix = `${basename(main)}-`;
  for (const e of readdirSync(parent, { withFileTypes: true })) {
    const dir = resolve(parent, e.name);
    if (!e.isDirectory() || !e.name.startsWith(prefix) || wtDirs.has(dir)) continue;
    const inside = readdirSync(dir, { withFileTypes: true });
    const onlyLink = inside.length === 1 && inside[0].name === "node_modules" && inside[0].isSymbolicLink();
    if (inside.length && !onlyLink) continue;
    // 방금 만들어 아직 worktree 로 등록되기 전일 수 있다
    if (Date.now() - statSync(dir).mtimeMs < 10 * 60e3) continue;
    if (dry) { say(`지울 빈 폴더 ${dir}`); continue; }
    try {
      if (onlyLink) unlinkSync(join(dir, "node_modules"));
      rmdirSync(dir);
      say(`지움 빈 폴더 ${dir}`);
    } catch {
      keep(`남김 빈 폴더 ${dir}: 다른 프로그램이 열어 두었다`);
    }
  }
}

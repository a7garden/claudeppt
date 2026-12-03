// 옛 이름에서 옮기기 (2026.12.03). ClaudePPT(줄여 cppt)를 Decko 로 바꾸며 옛 이름으로 남은 데이터를 새 이름으로 옮긴다.
//
//   앱    앱 데이터(%APPDATA%) · 화면 저장소(%LOCALAPPDATA%, WebView2 의 localStorage 가 여기 있다) · 추가 기능 · 에이전트 스킬
//         실행 파일이 뜰 때마다 (main.rs app). 옛 폴더가 없으면 파일 몇 개만 보고 끝난다
//   덱    .claudeppt/ · git 의 refs/cppt/ · cppt/ 갈래 · 상태 파일 · .gitignore · .gitattributes · 쪽 글에 남은 옛 이름
//         덱을 열 때(deck_upgrade) · CLI 가 덱을 고를 때 · 앱이 뜬 뒤 아는 덱 모두(sweep). 옮긴 것이 있으면 한 판으로 남긴다
//   읽기  지난 판의 작성자 이름 · 옛 추가 기능 꾸러미(.cppx) · 저장 폴더 기본값
//
// 옛 이름은 이 파일과 화면 쪽 legacy.ts 에만 둔다. 모두 옮겨 간 뒤 두 파일과 부르는 곳을 지운다.
// 개발 실행(디버그 빌드)은 옮기지 않는다. 개발 PC 에서 사용자가 아직 옛 앱을 쓰는 동안 개발판이 그 앱의 데이터 · 덱 · 스킬을 옮겨 가면 옛 앱이 깨진다.
// 옮기기는 배포판이 처음 뜰 때 한다. 시험(cargo test)은 옮기기를 그대로 돈다.
// 옮기지 않는 것
//   서명 머리(trust.rs DOMAIN · sync.rs PROP_DOMAIN 들)   지난 서명 기록이 그 글을 섞어 서명했다. 바꾸면 모든 덱의 서명 이력이 깨진다
//   저장 폴더(문서\ClaudePPT)                             사용자 문서다. 그 자리를 그대로 이어 쓴다 (library). 옮기면 가지 · 작업 사본의 git 연결이 끊긴다

use crate::{hidden, vcs};
use serde_json::Value;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

const OLD_IDENT: &str = "com.seesun.claudeppt";
const OLD_EXE: &str = "claudeppt.exe";
const OLD_STATE: &str = ".claudeppt";
const OLD_LIBRARY: &str = "ClaudePPT";
const OLD_AUTHOR: &str = "ClaudePPT";
const OLD_SKILL: &str = "claudeppt";
const OLD_WRAPPER: &str = "cppt";
const OLD_GIT_FILES: [&str; 3] = ["chain", "sent", "mailbox-seen"];
/// 개발 실행이면 옮기지 않는다 (머리말)
const fn off() -> bool {
	cfg!(debug_assertions) && !cfg!(test)
}

/// 옮긴 판의 이름. 판 목록에 그대로 보인다
const MESSAGE: &str = "이름을 Decko 로 바꾼다";

/// 쪽 글 · deck.json · 앱 상태 JSON 에 남은 옛 이름. 화면 쪽 legacy.ts 의 옛 내보내기와 짝이다
const TEXT: &[(&str, &str)] = &[
	("\"claudeppt/1\"", "\"decko/1\""),
	(".claudeppt/", ".decko/"),
	("jump.claudeppt.invalid", "jump.decko.invalid"),
	("cpptReady", "deckoReady"),
	("cpptPoster", "deckoPoster"),
	("__cpptLive", "__deckoLive"),
	("data-cppt-", "data-decko-"),
];
const IGNORE: &[(&str, &str)] = &[(".claudeppt/", ".decko/")];
const ATTRS: &[(&str, &str)] = &[("ClaudePPT merge-deck", "Decko merge-deck"), ("merge=cpptdeck", "merge=decko")];
/// 고쳐 쓸 글 파일. 그림 · 글꼴 · PPTX 는 건드리지 않는다
const TEXT_EXT: &[&str] = &["html", "htm", "css", "js", "mjs", "json", "svg"];
const TEXT_MAX: u64 = 8 * 1024 * 1024;

// ── 앱 ──

/// 실행 파일이 뜰 때: 앱 데이터 · 화면 저장소 · 추가 기능 · 스킬을 옮긴다.
/// 옛 앱이 떠 있으면 그 앱이 폴더를 쓰는 중이라 다음에 뜰 때로 미룬다 (설치 프로그램이 옛 앱을 끄고 지운 뒤 처음 뜬다: windows/hooks.nsh)
pub fn app() {
	if off() {
		return;
	}
	let (Some(roaming), Some(local)) = (dirs::data_dir(), dirs::data_local_dir()) else { return };
	let (old_roaming, old_local) = (roaming.join(OLD_IDENT), local.join(OLD_IDENT));
	if (old_roaming.exists() || old_local.exists()) && !old_running(&old_roaming) {
		let data = crate::control::data_dir();
		if move_dir(&old_roaming, &data) {
			links(&data);
			worktrees(&data);
			for e in std::fs::read_dir(data.join("extensions")).into_iter().flatten().flatten() {
				extension(&e.path());
			}
		}
		move_dir(&old_local, &local.join(crate::control::IDENT));
	}
	skills();
}

/// 옛 앱(claudeppt.exe)이 떠 있나. 떠 있는 동안 control.json 에 pid 를 적어 둔다 (control.rs)
fn old_running(old_roaming: &Path) -> bool {
	let Some(pid) = std::fs::read_to_string(old_roaming.join("control.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["pid"].as_u64()) else {
		return false;
	};
	let mut c = Command::new("tasklist");
	hidden(&mut c);
	c.args(["/FI", &format!("PID eq {pid}"), "/FO", "CSV", "/NH"]);
	c.output().is_ok_and(|o| String::from_utf8_lossy(&o.stdout).to_ascii_lowercase().contains(OLD_EXE))
}

/// 옛 폴더를 새 자리로. 새 자리가 없으면 통째로, 있으면 새 자리에 없는 것만 하나씩 (앞서 반쯤 옮겼거나 새 앱이 먼저 만든 때).
/// 새 자리에 이미 같은 이름이 있는 것은 옛 자리에 남긴다(지우지 않는다). 옮긴 것이 있으면 true
fn move_dir(old: &Path, new: &Path) -> bool {
	if !old.is_dir() {
		return false;
	}
	if !new.exists() {
		if let Some(p) = new.parent() {
			let _ = std::fs::create_dir_all(p);
		}
		// 막 꺼진 앱의 WebView2 가 잠깐 폴더를 쥐고 있다 (5초까지 기다린다)
		for _ in 0..20 {
			if std::fs::rename(old, new).is_ok() {
				return true;
			}
			std::thread::sleep(Duration::from_millis(250));
		}
	}
	merge(old, new)
}

/// 새 자리에 없는 것만 옮기고, 양쪽에 같은 이름의 폴더가 있으면 그 안으로 들어가 합친다.
/// 2026.12.03 : 맨 위만 합쳤더니 새 앱이 먼저 만든 빈 work · sian 폴더 때문에 옛 작업 사본(117MB)이 옛 자리에 남았다
fn merge(old: &Path, new: &Path) -> bool {
	let _ = std::fs::create_dir_all(new);
	let mut moved = false;
	for e in std::fs::read_dir(old).into_iter().flatten().flatten() {
		let (from, to) = (e.path(), new.join(e.file_name()));
		if !to.exists() {
			moved |= std::fs::rename(&from, &to).is_ok();
		} else if from.is_dir() && to.is_dir() {
			moved |= merge(&from, &to);
		}
	}
	let _ = std::fs::remove_dir(old);
	moved
}

/// 옮긴 가지 · 작업 사본(git worktree)의 연결을 고친다. 덱 저장소는 사본이 있던 옛 경로를 적어 두고 있어,
/// 그대로 두면 다음 git worktree prune(branch.rs · vcs.rs)이 사본을 없는 것으로 보고 그 기록을 지운다. 사본 안에서 repair 를 부르면 새 경로로 고쳐 적힌다
fn worktrees(data: &Path) {
	for base in ["sian", "work"] {
		for a in std::fs::read_dir(data.join(base)).into_iter().flatten().flatten() {
			for b in std::fs::read_dir(a.path()).into_iter().flatten().flatten() {
				if b.path().join(".git").is_file() {
					let _ = vcs::run(&b.path(), &["worktree", "repair"]);
				}
			}
		}
	}
}

/// 앱 데이터의 JSON(설정의 공유 덱 목록 · 초대 장부)에 남은 옛 초대 링크
fn links(data: &Path) {
	for e in std::fs::read_dir(data).into_iter().flatten().flatten() {
		if e.path().extension().is_some_and(|x| x == "json") {
			edit(&e.path(), &[("claudeppt://", "decko://")]);
		}
	}
}

/// 추가 기능 꾸러미 하나. manifest 의 format 과 코드가 부르는 옛 API 이름(cppt.ui · cppt.slides …)
pub fn extension(dir: &Path) {
	let m = dir.join("manifest.json");
	if !std::fs::read_to_string(&m).is_ok_and(|t| t.contains("\"claudeppt-extension/1\"")) {
		return;
	}
	edit(&m, &[("\"claudeppt-extension/1\"", "\"decko-extension/1\"")]);
	walk(dir, &mut |p| {
		if p.extension().is_some_and(|x| x == "js" || x == "mjs" || x == "html") {
			if let Ok(t) = std::fs::read_to_string(p) {
				let n = api_names(&t);
				if n != t {
					let _ = std::fs::write(p, n);
				}
			}
		}
	});
}

/// 코드 속 `cppt.` → `decko.`. 낱말 가운데(accppt. 같은 것)는 건드리지 않는다
fn api_names(t: &str) -> String {
	let mut out = String::with_capacity(t.len());
	let mut rest = t;
	while let Some(i) = rest.find("cppt.") {
		let before = rest[..i].chars().next_back();
		out.push_str(&rest[..i]);
		out.push_str(if before.is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '$') { "cppt." } else { "decko." });
		rest = &rest[i + 5..];
	}
	out.push_str(rest);
	out
}

/// 에이전트 스킬 「claudeppt」(옛 앱이 깐 것) → 「decko」. 사용자가 그 폴더에 둔 다른 파일이 있으면 폴더는 남는다
fn skills() {
	for (id, _) in crate::cli::SKILL_AGENTS {
		let Some(new) = crate::cli::agent_skill_dir(id) else { continue };
		let old = new.with_file_name(OLD_SKILL);
		if !old.join(OLD_WRAPPER).is_file() {
			continue;
		}
		if !new.join("SKILL.md").exists() {
			let _ = crate::cli::install_skill(Some(new.clone()));
		}
		for f in ["SKILL.md", OLD_WRAPPER] {
			let _ = std::fs::remove_file(old.join(f));
		}
		let _ = std::fs::remove_dir(&old);
	}
}

/// 저장 폴더 기본값은 문서\Decko. 옛 앱이 쓰던 문서\ClaudePPT 만 있으면 그곳을 이어 쓴다
pub fn library(docs: &Path) -> PathBuf {
	let (new, old) = (docs.join("Decko"), docs.join(OLD_LIBRARY));
	if !new.exists() && old.is_dir() { old } else { new }
}

/// 지난 판의 작성자. 옛 앱이 남긴 판은 「ClaudePPT」로 적혀 있다. 화면은 앱이 남긴 판을 「Decko」로 가린다 (History.tsx NOBODY)
pub fn author(a: &str) -> String {
	if a == OLD_AUTHOR { "Decko".into() } else { a.into() }
}

// ── 덱 ──

static DECK: Mutex<()> = Mutex::new(());

/// 덱을 열기 전: 화면이 deck.json 을 읽기 전에 부른다 (store.ts openProject). 옛 판을 쓰는 원격 화면은 부르지 않는다
#[tauri::command(async)]
pub fn deck_upgrade(dir: String) {
	deck(Path::new(&dir));
}

/// 덱 하나를 옮긴다. 옮길 것이 없으면 파일 몇 개만 보고 끝난다
pub fn deck(d: &Path) {
	if off() || !d.join("deck.json").is_file() || !needs(d) {
		return;
	}
	let _l = DECK.lock().unwrap_or_else(|e| e.into_inner());
	if !needs(d) {
		return;
	}
	move_dir(&d.join(OLD_STATE), &d.join(".decko"));
	// 새 자리에 같은 이름이 있어 못 옮긴 것은 .decko 안으로. 공유 서버는 .decko 만 팀원에게 감춘다(collab.rs). 밖에 두면 지난 대화 기록이 팀원에게 보인다
	if d.join(OLD_STATE).exists() {
		let _ = std::fs::rename(d.join(OLD_STATE), d.join(".decko").join("claudeppt-old"));
	}
	let g = vcs::git_dir(d);
	for f in OLD_GIT_FILES {
		let (old, new) = (g.join(format!("claudeppt-{f}.json")), g.join(format!("decko-{f}.json")));
		if old.exists() && !new.exists() {
			let _ = std::fs::rename(&old, &new);
		}
	}
	let git = d.join(".git").exists();
	if git {
		refs(d);
	}
	edit(&d.join(".gitignore"), IGNORE);
	edit(&d.join(".gitattributes"), ATTRS);
	walk(d, &mut |p| {
		let ext = p.extension().and_then(|x| x.to_str()).map(str::to_ascii_lowercase).unwrap_or_default();
		if TEXT_EXT.contains(&ext.as_str()) && std::fs::metadata(p).is_ok_and(|m| m.len() <= TEXT_MAX) {
			edit(p, TEXT);
		}
	});
	if git {
		let _ = vcs::vcs_commit(d.to_string_lossy().into(), MESSAGE.into(), None);
	}
}

/// 옮길 것이 남았나. 열 때마다 부르므로 git 을 띄우지 않고 파일만 본다
fn needs(d: &Path) -> bool {
	let has = |p: PathBuf, s: &str| std::fs::read_to_string(p).is_ok_and(|t| t.contains(s));
	let g = vcs::git_dir(d);
	let c = common_dir(&g);
	d.join(OLD_STATE).exists()
		|| has(d.join("deck.json"), "\"claudeppt/1\"")
		|| has(d.join(".gitignore"), ".claudeppt/")
		|| has(d.join(".gitattributes"), "cpptdeck")
		|| c.join("refs").join("cppt").exists()
		|| c.join("refs").join("heads").join("cppt").exists()
		|| has(c.join("packed-refs"), " refs/cppt/")
		|| has(c.join("packed-refs"), " refs/heads/cppt/")
		|| has(c.join("config"), "cpptBy")
		|| OLD_GIT_FILES.iter().any(|f| g.join(format!("claudeppt-{f}.json")).exists())
}

/// 갈래 · 작업 사본의 git 폴더는 본 저장소의 일부만 가진다. ref · 설정은 commondir 이 가리키는 곳에 있다
fn common_dir(g: &Path) -> PathBuf {
	match std::fs::read_to_string(g.join("commondir")) {
		Ok(c) => {
			let p = PathBuf::from(c.trim());
			if p.is_absolute() { p } else { g.join(p) }
		}
		Err(_) => g.to_path_buf(),
	}
}

/// refs/cppt/* → refs/decko/* · 갈래 cppt/* → decko/* · 갈래 설정의 만든 이(cpptBy → deckoBy)
fn refs(d: &Path) {
	let Ok(out) = vcs::run(d, &["for-each-ref", "--format=%(refname)%09%(objectname)", "refs/cppt/", "refs/heads/cppt/"]) else { return };
	let mut tx = String::new();
	for l in out.lines() {
		let Some((r, oid)) = l.split_once('\t') else { continue };
		if let Some(b) = r.strip_prefix("refs/heads/cppt/") {
			// 갈래는 이름을 바꾼다. 갈래 설정(branch.<갈래>.*)과 그 갈래를 연 작업 폴더의 HEAD 가 함께 따라온다
			let _ = vcs::run(d, &["branch", "-m", &format!("cppt/{b}"), &format!("decko/{b}")]);
		} else if let Some(t) = r.strip_prefix("refs/cppt/") {
			tx.push_str(&format!("update refs/decko/{t} {oid}\ndelete {r} {oid}\n"));
		}
	}
	if !tx.is_empty() {
		let mut c = vcs::git(d);
		c.args(["update-ref", "--stdin"]).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null());
		if let Ok(mut ch) = c.spawn() {
			if let Some(mut i) = ch.stdin.take() {
				let _ = i.write_all(tx.as_bytes());
			}
			let _ = ch.wait();
		}
	}
	if let Ok(out) = vcs::run(d, &["config", "--get-regexp", r"^branch\..*\.cpptby$"]) {
		for l in out.lines() {
			let Some((k, v)) = l.split_once(' ') else { continue };
			let Some(base) = k.strip_suffix("cpptby") else { continue };
			let _ = vcs::run(d, &["config", &format!("{base}deckoBy"), v]);
			let _ = vcs::run(d, &["config", "--unset", k]);
		}
	}
	// 낱개 ref 를 지운 뒤 빈 폴더가 남으면 needs 가 다음에도 옮길 것이 있다고 본다
	let c = common_dir(&vcs::git_dir(d));
	for p in [c.join("refs").join("cppt"), c.join("refs").join("heads").join("cppt"), c.join("logs").join("refs").join("cppt"), c.join("logs").join("refs").join("heads").join("cppt")] {
		remove_empty(&p);
	}
}

fn remove_empty(p: &Path) {
	for e in std::fs::read_dir(p).into_iter().flatten().flatten() {
		if e.path().is_dir() {
			remove_empty(&e.path());
		}
	}
	let _ = std::fs::remove_dir(p);
}

/// 덱 안의 파일을 훑는다. git 저장소 · 내보낸 파일은 빼고
fn walk(d: &Path, f: &mut dyn FnMut(&Path)) {
	for e in std::fs::read_dir(d).into_iter().flatten().flatten() {
		let p = e.path();
		let name = e.file_name();
		if p.is_dir() {
			if name != ".git" && name != "releases" && name != "node_modules" {
				walk(&p, f);
			}
		} else {
			f(&p);
		}
	}
}

/// 파일 하나의 글을 바꾼다. 바뀐 것이 없으면 쓰지 않는다 (수정 시각 · 폴더 감시가 그대로)
fn edit(p: &Path, pairs: &[(&str, &str)]) {
	let Ok(t) = std::fs::read_to_string(p) else { return };
	let mut n = t.clone();
	for (a, b) in pairs {
		if n.contains(a) {
			n = n.replace(a, b);
		}
	}
	if n != t {
		let _ = std::fs::write(p, n);
	}
}

/// 앱이 뜬 뒤: 아는 덱(저장 폴더 · 최근 목록 · 공유 덱 목록 · 가지 작업 폴더)을 차례로 옮긴다. 화면을 막지 않게 따로 돈다
pub fn sweep() {
	if off() {
		return;
	}
	std::thread::spawn(|| {
		let data = crate::control::data_dir();
		let read = |n: &str| std::fs::read_to_string(data.join(n)).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null);
		let settings = read("settings.json");
		let docs = dirs::document_dir().unwrap_or_else(|| dirs::home_dir().unwrap_or_default());
		let lib = settings["library"].as_str().filter(|x| !x.is_empty()).map(PathBuf::from).unwrap_or_else(|| library(&docs));
		let mut decks: Vec<PathBuf> = std::fs::read_dir(&lib).into_iter().flatten().flatten().map(|e| e.path()).collect();
		decks.extend(settings["recent"].as_array().into_iter().flatten().filter_map(Value::as_str).map(PathBuf::from));
		decks.extend(read("sync-decks.json").as_object().into_iter().flat_map(|m| m.values()).filter_map(Value::as_str).map(PathBuf::from));
		for e in std::fs::read_dir(data.join("sian")).into_iter().flatten().flatten() {
			decks.extend(std::fs::read_dir(e.path()).into_iter().flatten().flatten().map(|x| x.path()));
		}
		decks.sort();
		decks.dedup();
		for d in decks {
			deck(&d);
		}
	});
}

#[cfg(test)]
mod tests {
	use super::*;

	fn tmp(name: &str) -> PathBuf {
		let d = std::env::temp_dir().join(format!("decko-legacy-{name}-{}", uuid::Uuid::new_v4().simple()));
		std::fs::create_dir_all(&d).unwrap();
		d
	}

	#[test]
	fn api_names_only_whole_words() {
		assert_eq!(api_names("cppt.ui.notify(1); self.cppt.slides; accppt.x; $cppt.y"), "decko.ui.notify(1); self.decko.slides; accppt.x; $cppt.y");
	}

	#[test]
	fn library_keeps_old_folder() {
		let d = tmp("lib");
		assert_eq!(library(&d), d.join("Decko"));
		std::fs::create_dir_all(d.join("ClaudePPT")).unwrap();
		assert_eq!(library(&d), d.join("ClaudePPT"), "옛 폴더만 있으면 이어 쓴다");
		std::fs::create_dir_all(d.join("Decko")).unwrap();
		assert_eq!(library(&d), d.join("Decko"));
		let _ = std::fs::remove_dir_all(d);
	}

	#[test]
	fn move_dir_merges() {
		let d = tmp("move");
		let (old, new) = (d.join("old"), d.join("new"));
		std::fs::create_dir_all(old.join("sub")).unwrap();
		std::fs::write(old.join("a.json"), "old a").unwrap();
		std::fs::write(old.join("b.json"), "old b").unwrap();
		std::fs::create_dir_all(&new).unwrap();
		std::fs::write(new.join("a.json"), "new a").unwrap();
		assert!(move_dir(&old, &new));
		assert_eq!(std::fs::read_to_string(new.join("a.json")).unwrap(), "new a", "새 자리에 있는 것은 덮지 않는다");
		assert_eq!(std::fs::read_to_string(new.join("b.json")).unwrap(), "old b");
		assert!(new.join("sub").is_dir());
		assert!(old.join("a.json").exists(), "못 옮긴 것은 옛 자리에 남는다");
		let _ = std::fs::remove_dir_all(d);
	}

	#[test]
	fn deck_moves_everything() {
		let d = tmp("deck");
		let git = |args: &[&str]| vcs::run(&d, args).unwrap();
		std::fs::write(d.join("deck.json"), "{\n \"format\": \"claudeppt/1\",\n \"title\": \"t\"\n}").unwrap();
		std::fs::create_dir_all(d.join("slides")).unwrap();
		std::fs::write(d.join("slides/s1.html"), "<img src=\"../.claudeppt/attach/a.png\"><a href=\"https://jump.claudeppt.invalid/s2\"></a><script>window.cpptReady = p; window.cpptPoster = f;</script>").unwrap();
		std::fs::write(d.join(".gitignore"), "# 앱 상태\n.claudeppt/\n").unwrap();
		std::fs::write(d.join(".gitattributes"), "# deck.json 은 쪽 단위로 합친다 (ClaudePPT merge-deck)\ndeck.json merge=cpptdeck\n").unwrap();
		std::fs::create_dir_all(d.join(".claudeppt/attach")).unwrap();
		std::fs::write(d.join(".claudeppt/pins.json"), "[{\"pic\":\".claudeppt/attach/a.png\"}]").unwrap();
		std::fs::write(d.join(".claudeppt/talk.json"), "old").unwrap();
		std::fs::create_dir_all(d.join(".decko")).unwrap();
		std::fs::write(d.join(".decko/talk.json"), "new").unwrap();
		git(&["init", "-q", "-b", "main"]);
		git(&["add", "-A"]);
		git(&["commit", "-q", "-m", "first"]);
		let head = git(&["rev-parse", "HEAD"]);
		git(&["update-ref", "refs/cppt/trunk", &head]);
		git(&["update-ref", "refs/cppt/peers/copy-x/chain", &head]);
		git(&["branch", "cppt/sian/a1"]);
		git(&["config", "branch.cppt/sian/a1.cpptBy", "은지"]);
		git(&["pack-refs", "--all"]);
		std::fs::write(vcs::git_dir(&d).join("claudeppt-chain.json"), "{}").unwrap();
		assert!(needs(&d));

		deck(&d);

		assert!(!needs(&d), "다 옮겼다");
		assert!(!d.join(".claudeppt").exists() && d.join(".decko/pins.json").exists());
		assert_eq!(std::fs::read_to_string(d.join(".decko/talk.json")).unwrap(), "new");
		assert_eq!(std::fs::read_to_string(d.join(".decko/claudeppt-old/talk.json")).unwrap(), "old", "못 옮긴 것은 감추는 폴더 안으로");
		assert_eq!(std::fs::read_to_string(d.join(".decko/pins.json")).unwrap(), "[{\"pic\":\".decko/attach/a.png\"}]");
		assert!(std::fs::read_to_string(d.join("deck.json")).unwrap().contains("\"decko/1\""));
		assert_eq!(
			std::fs::read_to_string(d.join("slides/s1.html")).unwrap(),
			"<img src=\"../.decko/attach/a.png\"><a href=\"https://jump.decko.invalid/s2\"></a><script>window.deckoReady = p; window.deckoPoster = f;</script>"
		);
		assert_eq!(std::fs::read_to_string(d.join(".gitignore")).unwrap(), "# 앱 상태\n.decko/\n");
		assert!(std::fs::read_to_string(d.join(".gitattributes")).unwrap().ends_with("deck.json merge=decko\n"));
		assert!(vcs::git_dir(&d).join("decko-chain.json").exists());
		// 줄기는 옮긴 판을 남기며 서명 기록이 새 판으로 올린다 (trust.rs seal). 이름만 옮겨졌는지 본다
		assert_eq!(git(&["rev-parse", "refs/decko/trunk^"]), head);
		assert_eq!(git(&["rev-parse", "refs/decko/peers/copy-x/chain"]), head);
		assert_eq!(git(&["rev-parse", "refs/heads/decko/sian/a1"]), head);
		assert_eq!(git(&["for-each-ref", "refs/cppt/", "refs/heads/cppt/"]), "");
		assert_eq!(git(&["config", "branch.decko/sian/a1.deckoBy"]), "은지");
		assert_eq!(git(&["log", "-1", "--format=%s"]), MESSAGE, "옮긴 것을 한 판으로 남긴다");
		assert_eq!(git(&["status", "--porcelain"]), "", "남은 변경이 없다 (.decko 는 판에 들지 않는다)");

		// 다시 불러도 아무 일이 없다
		deck(&d);
		assert_eq!(git(&["log", "-1", "--format=%s"]), MESSAGE);
		let _ = std::fs::remove_dir_all(d);
	}

	#[test]
	fn moved_work_copies_stay_linked() {
		let d = tmp("wt");
		let (deck, old, new) = (d.join("deck"), d.join("old"), d.join("new"));
		std::fs::create_dir_all(&deck).unwrap();
		std::fs::write(deck.join("a.txt"), "a").unwrap();
		for a in [vec!["init", "-q", "-b", "main"], vec!["add", "-A"], vec!["commit", "-q", "-m", "first"]] {
			vcs::run(&deck, &a).unwrap();
		}
		let copy = old.join("work").join("h1").join("s1");
		std::fs::create_dir_all(copy.parent().unwrap()).unwrap();
		vcs::run(&deck, &["worktree", "add", "-q", "--detach", &copy.to_string_lossy()]).unwrap();
		std::fs::create_dir_all(new.join("work")).unwrap();
		std::fs::create_dir_all(new.join("sian")).unwrap();

		assert!(move_dir(&old, &new), "새 앱이 먼저 만든 빈 work 안으로도 합친다");
		assert!(!old.exists() && new.join("work/h1/s1/a.txt").exists());
		worktrees(&new);
		vcs::run(&deck, &["worktree", "prune"]).unwrap();
		let list = vcs::run(&deck, &["worktree", "list", "--porcelain"]).unwrap().replace('\\', "/").to_lowercase();
		// 임시 폴더는 짧은 이름(RUNNER~1)으로 잡히기도 해 git 이 적는 긴 이름과 앞부분이 다르다. 고유한 폴더 이름부터 견준다
		let at = format!("{}/new/work/h1/s1", d.file_name().unwrap().to_string_lossy()).to_lowercase();
		assert!(list.contains(&at), "prune 뒤에도 새 자리의 사본이 이어져 있다: {list}");
		let _ = std::fs::remove_dir_all(d);
	}

	#[test]
	fn extension_upgrades_old_package() {
		let d = tmp("ext");
		std::fs::write(d.join("manifest.json"), "{\"format\": \"claudeppt-extension/1\", \"id\": \"x.y\"}").unwrap();
		std::fs::write(d.join("main.js"), "cppt.ui.notify('hi');").unwrap();
		extension(&d);
		assert!(std::fs::read_to_string(d.join("manifest.json")).unwrap().contains("\"decko-extension/1\""));
		assert_eq!(std::fs::read_to_string(d.join("main.js")).unwrap(), "decko.ui.notify('hi');");
		let _ = std::fs::remove_dir_all(d);
	}
}

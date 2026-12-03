// 추가 기능(확장): 사용자가 직접 만들어 붙이는 기능 꾸러미. 리본 「추가 기능」 탭에 단추로 선다.
// 꾸러미 꼴 · API 는 docs/extensions.md 가 정본이다 (앱 안 Claude 가 추가 기능을 만들 때 받는 지침도 그 글이다).
//
// 목차
//   꼴            Manifest · checkManifest(검사 · 문제 목록) · validOrigin · grantsOf · cspFor (순수 함수 · extensions.test.ts)
//   목록 · 상태    useExt: 깔린 것 · 켜고 끈 것 · 승인한 권한. 상태는 <extensions>/state.json 한 파일 (설정 파일과 나눈다: 설정 꼴을 바꾸지 않는다)
//   받기          installFile: .deckox 를 풀어 검사(Rust) → 권한 승인 창 → 깔기. 거절하면 버린다
//   승인          ensureGranted: 판이 올라 권한이 늘었으면 다시 묻는다. 승인하지 않은 권한으로는 돌지 않는다
//   Claude 로 만들기 createWithClaude · reviseWithClaude: 추가 기능 폴더 하나만 읽고 쓰는 Claude 턴 (docs/extensions.md 가 지침)
//   창            useExtDialog: 승인 · 입력 창 · 만들기 창을 띄우는 자리 (그리는 것은 components/Extensions.tsx)
//
// 코드는 여기서 돌리지 않는다: extHost.ts 가 격리된 작업자에서 돌린다.
// 2026.12.01 : 처음 만들었다
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import guide from "../../docs/extensions.md?raw";
import { api, type ExtItem, join } from "./api";
import { tNow } from "./i18n";
import { engineRun, useSettings } from "./settings";
import { remote } from "./transport";

export const EXT_FORMAT = "decko-extension/1";
export const EXT_FILE = "deckox";
export const PERMS = ["deck.read", "deck.write", "claude"] as const;
export type Perm = (typeof PERMS)[number];

export interface ExtCommand { id: string; title: string; description?: string; icon?: string; prompt?: string }
export interface Manifest {
	format: string;
	id: string;
	name: string;
	version: string;
	description?: string;
	author?: string;
	homepage?: string;
	main?: string;
	permissions: Perm[];
	network: string[];
	commands: ExtCommand[];
}
export interface Ext { id: string; dir: string; manifest: Manifest | null; error: string | null }

/** Rust extension.rs valid_id 와 같은 규칙: 폴더 이름이 된다 */
export const validId = (id: string) => /^[a-z0-9][a-z0-9._-]{0,62}[a-z0-9]$/.test(id) && !id.includes("..");
const CMD_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;

/** 바깥 연결 출처: https 만, 경로 없이. 이 PC 를 가리키는 주소는 받지 않는다: 앱 명령 통로가 *.localhost 다 (Tauri IPC) */
export function validOrigin(s: string): string | null {
	let u: URL;
	try { u = new URL(s); } catch { return null; }
	if (u.protocol !== "https:" || u.username || u.password || (u.pathname !== "/" && u.pathname !== "") || u.search || u.hash) return null;
	const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
	// 이름은 낱말 · 숫자 · 점 · 붙임표만: * 를 받으면 CSP 에서 모든 하위 주소가 된다. IPv6 주소는 받지 않는다
	if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) return null;
	if (h === "localhost" || h.endsWith(".localhost") || h.startsWith("127.") || h === "0.0.0.0" || h.endsWith(".local")) return null;
	return u.origin;
}

/** manifest 검사: 쓸 수 없는 것은 m 이 null, 고쳐 쓸 수 있는 것(모르는 권한 · 잘못 적은 출처)은 빼고 problems 에 적는다 */
export function checkManifest(v: any): { m: Manifest | null; problems: string[] } {
	const problems: string[] = [];
	if (!v || typeof v !== "object") return { m: null, problems: ["manifest.json is not an object"] };
	if (v.format !== EXT_FORMAT) problems.push(`format must be ${EXT_FORMAT}`);
	if (typeof v.id !== "string" || !validId(v.id)) problems.push(`invalid id: ${JSON.stringify(v.id)}`);
	const name = typeof v.name === "string" ? v.name.trim() : "";
	if (!name) problems.push("name is empty");
	const str = (x: unknown, max = 400) => (typeof x === "string" && x.trim() ? x.trim().slice(0, max) : undefined);
	const permissions: Perm[] = [];
	for (const p of Array.isArray(v.permissions) ? v.permissions : []) {
		if ((PERMS as readonly string[]).includes(p)) { if (!permissions.includes(p)) permissions.push(p); }
		else problems.push(`unknown permission: ${p}`);
	}
	const network: string[] = [];
	for (const o of Array.isArray(v.network) ? v.network : []) {
		const ok = typeof o === "string" ? validOrigin(o) : null;
		if (ok) { if (!network.includes(ok)) network.push(ok); }
		else problems.push(`network origin not allowed: ${o}`);
	}
	const commands: ExtCommand[] = [];
	for (const c of Array.isArray(v.commands) ? v.commands : []) {
		if (!c || typeof c.id !== "string" || !CMD_ID.test(c.id) || commands.some((x) => x.id === c.id)) { problems.push(`invalid command id: ${JSON.stringify(c?.id)}`); continue; }
		const title = str(c.title, 40);
		if (!title) { problems.push(`command ${c.id} has no title`); continue; }
		const prompt = str(c.prompt, 4000);
		if (prompt && !permissions.includes("claude")) { problems.push(`command ${c.id} sends a prompt but "claude" permission is missing`); continue; }
		const icon = typeof c.icon === "string" && /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]{1,600}$/.test(c.icon) ? c.icon : undefined;
		commands.push({ id: c.id, title, description: str(c.description), icon, prompt });
	}
	const main = typeof v.main === "string" && /^[A-Za-z0-9_-]+\.js$/.test(v.main) ? v.main : undefined;
	if (v.main !== undefined && !main) problems.push(`invalid main: ${v.main}`);
	if (v.format !== EXT_FORMAT || !validId(v.id ?? "") || !name) return { m: null, problems };
	return {
		m: { format: EXT_FORMAT, id: v.id, name: name.slice(0, 60), version: str(v.version, 20) || "0.0.0", description: str(v.description), author: str(v.author, 80), homepage: str(v.homepage), main, permissions, network, commands },
		problems,
	};
}

/** 승인 단위: 권한 이름과 바깥 출처(net:<출처>). 판이 올라 늘어난 것만 다시 묻는다 */
export const grantsOf = (m: Manifest) => [...m.permissions, ...m.network.map((o) => "net:" + o)];
export const missingGrants = (m: Manifest, granted: string[] | undefined) => grantsOf(m).filter((g) => !(granted ?? []).includes(g));
/** 코드 칸이 있는 명령이 하나라도 있으면 main.js 가 돈다 */
export const hasCode = (m: Manifest) => m.commands.some((c) => !c.prompt);

/** 작업자를 띄우는 격리 문서의 CSP: 스크립트는 앱이 넣은 부팅 글과 그 글이 만든 blob 만, 연결은 승인한 출처만.
 *  img · style · font 도 막는다: 그림 주소로도 바깥에 값을 실어 보낼 수 있다 */
export const cspFor = (m: Manifest) =>
	`default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src ${m.network.length ? m.network.join(" ") : "'none'"}; img-src 'none'; style-src 'none'; font-src 'none'; form-action 'none'; base-uri 'none'`;

// ── 목록 · 상태 ──

interface ExtState {
	/** 꺼 둔 것만 적는다: 새로 깐 것은 켜져 있다 */
	off: string[];
	/** id → 승인한 것 (grantsOf) */
	granted: Record<string, string[]>;
	/** id → Claude 로 만든 대화 세션 (고칠 때 이어 쓴다) */
	sessions: Record<string, string>;
}
const EMPTY: ExtState = { off: [], granted: {}, sessions: {} };

export const useExt = create<{ root: string; items: Ext[]; st: ExtState; loaded: boolean }>()(() => ({ root: "", items: [], st: EMPTY, loaded: false }));

/** 켜져 있고 승인까지 받은 것: 리본에 선다 */
export const activeExts = (items: Ext[], st: ExtState) => items.filter((x) => x.manifest && !st.off.includes(x.id));

export async function loadExtensions() {
	if (remote) return;
	const root = await api.extRoot();
	const [list, raw] = await Promise.all([api.extList(), api.readText(root, "state.json").catch(() => "")]);
	let st = EMPTY;
	try { const v = JSON.parse(raw); st = { off: v.off ?? [], granted: v.granted ?? {}, sessions: v.sessions ?? {} }; } catch { /* 처음 · 깨진 파일 */ }
	const items: Ext[] = list.map((x: ExtItem) => {
		if (!x.manifest) return { id: x.id, dir: x.dir, manifest: null, error: x.error };
		const { m, problems } = checkManifest(x.manifest);
		return { id: x.id, dir: x.dir, manifest: m, error: m ? null : problems.join(" · ") };
	});
	useExt.setState({ root, items, st, loaded: true });
}

async function saveState(f: (s: ExtState) => ExtState) {
	const { root, st } = useExt.getState();
	const next = f(st);
	useExt.setState({ st: next });
	await api.writeText(root, "state.json", JSON.stringify(next, null, 2) + "\n");
}

export const setEnabled = (id: string, on: boolean) => saveState((s) => ({ ...s, off: on ? s.off.filter((x) => x !== id) : [...new Set([...s.off, id])] }));
const grant = (m: Manifest) => saveState((s) => ({ ...s, off: s.off.filter((x) => x !== m.id), granted: { ...s.granted, [m.id]: grantsOf(m) } }));

export async function removeExtension(id: string) {
	await api.extRemove(id);
	await saveState((s) => {
		const { [id]: _g, ...granted } = s.granted;
		const { [id]: _s, ...sessions } = s.sessions;
		return { off: s.off.filter((x) => x !== id), granted, sessions };
	});
	await loadExtensions();
}

// ── 창 ──

export interface FormField { id: string; label: string; type?: "text" | "textarea" | "number" | "select" | "checkbox" | "color"; value?: unknown; options?: { value: string; label: string }[]; placeholder?: string }
export interface FormSpec { title?: string; message?: string; fields?: FormField[]; ok?: string; cancel?: boolean }
export type Dialog =
	| { kind: "consent"; m: Manifest; was: Manifest | null; why: "install" | "update" | "made"; problems: string[]; note?: string; resolve: (ok: boolean) => void }
	| { kind: "form"; ext: string; spec: FormSpec; resolve: (v: Record<string, unknown> | null) => void };

export const useExtDialog = create<{ d: Dialog | null }>()(() => ({ d: null }));
/** 만들기 · 고치기 창: 승인 창이 그 위에 뜰 수 있게 자리를 따로 둔다. undefined 는 닫힘, null 은 새로 만들기 */
export const useExtMaker = create<{ ext: Ext | null | undefined }>()(() => ({ ext: undefined }));

const askConsent = (m: Manifest, was: Manifest | null, why: "install" | "update" | "made", problems: string[] = [], note?: string) =>
	new Promise<boolean>((resolve) => useExtDialog.setState({ d: { kind: "consent", m, was, why, problems, note, resolve } }));

export const askForm = (ext: string, spec: FormSpec) => new Promise<Record<string, unknown> | null>((resolve) => useExtDialog.setState({ d: { kind: "form", ext, spec, resolve } }));

// ── 받기 · 승인 ──

/** .deckox 하나를 깐다. 승인하면 깐 manifest, 거절하면 null */
export async function installFile(path: string): Promise<Manifest | null> {
	const staged = await api.extStage(path);
	const { m, problems } = checkManifest(staged.manifest);
	if (!m) { await api.extDiscard(staged.token).catch(() => {}); throw new Error(problems.join(" · ")); }
	const was = staged.installed ? checkManifest(staged.installed).m : null;
	if (!(await askConsent(m, was, was ? "update" : "install", problems))) { await api.extDiscard(staged.token).catch(() => {}); return null; }
	await api.extAccept(staged.token);
	await grant(m);
	await loadExtensions();
	return m;
}

/** 돌리기 전: 승인하지 않은 권한(판이 올라 늘어난 것)이 있으면 묻는다 */
export async function ensureGranted(m: Manifest): Promise<boolean> {
	const { st } = useExt.getState();
	if (!missingGrants(m, st.granted[m.id]).length) return true;
	const prev = st.granted[m.id] ? { ...m, permissions: m.permissions.filter((p) => st.granted[m.id].includes(p)), network: m.network.filter((o) => st.granted[m.id].includes("net:" + o)) } : null;
	if (!(await askConsent(m, prev, "update"))) return false;
	await grant(m);
	return true;
}

// ── Claude 로 만들기 ──

/** 이름 → id. 영문이 없으면(한국어 이름) 짧은 무작위 꼬리 */
export function idFrom(name: string, taken: string[]) {
	const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
	let id = base.length >= 2 ? base : "ext-" + Math.random().toString(36).slice(2, 7);
	for (let i = 2; taken.includes(id); i++) id = `${base || "ext"}-${i}`;
	return id;
}

const authorSystem = (id: string, lang: string) => `${guide}

---

지금 작업 폴더가 추가 기능 \`${id}\` 의 폴더다. 이 폴더 밖은 읽거나 쓰지 않는다. manifest.json 의 id 는 \`${id}\` 그대로 둔다.
사용자의 말: ${lang === "en" ? "English" : "한국어"}. 단추 이름 · 설명 · 알림 글은 이 말로 쓴다.
사용자는 개발자가 아닐 수 있다. 끝에 남기는 말은 무엇이 생겼는지 · 어디서 누르는지 · 요청한 권한과 까닭만 짧게 쓴다.`;

export interface AuthorRun { id: string; done: Promise<{ ok: boolean; text: string }>; stop: () => void }

/** 추가 기능 폴더에서 Claude 한 턴: 읽기 · 쓰기 도구만 (claude.rs 의 쪽 고치기와 같은 울타리, 작업 폴더만 그 추가 기능 폴더) */
function authorTurn(ext: { id: string; dir: string }, request: string, onStep: (s: string) => void): AuthorRun {
	const s = useSettings.getState().s;
	const turn = "x" + Date.now().toString(36);
	const resume = useExt.getState().st.sessions[ext.id] || null;
	let text = "";
	// 이 턴이 쓴 세션 id. Codex · Gemini 는 앱이 id 를 정하지 못해 시작 사건에서 받는다 (engine.rs)
	let started: string | null = null;
	const done = (async () => {
		const un = await listen<{ turn: string; line: string }>("claude", (e) => {
			if (e.payload.turn !== turn) return;
			try {
				const m = JSON.parse(e.payload.line);
				if (m.type === "system" && m.subtype === "init" && m.session_id) started = m.session_id;
				else if (m.type === "result") text = m.result || text;
				else if (m.type === "assistant") {
					for (const c of m.message?.content || []) {
						if (c.type === "tool_use") onStep(`${c.name} ${String(c.input?.file_path ?? c.input?.pattern ?? "").split(/[\\/]/).pop()}`);
						else if (c.type === "text" && c.text?.trim()) text = c.text;
					}
				}
			} catch { /* 깨진 줄은 건너뛴다 */ }
		});
		try {
			const run = (r: string | null, sessionId: string | null) => api.claudeRun({ turn, dir: ext.dir, prompt: request, system: authorSystem(ext.id, s.lang), ...engineRun(s), effort: s.claude.effort, resume: r, sessionId });
			let sessionId = resume ? null : crypto.randomUUID();
			let out = await run(resume, sessionId);
			// 2026.12.02 : 엔진을 바꿨거나(다른 엔진의 세션) 기록이 지워져 이을 수 없다. 새 세션으로 한 번 더 돈다
			if (resume && out.code !== 0 && /No conversation found|requires a valid session ID/i.test(out.stderr)) out = await run(null, (sessionId = crypto.randomUUID()));
			const sid = started ?? sessionId;
			if (sid && sid !== resume) await saveState((x) => ({ ...x, sessions: { ...x.sessions, [ext.id]: sid } }));
			if (out.code !== 0 && !text) return { ok: false, text: out.stderr.trim().split("\n").slice(-2).join(" ") || `Claude exit ${out.code}` };
			return { ok: true, text };
		} finally { un(); }
	})();
	return { id: ext.id, done, stop: () => { api.claudeStop(turn); } };
}

/** 새 추가 기능: 빈 manifest 를 놓고 Claude 에게 바람을 건넨다 */
export async function createWithClaude(name: string, request: string, onStep: (s: string) => void): Promise<AuthorRun> {
	const { root, items } = useExt.getState();
	const id = idFrom(name, items.map((x) => x.id));
	const dir = join(root, id);
	await api.writeText(dir, "manifest.json", JSON.stringify({ format: EXT_FORMAT, id, name: name.trim(), version: "0.1.0", description: "", permissions: [], network: [], commands: [] }, null, 2) + "\n");
	// 아직 아무것도 승인하지 않았다: 만들기가 끝나면 승인 창을 띄운다 (finishAuthoring)
	await saveState((s) => ({ ...s, off: [...new Set([...s.off, id])] }));
	await loadExtensions();
	return authorTurn({ id, dir }, `${tNow("extAuthorAsk")}\n\n${request}`, onStep);
}

export function reviseWithClaude(ext: Ext, request: string, onStep: (s: string) => void): AuthorRun {
	return authorTurn(ext, `${tNow("extReviseAsk")}\n\n${request}`, onStep);
}

/** Claude 가 다 썼다: manifest 를 다시 읽어 검사하고, 권한을 승인받아 켠다. 문제가 있으면 그 목록을 돌려준다.
 *  note: Claude 가 남긴 말 (무엇을 만들었는지). 승인 창에 함께 보인다 */
export async function finishAuthoring(id: string, note?: string): Promise<{ m: Manifest | null; problems: string[] }> {
	await loadExtensions();
	const ext = useExt.getState().items.find((x) => x.id === id);
	const raw = ext ? await api.readText(ext.dir, "manifest.json").catch(() => "") : "";
	let v: unknown = null;
	try { v = JSON.parse(raw); } catch { return { m: null, problems: ["manifest.json is not valid JSON"] }; }
	const { m, problems } = checkManifest(v);
	if (!m) return { m, problems };
	if (hasCode(m) && !(await api.exists(ext!.dir, m.main || "main.js"))) return { m: null, problems: [`${m.main || "main.js"} is missing`] };
	const st = useExt.getState().st;
	if (missingGrants(m, st.granted[m.id]).length) {
		if (!(await askConsent(m, null, "made", problems, note))) return { m, problems };
		await grant(m);
	} else await setEnabled(m.id, true);
	return { m, problems };
}

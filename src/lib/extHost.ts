// 추가 기능 실행기: 명령 하나를 누를 때마다 격리된 공간을 띄워 그 추가 기능의 main.js 를 돌리고, 끝나면 걷는다.
//
// 울타리 (2026.12.01 WebView2 와 같은 Chromium 에서 확인)
//   iframe sandbox="allow-scripts"   출처가 없다(null): 앱 화면 · 앱 명령(Tauri IPC) · 저장소에 닿지 못한다
//   그 안의 CSP                       스크립트는 앱이 넣은 부팅 글과 그 글이 만든 blob 만 · 연결은 승인한 출처만 (extensions.ts cspFor)
//   그 안의 작업자(Web Worker)        추가 기능 코드는 여기서만 돈다. 작업자는 문서가 없어 제 iframe 을 다른 주소로 옮길 수 없다
//                                    (iframe 에서 바로 돌리면 location 을 바꿔 CSP 없는 쪽으로 값을 실어 보낼 수 있다)
//   앱 쪽 decko 함수                   postMessage 로 온 부름을 권한(manifest permissions)을 보고 받는다 · 값은 구조화 복제로만 오간다
//
// 목차
//   PRELUDE · BOOT     작업자 안 decko 객체 · iframe 의 부팅 글
//   runCommand         명령 하나: prompt 명령은 Claude 에게 보내고, 코드 명령은 격리 공간에서 돌린다
//   부름 처리           CALLS: 이름 → 권한 · 처리. 쓰기는 store.extWrite 로(되돌리기 한 걸음씩), 끝나면 extCommit 으로 변경 하나
//   slides.update      선택자로 고르고 고치기 (작업자에는 DOMParser 가 없다: 앱이 대신 읽고 고친다 · applyChanges 순수 함수)
import { open, save } from "@tauri-apps/plugin-dialog";
import { api } from "./api";
import { type Deck, newId, readDeck, slideHtml } from "./deck";
import { askForm, cspFor, ensureGranted, type Ext, type ExtCommand, type FormField, type FormSpec, type Manifest, type Perm, useExtDialog } from "./extensions";
import { tNow } from "./i18n";
import { removeIds } from "./sections";
import { useSettings } from "./settings";
import { extCommit, extWrite, useDeck } from "./store";
import { remote } from "./transport";

/** 작업자 안: 추가 기능 코드 앞에 붙는다. decko 의 모든 함수는 앱에 부름을 보내고 답을 기다린다 (docs/extensions.md 「decko API」) */
const PRELUDE = `"use strict";
const decko = (() => {
	let seq = 0;
	const wait = new Map(), cmds = new Map();
	const call = (method, ...args) => new Promise((res, rej) => { const id = ++seq; wait.set(id, [res, rej]); postMessage({ t: "call", id, method, args }); });
	const fail = (e) => postMessage({ t: "fail", message: (e && e.message) || String(e) });
	self.onmessage = async (e) => {
		const d = e.data;
		if (d.t === "ret") { const w = wait.get(d.id); if (!w) return; wait.delete(d.id); d.ok ? w[0](d.value) : w[1](new Error(d.error)); return; }
		if (d.t === "run") {
			const f = cmds.get(d.cmd);
			if (!f) return fail("decko.command(\\"" + d.cmd + "\\", …) is not registered");
			try { await f(); postMessage({ t: "done" }); } catch (err) { fail(err); }
		}
	};
	return Object.freeze({
		command: (id, f) => { cmds.set(String(id), f); },
		deck: Object.freeze({ info: () => call("deck.info") }),
		slides: Object.freeze({
			read: (id) => call("slides.read", id), select: (id, selector) => call("slides.select", id, selector), update: (id, changes) => call("slides.update", id, changes),
			write: (id, html) => call("slides.write", id, html), add: (html, opt) => call("slides.add", html, opt || {}), remove: (id) => call("slides.remove", id),
		}),
		theme: Object.freeze({ read: () => call("theme.read"), write: (css) => call("theme.write", css) }),
		notes: Object.freeze({ write: (id, text) => call("notes.write", id, text) }),
		assets: Object.freeze({ add: (name, bytes) => call("assets.add", name, bytes) }),
		claude: Object.freeze({ ask: (text) => call("claude.ask", text) }),
		ui: Object.freeze({ notify: (text, opt) => call("ui.notify", text, opt || {}), progress: (text) => call("ui.progress", text), confirm: (message) => call("ui.confirm", message), form: (spec) => call("ui.form", spec) }),
		files: Object.freeze({ open: (opt) => call("files.open", opt || {}), save: (name, data) => call("files.save", name, data) }),
		storage: Object.freeze({ get: (key) => call("storage.get", key), set: (key, value) => call("storage.set", key, value) }),
	});
})();
self.decko = decko;
`;

/** iframe 의 부팅 글: 부모가 준 코드로 작업자를 띄우고 말을 양쪽으로 넘기기만 한다. 부모 말고 다른 곳의 말은 받지 않는다 */
const BOOT = `let w = null;
addEventListener("message", (e) => {
	if (e.source !== parent) return;
	const d = e.data;
	if (d && d.t === "init" && !w) {
		try {
			w = new Worker(URL.createObjectURL(new Blob([d.code], { type: "text/javascript" })));
		} catch (err) { parent.postMessage({ t: "fail", message: String(err) }, "*"); return; }
		w.onmessage = (m) => parent.postMessage(m.data, "*");
		w.onerror = (ev) => { ev.preventDefault(); parent.postMessage({ t: "fail", message: ev.message || "script error" }, "*"); };
		return;
	}
	if (w) w.postMessage(d);
});
parent.postMessage({ t: "boot" }, "*");`;

/** 작업자 글: 추가 기능 코드는 async 함수 안에 둔다(맨 위 await 가 된다). 끝 줄이 // 주석이어도 닫는 괄호가 살게 줄을 바꾼다 */
export const workerSource = (code: string) => `${PRELUDE}
(async () => {
${code}
})().then(() => postMessage({ t: "ready" }), (e) => postMessage({ t: "fail", message: (e && e.message) || String(e) }));
`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
export const sandboxDoc = (m: Manifest) => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${esc(cspFor(m))}"><script>${BOOT}</script>`;

// ── 명령 하나 ──

let running: { ext: string; stop: () => void } | null = null;

export async function runCommand(ext: Ext, cmd: ExtCommand) {
	const m = ext.manifest;
	const d = useDeck.getState();
	if (!m || remote) return;
	if (running) return d.notify(tNow("extBusy"), "err");
	if (!(await ensureGranted(m))) return;
	if (cmd.prompt) {
		if (!d.deck) return d.notify(tNow("extNoDeck"), "err");
		const no = `@${d.current + 1}`;
		return void d.send(cmd.prompt.replace(/\{slide\}/g, no));
	}
	const code = await api.readText(ext.dir, m.main || "main.js").catch(() => null);
	if (code == null) return d.notify(`${m.name} · ${tNow("extNoMain")}`, "err");
	const label = `${m.name} · ${cmd.title}`;
	const job = "ext" + Date.now().toString(36);
	const setJob = (note?: string) => useDeck.setState((s) => ({ jobs: s.jobs.some((j) => j.id === job) ? s.jobs.map((j) => (j.id === job ? { ...j, note } : j)) : [...s.jobs, { id: job, label, i: 0, n: 0, note, stop }] }));
	const frame = document.createElement("iframe");
	frame.setAttribute("sandbox", "allow-scripts");
	frame.setAttribute("aria-hidden", "true");
	frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
	let wrote = false;
	let finish: (r: { ok: boolean; message?: string }) => void = () => {};
	const ended = new Promise<{ ok: boolean; message?: string }>((r) => { finish = r; });
	function stop() { finish({ ok: false, message: tNow("extStopped") }); }
	const ctx: Ctx = { ext, m, wrote: () => { wrote = true; }, note: setJob };
	const onMsg = async (e: MessageEvent) => {
		if (e.source !== frame.contentWindow) return;
		const msg = e.data;
		const post = (x: unknown) => frame.contentWindow?.postMessage(x, "*");
		if (msg?.t === "boot") post({ t: "init", code: workerSource(code) });
		else if (msg?.t === "ready") { clearTimeout(boot); post({ t: "run", cmd: cmd.id }); }
		else if (msg?.t === "done") finish({ ok: true });
		else if (msg?.t === "fail") finish({ ok: false, message: String(msg.message ?? "").slice(0, 400) });
		else if (msg?.t === "call" && typeof msg.id === "number") {
			try { post({ t: "ret", id: msg.id, ok: true, value: await handle(ctx, String(msg.method), Array.isArray(msg.args) ? msg.args : []) }); }
			catch (err) { post({ t: "ret", id: msg.id, ok: false, error: err instanceof Error ? err.message : String(err) }); }
		}
	};
	// 코드가 뜨지 않으면(CSP · 웹뷰가 작업자를 막음 · 맨 위 코드가 끝나지 않음) 기다리지 않는다. 명령이 돌기 시작한 뒤에는 시간을 재지 않는다
	const boot = setTimeout(() => finish({ ok: false, message: tNow("extNoStart") }), 15000);
	addEventListener("message", onMsg);
	running = { ext: ext.id, stop };
	setJob();
	frame.srcdoc = sandboxDoc(m);
	document.body.append(frame);
	const r = await ended;
	clearTimeout(boot);
	removeEventListener("message", onMsg);
	// iframe 을 걷으면 그 안의 작업자도 끝난다. 열어 둔 입력 창은 취소로 닫는다
	frame.remove();
	const open = useExtDialog.getState().d;
	if (open?.kind === "form" && open.ext === ext.id) { open.resolve(null); useExtDialog.setState({ d: null }); }
	running = null;
	useDeck.setState((s) => ({ jobs: s.jobs.filter((j) => j.id !== job) }));
	// 실패해도 쓴 것은 변경으로 남긴다: 사용자가 변경 기록에서 통째로 되돌린다
	if (wrote) await extCommit(`${tNow("extChange")} · ${label}`);
	if (!r.ok) useDeck.getState().notify(`${label} · ${r.message || tNow("extFailed")}`, "err");
}

// ── 부름 처리 ──

interface Ctx { ext: Ext; m: Manifest; wrote: () => void; note: (s: string) => void }
type Call = { perm: Perm | null; run: (c: Ctx, ...a: any[]) => Promise<unknown> | unknown };

const MAX_HTML = 2_000_000;
const str = (v: unknown, max: number, what: string) => {
	if (typeof v !== "string") throw new Error(`${what} must be a string`);
	if (v.length > max) throw new Error(`${what} is too long`);
	return v;
};

function openDeck() {
	const d = useDeck.getState();
	if (!d.deck || !d.dir) throw new Error(tNow("extNoDeck"));
	return d;
}
function writable() {
	const d = openDeck();
	if (d.preview) throw new Error(tNow("extPreview"));
	return d;
}
function slideOf(id: unknown) {
	const d = openDeck();
	const ref = d.deck!.slides.find((s) => s.id === id);
	if (!ref) throw new Error(`no slide: ${String(id)}`);
	return { d, ref };
}
const readSlide = (id: unknown) => { const { d, ref } = slideOf(id); return api.readText(d.dir, ref.file); };
const serialize = (src: string, doc: Document) => (/^\s*<!doctype[^>]*>/i.exec(src)?.[0] ?? "<!doctype html>") + "\n" + doc.documentElement.outerHTML + "\n";
const deckText = (deck: Deck) => { const { updated: _u, ...rest } = deck; return JSON.stringify(rest, null, 2) + "\n"; };

async function write(c: Ctx, file: string, text: string) {
	c.wrote();
	await extWrite(file, text);
}

export interface Change {
	selector: string; all?: boolean; text?: unknown; html?: unknown; attrs?: Record<string, unknown>; style?: Record<string, unknown>;
	append?: unknown; prepend?: unknown; before?: unknown; after?: unknown; remove?: boolean;
}

/** 선택자로 고르고 고친다: 고른 요소 수. 문서를 그 자리에서 바꾼다 (page.test 처럼 시험한다) */
export function applyChanges(doc: Document, changes: unknown): number {
	if (!Array.isArray(changes) || changes.length > 500) throw new Error("changes must be an array (500 at most)");
	let n = 0;
	for (const c of changes as Change[]) {
		const sel = str(c?.selector, 500, "selector");
		const els = c.all ? [...doc.querySelectorAll(sel)] : [doc.querySelector(sel)].filter((x): x is Element => !!x);
		for (const el of els) {
			n++;
			if (c.text != null) el.textContent = String(c.text);
			if (c.html != null) el.innerHTML = String(c.html);
			for (const [k, v] of Object.entries(c.attrs ?? {})) {
				if (!/^[A-Za-z_:][A-Za-z0-9_.:-]*$/.test(k)) continue;
				if (v == null) el.removeAttribute(k); else el.setAttribute(k, String(v));
			}
			const style = (el as HTMLElement).style;
			for (const [k, v] of Object.entries(c.style ?? {})) {
				if (!style) break;
				if (v == null) style.removeProperty(k); else style.setProperty(k, String(v));
			}
			if (c.before != null) el.insertAdjacentHTML("beforebegin", String(c.before));
			if (c.after != null) el.insertAdjacentHTML("afterend", String(c.after));
			if (c.prepend != null) el.insertAdjacentHTML("afterbegin", String(c.prepend));
			if (c.append != null) el.insertAdjacentHTML("beforeend", String(c.append));
			if (c.remove) el.remove();
		}
	}
	return n;
}

/** 입력 창 꼴을 앱이 그릴 수 있는 것만 남긴다: 칸 40개 · 글 길이 */
function cleanForm(v: any): FormSpec {
	const s = (x: unknown, max = 200) => (typeof x === "string" ? x.slice(0, max) : undefined);
	const types = ["text", "textarea", "number", "select", "checkbox", "color"];
	const fields: FormField[] = (Array.isArray(v?.fields) ? v.fields : []).slice(0, 40).filter((f: any) => typeof f?.id === "string").map((f: any) => ({
		id: f.id.slice(0, 60), label: s(f.label) ?? f.id, type: types.includes(f.type) ? f.type : "text", value: f.value, placeholder: s(f.placeholder),
		options: Array.isArray(f.options) ? f.options.slice(0, 100).map((o: any) => (typeof o === "string" ? { value: o, label: o } : { value: String(o?.value ?? ""), label: String(o?.label ?? o?.value ?? "") })) : undefined,
	}));
	return { title: s(v?.title, 80), message: s(v?.message, 2000), fields, ok: s(v?.ok, 30), cancel: true };
}

async function storage(c: Ctx): Promise<Record<string, unknown>> {
	try { return JSON.parse(await api.readText(c.ext.dir, "data/storage.json")); } catch { return {}; }
}

const CALLS: Record<string, Call> = {
	"deck.info": { perm: "deck.read", run: () => {
		const d = openDeck();
		const deck = d.deck!;
		return { title: deck.title, width: deck.size.w, height: deck.size.h, current: d.current, slides: deck.slides.map((s, i) => ({ id: s.id, no: i + 1, layout: s.layout ?? null, notes: s.notes ?? "", hidden: !!(s.skip || s.hidden) })) };
	} },
	"slides.read": { perm: "deck.read", run: (_c, id) => readSlide(id) },
	"slides.select": { perm: "deck.read", run: async (_c, id, selector) => {
		const doc = new DOMParser().parseFromString(await readSlide(id), "text/html");
		return [...doc.querySelectorAll(str(selector, 500, "selector"))].slice(0, 1000).map((el) => ({
			tag: el.tagName.toLowerCase(), text: el.textContent ?? "", html: el.innerHTML, attrs: Object.fromEntries([...el.attributes].map((a) => [a.name, a.value])),
		}));
	} },
	"slides.update": { perm: "deck.write", run: async (c, id, changes) => {
		writable();
		const { ref } = slideOf(id);
		const src = await readSlide(id);
		const doc = new DOMParser().parseFromString(src, "text/html");
		const n = applyChanges(doc, changes);
		const out = serialize(src, doc);
		if (out !== src && n) await write(c, ref.file, out);
		return n;
	} },
	"slides.write": { perm: "deck.write", run: async (c, id, html) => {
		writable();
		const { ref } = slideOf(id);
		await write(c, ref.file, str(html, MAX_HTML, "html"));
	} },
	"slides.add": { perm: "deck.write", run: async (c, html, opt) => {
		const d = writable();
		let text = str(html, MAX_HTML, "html");
		if (!/<html[\s>]/i.test(text)) text = slideHtml(/class\s*=\s*["'][^"']*\bslide\b/.test(text) ? text : `<section class="slide">\n${text}\n</section>`, useSettings.getState().s.lang);
		const deck = await readDeck(d.dir);
		const after = typeof opt?.after === "string" ? deck.slides.findIndex((s) => s.id === opt.after) : -1;
		const at = after >= 0 ? after + 1 : Math.min(d.current + 1, deck.slides.length);
		const id = newId();
		await write(c, `slides/${id}.html`, text);
		deck.slides.splice(at, 0, { id, file: `slides/${id}.html` });
		await write(c, "deck.json", deckText(deck));
		return id;
	} },
	"slides.remove": { perm: "deck.write", run: async (c, id) => {
		const d = writable();
		const deck = await readDeck(d.dir);
		if (!deck.slides.some((s) => s.id === id)) throw new Error(`no slide: ${String(id)}`);
		if (deck.slides.length <= 1) throw new Error(tNow("extLastSlide"));
		const r = removeIds(deck.slides, deck.sections, [String(id)]);
		await write(c, "deck.json", deckText({ ...deck, slides: r.slides, sections: r.sections }));
	} },
	"theme.read": { perm: "deck.read", run: () => { const d = openDeck(); return api.readText(d.dir, d.deck!.theme || "theme.css"); } },
	"theme.write": { perm: "deck.write", run: (c, css) => { const d = writable(); return write(c, d.deck!.theme || "theme.css", str(css, MAX_HTML, "css")); } },
	"notes.write": { perm: "deck.write", run: async (c, id, text) => {
		const d = writable();
		const deck = await readDeck(d.dir);
		if (!deck.slides.some((s) => s.id === id)) throw new Error(`no slide: ${String(id)}`);
		const notes = str(text, 100_000, "notes");
		await write(c, "deck.json", deckText({ ...deck, slides: deck.slides.map((s) => (s.id === id ? { ...s, notes } : s)) }));
	} },
	"assets.add": { perm: "deck.write", run: async (c, name, bytes) => {
		const d = writable();
		if (!(bytes instanceof Uint8Array)) throw new Error("bytes must be a Uint8Array");
		if (bytes.length > 30 * 1024 * 1024) throw new Error("file is too large (30MB)");
		const safe = str(name, 120, "name").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "") || "file";
		const file = `x-${c.ext.id}-${Date.now().toString(36)}-${safe}`;
		await api.writeBytes(d.dir, `assets/${file}`, bytes);
		return `../assets/${file}`;
	} },
	"claude.ask": { perm: "claude", run: async (_c, text) => {
		const d = openDeck();
		await d.send(str(text, 20_000, "text"));
	} },
	"ui.notify": { perm: null, run: (_c, text, opt) => useDeck.getState().notify(String(text).slice(0, 300), opt?.error ? "err" : "ok") },
	"ui.progress": { perm: null, run: (c, text) => c.note(String(text).slice(0, 120)) },
	"ui.confirm": { perm: null, run: async (c, message) => !!(await askForm(c.ext.id, { title: c.m.name, message: String(message).slice(0, 2000), fields: [], cancel: true })) },
	"ui.form": { perm: null, run: (c, spec) => askForm(c.ext.id, { ...cleanForm(spec), title: cleanForm(spec).title || c.m.name }) },
	"files.open": { perm: null, run: async (_c, opt) => {
		const exts = Array.isArray(opt?.extensions) ? opt.extensions.filter((x: unknown) => typeof x === "string" && /^[A-Za-z0-9]{1,10}$/.test(x as string)) : [];
		const p = await open({ multiple: false, filters: exts.length ? [{ name: exts.join(" · "), extensions: exts }] : undefined });
		if (typeof p !== "string") return null;
		const buf = new Uint8Array(await api.absReadBytes(p));
		if (buf.length > 50 * 1024 * 1024) throw new Error("file is too large (50MB)");
		const name = p.split(/[\\/]/).pop() || p;
		return opt?.text ? { name, text: new TextDecoder().decode(buf) } : { name, bytes: buf };
	} },
	"files.save": { perm: null, run: async (_c, name, data) => {
		const p = await save({ defaultPath: str(name, 200, "name").replace(/[\\/:*?"<>|]+/g, "-") });
		if (!p) return false;
		const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : null;
		if (!bytes) throw new Error("data must be a string or Uint8Array");
		await api.absWriteBytes(p, bytes);
		return true;
	} },
	"storage.get": { perm: null, run: async (c, key) => (await storage(c))[str(key, 200, "key")] ?? null },
	"storage.set": { perm: null, run: async (c, key, value) => {
		const all = await storage(c);
		const k = str(key, 200, "key");
		if (value === undefined || value === null) delete all[k]; else all[k] = JSON.parse(JSON.stringify(value));
		const text = JSON.stringify(all, null, 2) + "\n";
		if (text.length > 1_000_000) throw new Error("storage is full (1MB)");
		await api.writeText(c.ext.dir, "data/storage.json", text);
	} },
};

async function handle(c: Ctx, method: string, args: unknown[]) {
	const call = Object.hasOwn(CALLS, method) ? CALLS[method] : null;
	if (!call) throw new Error(`unknown function: decko.${method}`);
	if (call.perm && !c.m.permissions.includes(call.perm)) throw new Error(`${tNow("extNoPerm")}: ${call.perm}`);
	return call.run(c, ...args);
}

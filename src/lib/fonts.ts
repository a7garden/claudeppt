// 글꼴 맞추기 — 프레젠테이션이 쓰는 글꼴이 PowerPoint 에서와 똑같이 보이게 한다.
//
// 목차
//   fontIndex      이 PC 에 깔린 글꼴 (Rust font_index) — 한 번 읽어 두고, 새로 깔면 다시 읽는다
//   installedNames 내보내기가 「깔린 글꼴인가」를 가릴 때 쓰는 이름 모음 (가족 · 전체 이름, 모든 나라말)
//   faceResolver   글꼴 이름 → 깔린 글꼴(보통 판)과 굵은 판이 있는지. 가져오기가 줄 자리 · 굵게 흉내를 PowerPoint 와 맞출 때 쓴다
//   linkFonts      프레젠테이션이 쓰는 글꼴 이름마다 깔린 글꼴을 찾아 theme.css 에 별칭(@font-face)을 쓴다. 못 찾은 이름을 돌려준다
//   askClaude      못 찾은 글꼴을 Claude 가 웹에서 찾고(받을 주소만), 앱이 받아 깔고 다시 잇는다. 유료면 무료 대체 글꼴을 깐다
//   installFiles   사용자가 손으로 받은 글꼴 파일을 깐다
//   replaceFonts   프레젠테이션의 글꼴 이름을 다른 글꼴로 바꾼다 (대체 글꼴로 옮길 때)
//
// 왜 별칭인가: 쪽에는 원본 PPTX 의 글꼴 이름(「에스코어 드림 5 Medium」)을 그대로 둔다 — 그래야 내보낸 PPTX 도 원본과 같은 이름을 쓴다.
// 그런데 웹뷰는 가족 이름으로는 영어 이름만 알아보므로, 원본 이름을 가족 이름으로 하는 @font-face 를 두고 src 를 local("영어 전체 이름")으로 잇는다.
// 같은 가족의 굵게 · 기울임 판도 따로 이어서, PowerPoint 처럼 「굵게」를 누르면 굵은 판 글꼴을 쓴다 (없으면 둘 다 흉내 굵게).
import { listen } from "@tauri-apps/api/event";
import { api, type FontFace } from "./api";
import type { Deck } from "./deck";
import { engineRun, useSettings } from "./settings";

let indexP: Promise<FontFace[]> | null = null;
export const fontIndex = () => (indexP ||= api.fontIndex().catch(() => []));
const refreshIndex = () => { indexP = null; return fontIndex(); };

export async function installedNames(): Promise<Set<string>> {
	const s = new Set<string>();
	for (const f of await fontIndex()) for (const n of [...f.family, ...f.full]) s.add(n.toLowerCase());
	return s;
}

const GENERIC = new Set(["serif", "sans-serif", "monospace", "system-ui", "cursive", "fantasy", "inherit", "initial", "ui-sans-serif", "ui-serif", "ui-monospace"]);
/** 대소문자 · 띄어쓰기 · 붙임표를 가리지 않는다 — 「S-Core Dream」 · 「SCore Dream」 · 「에스코어드림」 이 서로 어긋나 못 찾는 일이 없게 */
const norm = (s: string) => s.toLowerCase().replace(/[\s\-_]/g, "");

const BEGIN = "/* <글꼴> 앱이 고쳐 쓰는 구획 — 프레젠테이션이 쓰는 글꼴 이름을 이 PC 에 깔린 글꼴로 잇는다. 손으로 고치지 않는다 */";
const END = "/* </글꼴> */";
// 구획은 머리말 글이 아니라 「<글꼴>」 표시로 찾는다 — 2026.12.02 머리말의 「덱」을 「프레젠테이션」으로 바꿨다. 글 그대로 찾으면 전에 만든 theme.css 의 구획을 못 찾아 두 벌이 쌓인다
const BLOCK = /\/\* <글꼴> [^*]*\*\/[\s\S]*?\/\* <\/글꼴> \*\/\n?/;

/** CSS 의 font-family 값 → 글꼴 이름들 */
function namesIn(value: string): string[] {
	const out: string[] = [];
	for (const m of value.matchAll(/"([^"]+)"|'([^']+)'|([^,'"]+)/g)) {
		const n = (m[1] ?? m[2] ?? m[3] ?? "").trim();
		if (n && !n.startsWith("var(") && !GENERIC.has(n.toLowerCase())) out.push(n);
	}
	return out;
}

/** 프레젠테이션이 쓰는 글꼴 이름 — 쪽 HTML 의 인라인 서식 · <style> 과 theme.css (앱 구획 밖) */
async function usedFonts(dir: string, deck: Deck, css: string): Promise<{ used: Set<string>; declared: Set<string> }> {
	const used = new Set<string>(), declared = new Set<string>();
	const outside = css.replace(BLOCK, "");
	for (const m of outside.matchAll(/@font-face\s*{[^}]*font-family\s*:\s*["']?([^"';}]+)/g)) declared.add(norm(m[1]));
	const scan = (text: string) => {
		// 인라인 style="…" 은 &quot; 로 감싸일 수 있다
		for (const m of text.replace(/&quot;/g, '"').matchAll(/font-family\s*:\s*([^;}<>]+)/g)) for (const n of namesIn(m[1])) used.add(n);
		for (const m of text.matchAll(/--font\s*:\s*([^;}]+)/g)) for (const n of namesIn(m[1])) used.add(n);
	};
	scan(outside);
	// 쪽 파일은 한꺼번에 읽는다 — 바깥 CLI 의 쪽 그림 · 내보내기 · 점검마다 열지 않은 프레젠테이션의 글꼴을 이으며 쪽 수만큼 차례로 기다렸다
	for (const text of await Promise.all(deck.slides.map((s) => api.readText(dir, s.file).catch(() => "")))) scan(text);
	return { used, declared };
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 이름으로 깔린 글꼴을 찾는다 — linkFonts 와 같은 규칙(가족 이름 먼저, 없으면 전체 이름 한 판).
 *  regular 는 보통 판(없으면 처음 찾은 판), bold 는 진짜 굵은 판이 있는지 — 없으면 「굵게」는 흉내 굵게가 된다 */
export async function faceResolver(): Promise<(name: string) => { regular: FontFace; bold: boolean } | null> {
	const faces = await fontIndex();
	const memo = new Map<string, { regular: FontFace; bold: boolean } | null>();
	return (name) => {
		const k = norm(name);
		if (memo.has(k)) return memo.get(k)!;
		const group = faces.filter((f) => f.family.some((n) => norm(n) === k));
		const one = group.length ? null : faces.find((f) => f.full.some((n) => norm(n) === k));
		const regular = one || group.find((f) => !f.bold && !f.italic) || group[0];
		const r = regular ? { regular, bold: !one && group.some((f) => f.bold && !f.italic) } : null;
		memo.set(k, r);
		return r;
	};
}

/** 프레젠테이션이 쓰는 글꼴을 이 PC 의 글꼴로 잇는다. theme.css 의 앱 구획만 고쳐 쓰고, 바뀐 게 없으면 쓰지 않는다. 못 찾은 이름을 돌려준다. */
export async function linkFonts(dir: string, deck: Deck): Promise<{ missing: string[]; changed: boolean }> {
	const css = await api.readText(dir, "theme.css").catch(() => "");
	const { used, declared } = await usedFonts(dir, deck, css);
	const faces = await fontIndex();
	const rules: string[] = [];
	const missing: string[] = [];
	const q = (s: string) => `"${s.replace(/["\\]/g, "\\$&")}"`;
	for (const name of [...used].sort()) {
		const k = norm(name);
		if (declared.has(k)) continue;
		// 가족 이름으로 맞으면 그 가족의 보통 · 굵게 · 기울임 판을 모두 잇는다. 전체 이름으로만 맞으면 그 한 판을 보통 굵기로 쓴다 (PowerPoint 와 같다)
		let group = faces.filter((f) => f.family.some((n) => norm(n) === k));
		const single = !group.length;
		if (single) group = faces.filter((f) => f.full.some((n) => norm(n) === k)).slice(0, 1);
		if (!group.length) { missing.push(name); continue; }
		const seen = new Set<string>();
		for (const f of group) {
			const weight = !single && f.bold ? 700 : 400, style = !single && f.italic ? "italic" : "normal";
			if (seen.has(weight + style)) continue;
			seen.add(weight + style);
			// 프로젝트에 같은 글꼴 파일을 넣어 두었으면(Claude 가 받아 깐 글꼴) 그것도 잇는다 — 웹뷰는 새로 깐 글꼴을 다시 켜야 보는 일이 있다
			const base = f.file.split(/[\\/]/).pop()!;
			const local = (await api.exists(dir, `assets/fonts/${base}`)) ? `, url(${q(`assets/fonts/${base}`)})` : "";
			rules.push(`@font-face { font-family: ${q(name)}; src: local(${q(f.local)})${local}; font-weight: ${weight}; font-style: ${style}; }`);
		}
	}
	const block = rules.length ? `${BEGIN}\n${rules.join("\n")}\n${END}\n` : "";
	const rest = css.replace(BLOCK, "");
	// 구획은 맨 앞에 둔다 — 다른 서식이 이 글꼴을 쓰기 전에 정의되도록
	const next = block + rest;
	const changed = next !== css;
	if (changed) await api.writeText(dir, "theme.css", next);
	return { missing, changed };
}

// ── 못 찾은 글꼴 → Claude 가 받을 주소를 찾고, 앱이 받아 깐다 ──
//
// 2026.11.30 : 받을 주소를 못 찾거나(공식 페이지가 스크립트로 내려받기를 여는 곳) 유료 글꼴이면 「아직 없는 글꼴」 알림에서 끝났다.
// 이제 끝까지 가는 길이 셋이다 — ① 파일 주소 대신 배포 페이지를 받아도 앱이 그 안의 글꼴 링크를 따라간다 (Rust font_install)
// ② 유료 · 라이선스 불명이면 비슷한 무료 글꼴을 깔고, 프레젠테이션의 글꼴 이름을 그것으로 바꿀지 묻는다 (replaceFonts)
// ③ 그래도 못 받은 것은 배포 페이지를 열어 주고, 사용자가 받은 파일을 앱이 깐다 (installFiles)
// 2026.12.02 : ① 은 단추 · 스크립트가 여는 링크도 두 단계까지 따라간다 (서울서체). 받은 글꼴이 새 이름으로 깔리면(「08서울남산체 M」 → 「서울남산체 M」)
// 그 이름으로, 무료 글꼴을 끝내 못 받으면 비슷한 무료 글꼴(fallback)로 바꾸는 단추를 준다 — 전에는 둘 다 「아직 없는 글꼴」로 끝났다

const FONT_SYSTEM = `You find download links for fonts so a desktop app can install them on Windows.
You only have web search and web fetch. Do not write files.

For each requested font name (it may be a Korean or English family name as saved by PowerPoint, often with a weight in the name like "6 SemiBold"):
1. Identify the font family and its official distributor (the type foundry, the company or public body that released it, Google Fonts, or the project's GitHub releases). Korean free-font listings such as noonnu.cc can help you find the official page.
2. Only install fonts whose license allows free use (OFL, or an explicit free-for-commercial-use license).
3. "url": the best link the app can download from, in this order: a direct HTTPS link to the file itself (.zip, .ttf or .otf); for GitHub a release asset or raw.githubusercontent.com link; otherwise the official HTTPS download page (the app follows .zip/.ttf/.otf links on that page, including links opened by buttons and scripts, up to two pages deep). One archive may cover several requested names; repeat the same url for each.
4. "page": the official page a person would open to download it by hand.
5. "family": the exact Windows family name the downloaded file installs as for that weight. It can differ from the requested name when the font was renamed or re-released (e.g. "08서울남산체 M" is now distributed as "서울남산체 M"); the app then offers to rename the font in the deck.
6. "fallback": the free font that looks closest (same style and weight), used only if the download fails. Same shape as "substitute" below.
7. Prefer TTF or OTF desktop fonts over web fonts (woff/woff2 cannot be installed).
8. If the font is paid or the license is unclear, put it in "unavailable" with a short Korean reason, and suggest the free font that looks closest (same style and weight; for Korean gothic fonts Pretendard, Noto Sans KR or Nanum Gothic are common choices). Give its exact Windows family name for that weight, as PowerPoint shows it, and a url following rule 3.

Reply with only this JSON, no prose:
{"fonts":[{"name":"<requested name>","url":"https://…","page":"https://…","family":"<installed family name>","license":"<short license name>","fallback":{"family":"<free font family name>","url":"https://…"}}],"unavailable":[{"name":"<requested name>","reason":"<one short Korean sentence>","page":"https://… or omit","substitute":{"family":"<free font family name>","url":"https://…"}}]}`;

type Sub = { family: string; url?: string };
interface Found {
	fonts?: { name: string; url: string; page?: string; family?: string; license?: string; fallback?: Sub }[];
	unavailable?: { name: string; reason: string; page?: string; substitute?: Sub }[];
}

/** 못 깐 글꼴 하나 — 까닭 · 손으로 받을 페이지 · 깔아 둔 대체 글꼴(프레젠테이션 글꼴을 바꿀 때 쓴다) */
export interface FontGap { name: string; reason: string; page?: string; substitute?: string }

const https = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);
/** 새로 읽은 글꼴 목록의 이름들 (norm) — linkFonts 와 같은 맞춤 규칙이어야 「깔렸다」고 본 이름이 실제로 이어진다 */
const installedSet = async () => new Set([...(await refreshIndex().then(() => installedNames()))].map(norm));
const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];

/** 주소마다 받아 깔고 프로젝트에도 넣는다. 주소별 오류를 돌려준다 */
async function install(dir: string, urls: string[], installed: string[]): Promise<Map<string, string>> {
	const errors = new Map<string, string>();
	if (!urls.length) return errors;
	for (const r of await api.fontInstall(urls)) {
		if (r.error) errors.set(r.url, r.error);
		await keep(dir, r.files, installed);
	}
	return errors;
}

async function keep(dir: string, files: string[], installed: string[]) {
	for (const file of files) {
		const base = file.split(/[\\/]/).pop()!;
		// 프로젝트에도 넣어 둔다 — 웹뷰는 새로 깐 글꼴을 다시 켜야 보는 일이 있어, 그 사이에도 바로 보이게 한다
		await api.absCopyIn(file, dir, `assets/fonts/${base}`).catch(() => {});
		installed.push(base);
	}
}

/** Claude 에게 받을 주소를 묻고, 받아 깔고, 다시 잇는다. step 으로 진행을 알린다. */
export async function askClaude(dir: string, deck: Deck, names: string[], step: (note: string) => void): Promise<{ installed: string[]; missing: string[]; gaps: FontGap[] }> {
	const s = useSettings.getState().s;
	const turn = "f" + Date.now().toString(36);
	let result = "";
	const un = await listen<{ turn: string; line: string }>("claude", (e) => {
		if (e.payload.turn !== turn) return;
		try {
			const m = JSON.parse(e.payload.line);
			if (m.type === "result") result = m.result || "";
			else if (m.type === "assistant") for (const c of m.message?.content || []) if (c.type === "tool_use") step(c.name === "WebSearch" ? `찾는 중 · ${c.input?.query ?? ""}` : `읽는 중 · ${c.input?.url ?? ""}`);
		} catch { /* 줄 하나가 깨져도 다음 줄은 읽는다 */ }
	});
	try {
		step("Claude 가 받을 곳을 찾는 중");
		const r = await api.claudeRun({
			turn, dir, mode: "fonts", system: FONT_SYSTEM,
			prompt: `Find download links for these fonts:\n${names.map((n) => `- ${n}`).join("\n")}`,
			...engineRun(s), effort: s.claude.effort,
		});
		if (r.code !== 0 && !result) throw new Error(r.stderr.trim().split("\n").slice(-2).join(" ") || `Claude exit ${r.code}`);
	} finally {
		un();
	}
	const json = result.match(/\{[\s\S]*\}/)?.[0];
	let found: Found = {};
	try { found = JSON.parse(json || "{}"); } catch { throw new Error("Claude 의 답을 읽지 못했습니다"); }
	const fonts = found.fonts || [], unavailable = found.unavailable || [];
	const installed: string[] = [];

	step("글꼴 내려받아 설치하는 중");
	const errors = await install(dir, uniq(fonts.map((f) => https(f.url))), installed);
	// 첫 주소가 안 되면 배포 페이지로 한 번 더 — 앱이 페이지 안의 글꼴 링크를 따라간다
	const retry = uniq(fonts.filter((f) => !https(f.url) || errors.has(f.url)).map((f) => https(f.page))).filter((u) => !errors.has(u));
	for (const [u, e] of await install(dir, retry, installed)) errors.set(u, e);

	// 대체 글꼴은 아직 없는 것만 받는다 — 받은 글꼴이 새 이름으로 깔렸으면 그 이름으로 바꾸면 된다.
	// 2026.12.02 : 이미 깔린 Pretendard 를 또 받아 「글꼴 파일 19개를 설치했습니다」라고 알렸다 — 정작 필요한 글꼴은 하나도 못 깔았는데
	let have = await installedSet();
	const on = (n?: string) => !!n && have.has(norm(n));
	const subs = uniq([
		...unavailable.map((u) => u.substitute),
		...fonts.filter((f) => !on(f.name) && !on(f.family)).map((f) => f.fallback),
	].map((s) => (s?.family && !on(s.family) ? https(s.url) : undefined)));
	if (subs.length) {
		step("대체 글꼴 설치하는 중");
		await install(dir, subs, installed);
		have = await installedSet();
	}

	const { missing } = await linkFonts(dir, deck);
	const gaps = missing.map((name): FontGap => {
		const f = fonts.find((x) => norm(x.name) === norm(name));
		const u = unavailable.find((x) => norm(x.name) === norm(name));
		const err = f && (errors.get(f.url) || (f.page ? errors.get(f.page) : undefined));
		const page = https(f?.page) || https(u?.page) || https(f?.url);
		// 바꿀 이름은 실제로 깔린 것만 — 깔리지 않은 이름으로 바꾸면 또 「없는 글꼴」이 된다
		const renamed = f?.family?.trim(), paid = u?.substitute?.family?.trim(), fallback = f?.fallback?.family?.trim();
		if (renamed && on(renamed) && norm(renamed) !== norm(name)) return { name, page, substitute: renamed, reason: `새 이름 ${renamed} 로 설치했습니다` };
		if (paid && on(paid)) return { name, page, substitute: paid, reason: `유료 글꼴 · ${paid} 로 바꿀 수 있습니다` };
		const reason = u?.reason || (err ? `자동으로 받지 못했습니다 (${err})` : f ? "받은 파일에 이 글꼴이 없습니다" : "받을 곳을 찾지 못했습니다");
		if (fallback && on(fallback)) return { name, page, substitute: fallback, reason: `${err ? "자동으로 받지 못했습니다" : "받은 파일에 이 글꼴이 없습니다"} · 비슷한 ${fallback} 로 바꿀 수 있습니다` };
		return { name, page, reason };
	});
	return { installed, missing, gaps };
}

/** 사용자가 손으로 받은 글꼴 파일(zip · ttf · otf)을 깔고 다시 잇는다 */
export async function installFiles(dir: string, deck: Deck, paths: string[]): Promise<{ installed: string[]; missing: string[]; errors: string[] }> {
	const installed: string[] = [], errors: string[] = [];
	for (const r of await api.fontInstallFiles(paths)) {
		if (r.error) errors.push(`${r.url.split(/[\\/]/).pop()}: ${r.error}`);
		await keep(dir, r.files, installed);
	}
	await refreshIndex();
	const { missing } = await linkFonts(dir, deck);
	return { installed, missing, errors };
}

/** CSS 값(font-family · --font) 안에서 글꼴 이름 하나를 바꾼다. 따옴표 · &quot; · 쉼표 사이의 이름 전체가 같을 때만 */
export function swapFontName(value: string, from: string, to: string): string {
	const edge = `(?:"|'|&quot;|,|^)`;
	return value.replace(new RegExp(`(${edge}\\s*)${esc(from)}(?=\\s*(?:"|'|&quot;|,|$))`, "g"), `$1${to.replace(/\$/g, "$$$$")}`);
}

/** 쪽 · theme.css 글에서 font-family 와 --font · --font-head 값 안의 글꼴 이름만 바꾼다 */
export function replaceFontNames(text: string, map: Record<string, string>): string {
	const pairs = Object.entries(map).filter(([a, b]) => a && b && a !== b);
	const swap = (v: string) => pairs.reduce((s, [a, b]) => swapFontName(s, a, b), v);
	return text
		// 인라인 style 은 &quot; 로 감싸므로 그 「;」에서 값을 끊지 않는다
		.replace(/(font-family\s*:\s*)((?:&quot;|[^;}<>])+)/g, (_, k: string, v: string) => k + swap(v))
		.replace(/(--font(?:-head)?\s*:\s*)([^;}]+)/g, (_, k: string, v: string) => k + swap(v));
}

/** 프레젠테이션의 글꼴 이름을 바꾸고 다시 잇는다. 고친 파일 수를 돌려준다.
 *  미리보기만 대체 글꼴로 잇지 않고 이름 자체를 바꾸는 까닭: 내보낸 PPTX 도 같은 글꼴을 써야 화면과 PowerPoint 가 같게 보인다 */
export async function replaceFonts(dir: string, deck: Deck, map: Record<string, string>): Promise<number> {
	let n = 0;
	for (const file of ["theme.css", ...deck.slides.map((s) => s.file)]) {
		const text = await api.readText(dir, file).catch(() => null);
		if (text == null) continue;
		const next = replaceFontNames(text, map);
		if (next !== text) { await api.writeText(dir, file, next); n++; }
	}
	await linkFonts(dir, deck);
	return n;
}

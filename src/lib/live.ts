// Claude 가 지금 손대는 자리 — 무대 슬라이드 위 표시(ClaudeMarks.tsx) · 쪽 목록 미리보기 표시의 상태.
// claude 의 stream-json 사건(store.ts 의 claude 듣기)에서 도구 하나를 「표시 하나(Mark)」로 세운다.
//
//   읽기   Read 가 쪽 파일을 읽는 동안 → 슬라이드를 훑는 띠
//   고침   Edit · MultiEdit — 입력이 흘러오는 동안 old_string 이 다 오면 바꿀 요소를 찾아 테두리, new_string 은 말풍선에 타자 치듯
//          도구가 끝나면 「고침 · 끝나면 반영」으로 남는다 (턴은 작업 사본에서 돌아 프레젠테이션 쪽은 턴이 끝나야 바뀐다)
//   새로   Write — 쪽 전체
//   반영   턴이 프레젠테이션에 얹히면 바뀐 요소를 잠깐 빛낸다 (Fresh)
//
// 2026.12.01 : 보내고 나면 대화 칸의 점 하나뿐이라, 슬라이드만 보고는 Claude 가 일하는지 · 어디를 고치는지 알 수 없었다.
//              자리를 찾는 글 · 선택자는 여기서 뽑고(hintsOf), 그 글이 있는 요소의 자리는 슬라이드 런타임이 잰다(rt.js claudeFind).
import { create } from "zustand";

export type Verb = "read" | "edit" | "write";
/** 도구 하나. old · neu 는 도구 입력의 HTML 그대로 (neu 는 흘러오는 중이면 앞부분만) */
export type Mark = { id: string; turn: string; verb: Verb; file?: string; old?: string; neu?: string; at: number; end?: number; err?: boolean };
/** 프레젠테이션에 방금 얹힌 고침 — 그 쪽이 다시 그려지면 이 글이 있는 요소를 빛낸다. whole 은 쪽을 통째로 새로 쓴 것 */
export type Fresh = { file: string; neu: string[]; whole: boolean; at: number };

export const useLive = create<{ marks: Mark[]; fresh: Fresh[] }>()(() => ({ marks: [], fresh: [] }));

const VERB: Record<string, Verb> = { Read: "read", Edit: "edit", MultiEdit: "edit", Write: "write" };
/** 반영 빛이 머무는 시간 */
export const FRESH_MS = 4500;
/** 읽기는 몇 ms 만에 끝나 띠가 번쩍이기만 한다 — 적어도 이만큼은 보인다 */
const READ_MIN = 1200;

const patch = (id: string, fn: (m: Mark) => Mark) => useLive.setState((s) => ({ marks: s.marks.map((m) => (m.id === id ? fn(m) : m)) }));

/** 흘러오는 도구 입력 — 턴마다 말 덩이 안의 번호(index) → 도구. 말 덩이가 새로 열리면 번호가 0 부터 다시 간다 */
const blocks = new Map<string, Map<number, { id: string; buf: string }>>();
const dirty = new Map<string, { turn: string; index: number; rel: (p?: string) => string | undefined }>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** 새 말 덩이 */
export function liveMessage(turn: string) {
	blocks.get(turn)?.clear();
}

/** 도구 시작 — 이름만 온다. 입력은 뒤따라 조각으로 */
export function liveStart(turn: string, index: number, id: string, name: string) {
	const verb = VERB[name];
	if (!verb) return;
	if (!blocks.has(turn)) blocks.set(turn, new Map());
	blocks.get(turn)!.set(index, { id, buf: "" });
	useLive.setState((s) => ({ marks: [...s.marks, { id, turn, verb, at: Date.now() }] }));
}

/** 도구 입력 조각 — 모았다가 잠깐(120ms)마다 읽는다. 조각마다 화면을 바꾸면 큰 Write 에서 수천 번 다시 그린다 */
export function liveDelta(turn: string, index: number, part: string, rel: (p?: string) => string | undefined) {
	const b = blocks.get(turn)?.get(index);
	if (!b) return;
	b.buf += part;
	dirty.set(b.id, { turn, index, rel });
	timer ??= setTimeout(flush, 120);
}

function flush() {
	timer = undefined;
	for (const [id, { turn, index, rel }] of dirty) {
		const b = blocks.get(turn)?.get(index);
		if (!b) continue;
		const file = field(b.buf, "file_path");
		const old = field(b.buf, "old_string", true);
		const neu = field(b.buf, "new_string") ?? field(b.buf, "content");
		patch(id, (m) => (m.end ? m : { ...m, file: file ? rel(file) : m.file, old: old ?? m.old, neu: neu ?? m.neu }));
	}
	dirty.clear();
}

/** 다 온 도구 입력 (assistant 사건) — 흘러온 조각을 못 받았거나 MultiEdit 의 둘째 고침부터를 여기서 채운다 */
export function liveInput(id: string, name: string, input: any, rel: (p?: string) => string | undefined) {
	if (!VERB[name]) return;
	const i = input || {};
	const edits: { old_string?: string; new_string?: string }[] = name === "MultiEdit" ? i.edits || [] : [];
	patch(id, (m) => ({
		...m,
		file: rel(i.file_path || i.path) ?? m.file,
		old: name === "MultiEdit" ? edits.map((e) => e.old_string || "").join("\n") : i.old_string ?? m.old,
		neu: name === "MultiEdit" ? edits.map((e) => e.new_string || "").join("\n") : (i.new_string ?? i.content ?? m.neu),
	}));
}

/** 도구 결과 — 끝. 실패한 고침은 표시를 걷는다 (Claude 가 보통 다시 해 본다) */
export function liveEnd(id: string, err: boolean) {
	const m = useLive.getState().marks.find((x) => x.id === id);
	if (!m || m.end) return;
	if (err) return useLive.setState((s) => ({ marks: s.marks.filter((x) => x.id !== id) }));
	const now = Date.now();
	if (m.verb === "read") {
		// 읽은 표시는 남겨 둘 까닭이 없다 — 띠가 한 번 지나가면 걷는다
		setTimeout(() => useLive.setState((s) => ({ marks: s.marks.filter((x) => x.id !== id) })), Math.max(0, m.at + READ_MIN - now));
		return;
	}
	patch(id, (x) => ({ ...x, end: now }));
}

/** 턴 끝 — 표시를 모두 걷는다. 프레젠테이션에 얹혔으면(landed) 고친 쪽마다 반영 빛을 세운다 */
export function liveFinish(turn: string, landed: boolean) {
	blocks.delete(turn);
	const st = useLive.getState();
	const mine = st.marks.filter((m) => m.turn === turn);
	if (!mine.length) return;
	const now = Date.now();
	const fresh: Fresh[] = [];
	if (landed) {
		for (const m of mine) {
			if (m.verb === "read" || !m.end || m.err || !m.file) continue;
			const f = fresh.find((x) => x.file === m.file) ?? (fresh.push({ file: m.file, neu: [], whole: false, at: now }), fresh.at(-1)!);
			if (m.verb === "write") f.whole = true;
			else if (m.neu) f.neu.push(m.neu);
		}
	}
	useLive.setState((s) => ({ marks: s.marks.filter((m) => m.turn !== turn), fresh: [...s.fresh.filter((x) => !fresh.some((y) => y.file === x.file)), ...fresh] }));
	if (fresh.length) setTimeout(() => useLive.setState((s) => ({ fresh: s.fresh.filter((x) => Date.now() - x.at < FRESH_MS) })), FRESH_MS + 50);
}

/** 반쯤 온 JSON 에서 글 칸 하나. closed 면 닫는 따옴표까지 온 것만 (old_string 은 다 와야 찾을 수 있다) */
export function field(buf: string, key: string, closed = false): string | undefined {
	const m = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)(")?`).exec(buf);
	if (!m || (closed && !m[2])) return undefined;
	// 끝이 잘린 탈출 문자(\ · \u12)는 떼고 읽는다
	const raw = m[2] ? m[1] : m[1].replace(/\\(u[0-9a-fA-F]{0,3})?$/, "");
	try { return JSON.parse(`"${raw}"`); } catch { return undefined; }
}

const ENT: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", middot: "·" };
const decode = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
	if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : all; }
	return ENT[e.toLowerCase()] ?? all;
});

/** 고침 조각의 사람이 읽는 글 — 앞뒤가 태그 한가운데서 잘렸어도 (old_string 은 어디서든 끊긴다) */
function textOf(html: string) {
	return html
		.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
		// 앞이 태그 안에서 시작했다 — `class="a">글` 의 `class="a">`
		.replace(/^[^<]*?>/, (m) => (/=/.test(m) ? " " : m))
		// 뒤가 태그 안에서 끝났다
		.replace(/<[^>]*$/, " ");
}

/** 고침 조각에서 요소를 찾을 실마리 — 글 조각들, 글이 없으면 class · id · CSS 규칙의 선택자 */
export function hintsOf(html?: string): { texts: string[]; sels: string[] } {
	if (!html) return { texts: [], sels: [] };
	const texts: string[] = [];
	for (const seg of textOf(html).split(/<[^>]*>/)) {
		const s = decode(seg).replace(/\s+/g, " ").trim();
		// 글자 · 숫자가 둘 이상 이어진 것만 — 「·」 「|」 같은 부호 하나로는 엉뚱한 요소가 걸린다
		if (/[\p{L}\p{N}]{2,}/u.test(s) && !texts.includes(s)) texts.push(s.length > 80 ? s.slice(0, 80) : s);
	}
	const sels: string[] = [];
	const add = (s: string) => { if (!sels.includes(s) && sels.length < 4) sels.push(s); };
	for (const m of html.matchAll(/\sclass\s*=\s*"([^"]+)"/g)) {
		const cls = m[1].trim().split(/\s+/).filter((c) => /^[A-Za-z_][\w-]*$/.test(c));
		if (cls.length) add("." + cls.join("."));
	}
	for (const m of html.matchAll(/\sid\s*=\s*"([A-Za-z_][\w-]*)"/g)) add("#" + m[1]);
	// 쪽 안 <style> · theme.css 의 규칙 — 「.title { color … }」 를 고치면 .title 요소들이 바뀐다
	// 선택자 목록(「.sub, .note」)은 하나씩. class · id 가 든 것만 — 「h1」 같은 태그만의 선택자는 쪽의 같은 태그를 모두 짚는다
	if (!/<\w/.test(html)) for (const m of html.matchAll(/([^{};]+)\{/g)) {
		for (const part of m[1].split(",")) {
			const s = part.trim();
			if (/[.#]/.test(s) && /^[.#\w][\w\s.#>+~:()-]*$/.test(s)) add(s);
		}
	}
	return { texts: texts.slice(0, 6), sels };
}

/** 말풍선에 흘릴 새 글 — 끝에서 n 자 (태그를 빼고). 글이 없는 고침(서식 · 자리)이면 빈 글 */
export function typing(html: string | undefined, n = 56) {
	if (!html) return "";
	const s = decode(html.replace(/<(style|script)\b[^>]*>[\s\S]*?(<\/\1>|$)/gi, " ").replace(/<[^>]*(>|$)/g, " ")).replace(/\s+/g, " ").trim();
	if (!/[\p{L}\p{N}]{2,}/u.test(s)) return "";
	return s.length > n ? "…" + s.slice(-n) : s;
}

/** 쪽 파일이 아닌 프레젠테이션 전체 꾸밈(theme.css 등) — 모든 쪽에 걸친다 */
export const isTheme = (file?: string) => !!file && /\.css$/i.test(file);

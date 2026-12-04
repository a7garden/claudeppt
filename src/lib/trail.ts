// 작업 과정 — Claude 가 한 턴 안에서 무엇을 언제 했는지 시간순으로 남긴다 (Talk.tsx Trail). 쪽 목록 · 무대 위 표시는 live.ts 가 맡는다.
// claude 의 stream-json 사건(claude.rs)을 받아 단계로 접는다. 화면은 이것을 슬라이드 말로 바꿔 그린다(파일 이름이 아니라 「슬라이드 3」).
// 2026.12.01 : 보내고 나서 첫 글자가 올 때까지 뛰는 점 하나뿐이라 Claude 가 일하는지 멈췄는지 알 수 없었다.
//              생각(요약 글 · 토큰 수) · 도구 시작과 끝 · 앱이 하는 일(표시 그림 · 반영)을 모두 단계로 보인다.

import { toolName } from "./legacy";

/** 단계 하나. at · end 는 ms 시각 — end 가 없으면 아직 하는 중이다.
 *  think : 생각. text 는 Claude Code 가 주는 요약 글(모델 · 설정에 따라 비어 온다) · tokens 는 어림 토큰 수
 *  tool  : 도구. id 로 끝(tool_result)을 잇는다. file 은 덱 기준 경로 · note 는 고친 뒤 글의 앞부분 · query 는 찾은 말
 *  say   : 답 글 덩이. 글은 Turn.reply 에 있고 여기는 「답 쓰는 중」을 가리는 데만 쓴다 (줄로 그리지 않는다)
 *  phase : 앱이 하는 일 (표시 그림 · 그림 생성 · 반영 …). label 은 이미 화면 말이다 */
export type Step =
	| { k: "think"; at: number; end?: number; text: string; tokens?: number }
	| { k: "tool"; at: number; end?: number; id: string; name: string; file?: string; nos?: number[]; note?: string; query?: string; err?: boolean }
	| { k: "say"; at: number; end?: number }
	| { k: "phase"; at: number; end?: number; label: string };

export const EDITS = ["Edit", "Write", "MultiEdit"];

/** 쪽 HTML 조각에서 사람이 읽는 글만 — 고친 결과를 「무엇을 고쳤나」로 보이려고. 태그만 바꾼 고침이면 빈 글 */
export function plain(html: string | undefined, max = 48) {
	if (!html) return undefined;
	const s = html
		.replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, " ")
		.replace(/<[^>]*>/g, " ")
		.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
		.replace(/\s+/g, " ")
		.trim();
	// 글자가 아닌 것(서식 한 줄 · 숫자만)은 보여도 뜻이 없다
	if (!/[\p{L}]{2,}/u.test(s)) return undefined;
	return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

/** 앱의 턴 도구 (mcp.rs): Claude Code 는 mcp__decko__look 꼴로, Codex 도 그 꼴로 옮겨 온다 (engine.rs) */
const AGENT = "mcp__decko__";

/** 도구 입력 → 단계에 남길 것. rel 은 작업 사본 기준 경로를 덱 기준으로 바꾼다 (store.ts relOf) */
export function toolInfo(raw: string, input: any, rel: (p?: string) => string | undefined): Pick<Extract<Step, { k: "tool" }>, "file" | "note" | "query" | "nos"> {
	const name = toolName(raw);
	const i = input || {};
	if (name === "Glob" || name === "Grep") return { file: rel(i.path), query: i.pattern };
	// 턴 도구: 그려 본 · 잰 슬라이드 번호, 찾은 말
	if (name.startsWith(AGENT)) {
		// 그림 받기(grab.rs · 2026.12.04): 받은 곳의 주소 이름을 웹 찾기처럼 보인다
		if (name === AGENT + "image") { try { return { query: new URL(i.url).hostname }; } catch { return { query: i.url }; } }
		const nos = Array.isArray(i.slides) ? i.slides.filter((n: unknown) => Number.isInteger(n)) : undefined;
		return { nos: nos?.length ? nos : undefined, query: typeof i.query === "string" ? i.query : undefined };
	}
	if (name === "WebSearch") return { query: i.query };
	if (name === "WebFetch") { try { return { query: new URL(i.url).hostname }; } catch { return { query: i.url }; } }
	const note = name === "Write" ? plain(i.content) : name === "Edit" ? plain(i.new_string) : name === "MultiEdit" ? plain(i.edits?.at(-1)?.new_string) : undefined;
	return { file: rel(i.file_path || i.path), note };
}

/** 하는 중인 단계 — 맨 뒤에서 끝나지 않은 것. 도구가 도는 동안 생각이 끼지 않으므로 뒤에서 찾으면 된다 */
export const openStep = (trail: Step[] | undefined) => {
	for (let i = (trail?.length ?? 0) - 1; i >= 0; i--) if (trail![i].end == null) return trail![i];
	return undefined;
};

/** 모든 단계를 닫는다 — 턴이 끝났거나 멈췄다. 끝 소식을 못 받은 도구도 여기서 닫힌다 */
export const closeAll = (trail: Step[] | undefined, now = Date.now()) => trail?.map((s) => (s.end == null ? { ...s, end: now } : s));

/** 화면 줄. 이어진 같은 일은 한 줄로 — 「읽음 슬라이드 2 · 3 · 5」. 하는 중인 단계는 따로 한 줄 (merge 하지 않는다) */
export type Row =
	| { k: "think"; at: number; end?: number; text: string; tokens?: number }
	| { k: "tool"; verb: Verb; at: number; end?: number; files: string[]; nos: number[]; note?: string; query?: string; err: boolean; n: number }
	| { k: "phase"; at: number; end?: number; label: string };
/** look: 슬라이드를 그려 봄 · check: 규칙 점검 · PPTX 모양 재기 · web: 웹 찾기 (턴 도구 · 웹 찾기 2026.12.03) */
export type Verb = "read" | "edit" | "find" | "look" | "check" | "web" | "other";

/** Write 도 「고침」이다 — 새 쪽인지 덮어쓴 쪽인지는 도구 입력으로 가릴 수 없고, 사람에게는 둘 다 그 쪽이 바뀐 것이다 */
export const verbOf = (raw: string): Verb => {
	const name = toolName(raw);
	if (name.startsWith(AGENT)) {
		const t = name.slice(AGENT.length);
		return t === "look" ? "look" : t === "measure" || t === "pptx" ? "check" : t === "image" ? "web" : "find";
	}
	if (name === "WebSearch" || name === "WebFetch") return "web";
	return name === "Read" ? "read" : EDITS.includes(name) ? "edit" : name === "Glob" || name === "Grep" ? "find" : "other";
};

export function rows(trail: Step[] | undefined): Row[] {
	const out: Row[] = [];
	for (const s of trail ?? []) {
		if (s.k === "say") continue;
		if (s.k !== "tool") { out.push({ ...s }); continue; }
		const verb = verbOf(s.name);
		const prev = out.at(-1);
		// 끝난 것끼리만 합친다: 하는 중인 줄은 혼자 서야 「지금」이 보인다. 찾기 · 웹 찾기는 말이 달라 합치지 않는다
		if (prev?.k === "tool" && prev.verb === verb && verb !== "find" && verb !== "web" && verb !== "other" && prev.end != null && s.end != null && !s.err && !prev.err) {
			if (s.file && !prev.files.includes(s.file)) prev.files.push(s.file);
			for (const n of s.nos ?? []) if (!prev.nos.includes(n)) prev.nos.push(n);
			prev.note = s.note ?? prev.note;
			prev.end = s.end;
			prev.n++;
			continue;
		}
		out.push({ k: "tool", verb, at: s.at, end: s.end, files: s.file ? [s.file] : [], nos: [...(s.nos ?? [])], note: s.note, query: s.query, err: !!s.err, n: 1 });
	}
	return out;
}

/** 접힌 한 줄의 셈 — 생각한 시간 · 읽은 파일 수 · 고친 파일 수 · 실패한 도구 수 */
export function tally(trail: Step[] | undefined) {
	let think = 0, fail = 0;
	const read = new Set<string>(), edit = new Set<string>(), look = new Set<number>();
	for (const s of trail ?? []) {
		if (s.k === "think" && s.end != null) think += s.end - s.at;
		if (s.k !== "tool") continue;
		if (s.err) fail++;
		else if (s.name === "Read" && s.file) read.add(s.file);
		else if (EDITS.includes(s.name) && s.file) edit.add(s.file);
		else if (verbOf(s.name) === "look") for (const n of s.nos ?? []) look.add(n);
	}
	return { think, read: read.size, edit: edit.size, look: look.size, fail };
}

/** 0:41 · 1:05:09 */
export const clock = (ms: number) => {
	const s = Math.max(0, Math.round(ms / 1000));
	const m = Math.floor(s / 60), h = Math.floor(m / 60);
	const p = (n: number) => String(n).padStart(2, "0");
	return h ? `${h}:${p(m % 60)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
};

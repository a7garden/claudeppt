// 이름 · 설명 제안 — 버전을 남길 때 그동안의 요청 · 슬라이드 제목을 연결된 엔진(Claude Code · Codex · Gemini)에 보여 이름 한 줄과 설명 몇 줄을 받는다.
// 부르는 길은 색 제안(colorAsk.ts)과 같은 claude_run 이다. 읽기 전용(review) 모드 · 앱 데이터 폴더에서 돌려 덱 파일 · 대화 기록에 닿지 않는다.
// 제안은 칸을 채우지 않고 자리 글(placeholder)로 먼저 보인다 — 사용자가 Tab 이나 「제안 넣기」로 받는다 (History.tsx VersionForm).
// 2026.12.02 : 처음 만들었다.
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
import { engineRun, useSettings } from "./settings";

export interface NameSuggestion { name: string; notes: string }

const SYSTEM = (lang: "ko" | "en") => `You name a saved version of a presentation, like naming a version in Google Docs.

Reply with only this JSON, no prose, no tools:
{"name":"<version name>","notes":"<description>"}

- Write both in ${lang === "ko" ? "Korean" : "English"}.
- name: 2 to 6 words that say what this version is for or what changed most (e.g. ${lang === "ko" ? "\"1차 보고용\", \"예산 표 반영\", \"표지 · 목차 정리\"" : "\"First review\", \"Budget table added\", \"Cover and outline cleanup\""}). No version numbers, dates, quotes or trailing punctuation.
- notes: up to 4 short lines, each starting with "- ", listing what changed since the previous version in plain words. Merge repeated or tiny requests. Do not invent changes that are not in the input.
- Do not use em dashes.`;

let current: string | null = null;
/** 묻는 중인 것을 멈춘다 — 상자를 닫거나 다시 물을 때 */
export const stopSuggest = () => { if (current) api.claudeStop(current).catch(() => {}); current = null; };

/** 덱 제목 · 슬라이드 제목 · 지난 버전 이름 · 그동안의 요청 → 이름 · 설명 */
export async function suggestVersion(input: { title: string; slides: string[]; requests: string[]; prev: string[] }): Promise<NameSuggestion> {
	const s = useSettings.getState().s;
	const { data } = await api.paths();
	stopSuggest();
	const turn = "n" + Date.now().toString(36);
	current = turn;
	let result = "";
	const un = await listen<{ turn: string; line: string }>("claude", (e) => {
		if (e.payload.turn !== turn) return;
		try { const m = JSON.parse(e.payload.line); if (m.type === "result") result = m.result || ""; } catch { /* 줄 하나가 깨져도 다음 줄은 읽는다 */ }
	});
	const list = (xs: string[]) => xs.map((x) => "- " + x.replace(/\s+/g, " ").slice(0, 160)).join("\n") || "(none)";
	try {
		const r = await api.claudeRun({
			turn, dir: data, mode: "review", system: SYSTEM(s.lang),
			prompt: `Presentation: ${input.title}\n\nSlides:\n${list(input.slides.slice(0, 40))}\n\nPrevious version names:\n${list(input.prev.slice(-5))}\n\nRequests since the previous version:\n${list(input.requests.slice(-30))}`,
			// 짧게 고르는 일이라 생각 깊이는 낮게. 모델은 사람이 고른 것을 따른다
			...engineRun(s), effort: "low",
		});
		if (current !== turn) throw new Error("stopped");
		if (r.code !== 0 && !result) throw new Error(r.stderr.trim().split("\n").slice(-2).join(" ") || `exit ${r.code}`);
	} finally {
		un();
		if (current === turn) current = null;
	}
	return parseSuggestion(result);
}

/** 엔진의 답을 읽는다 — 꼴이 틀리면 버린다. 이름은 한 줄 60자, 설명은 「- 」 줄 넷까지 */
export function parseSuggestion(text: string): NameSuggestion {
	let v: any;
	try { v = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || ""); } catch { throw new Error("bad suggestion"); }
	const name = typeof v?.name === "string" ? v.name.replace(/\s+/g, " ").replace(/^["'「]|["'」.。]$/g, "").trim().slice(0, 60) : "";
	if (!name) throw new Error("bad suggestion");
	const notes = typeof v?.notes === "string"
		? v.notes.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean).slice(0, 4).map((l: string) => (l.startsWith("- ") ? l : "- " + l.replace(/^[-*•]\s*/, ""))).join("\n")
		: "";
	return { name, notes };
}

// ── 새 덱 제목 제안 (2026.12.04) ──
// 처음 화면에서 내용을 쓰다 멈추면 그 내용으로 덱 제목 한 줄을 받는다. 제목 칸을 채우지 않고 자리 글로 보이며, 비워 둔 채 시작하면 그 제안을 쓴다 (Home.tsx Composer).
// 요청 글 첫 줄을 그대로 제목으로 쓰던 것을 바꿨다: 「~만들어 줘」 같은 부탁 말이 표지 제목이 됐다 (사용자)

const TITLE_SYSTEM = (lang: "ko" | "en") => `You title a presentation before it is made, from what the author wrote about it.

Reply with only this JSON, no prose, no tools:
{"title":"<title>"}

- Write it in ${lang === "ko" ? "Korean" : "English"}, unless the description is clearly in another language.
- A real presentation title of 4 to 24 characters that names the subject (e.g. ${lang === "ko" ? "\"겨울철 산불 예방 수칙\", \"2027 상반기 영업 전략\"" : "\"Winter wildfire safety\", \"Sales plan for H1 2027\""}).
- Never echo the request itself: no "make", "please", "slides", "presentation", "card news" or other words about the making.
- Keep names, numbers and dates the author gave. No quotes, emoji or trailing punctuation. Do not use em dashes.`;

let titleTurn: string | null = null;
/** 묻는 중인 제목 제안을 멈춘다: 내용을 다시 고쳐 새로 묻거나 시작했을 때 */
export const stopTitle = () => { if (titleTurn) api.claudeStop(titleTurn).catch(() => {}); titleTurn = null; };

/** 내용 → 덱 제목 한 줄. 자료 이름이 있으면 함께 준다 (내용이 짧을 때 주제를 가늠하는 단서가 된다) */
export async function suggestTitle(content: string, files: string[] = []): Promise<string> {
	const s = useSettings.getState().s;
	const { data } = await api.paths();
	stopTitle();
	const turn = "t" + Date.now().toString(36);
	titleTurn = turn;
	let result = "";
	const un = await listen<{ turn: string; line: string }>("claude", (e) => {
		if (e.payload.turn !== turn) return;
		try { const m = JSON.parse(e.payload.line); if (m.type === "result") result = m.result || ""; } catch { /* 줄 하나가 깨져도 다음 줄은 읽는다 */ }
	});
	// 엔진이 멈추면(로그인 대기 · 네트워크) 「제목을 짓는 중」이 끝나지 않았다. 30초면 그만둔다 (2026.12.04)
	const limit = setTimeout(() => { if (titleTurn === turn) stopTitle(); }, 30000);
	try {
		const r = await api.claudeRun({
			turn, dir: data, mode: "review", system: TITLE_SYSTEM(s.lang),
			// 아주 긴 글은 앞 4000자면 주제가 드러난다
			prompt: `Description:\n${content.trim().slice(0, 4000)}` + (files.length ? `\n\nAttached files: ${files.slice(0, 8).join(", ")}` : ""),
			...engineRun(s), effort: "low",
		});
		if (titleTurn !== turn) throw new Error("stopped");
		if (r.code !== 0 && !result) throw new Error(r.stderr.trim().split("\n").slice(-2).join(" ") || `exit ${r.code}`);
	} finally {
		clearTimeout(limit);
		un();
		if (titleTurn === turn) titleTurn = null;
	}
	return parseTitle(result);
}

/** 엔진의 답을 읽는다: 한 줄 48자. 꼴이 틀리면 버린다 */
export function parseTitle(text: string): string {
	let v: any;
	try { v = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || ""); } catch { throw new Error("bad title"); }
	const title = typeof v?.title === "string" ? v.title.replace(/\s+/g, " ").replace(/^["'「『]+|["'」』.。!?]+$/g, "").trim().slice(0, 48) : "";
	if (!title) throw new Error("bad title");
	return title;
}

/** 지난번에 물은 내용과 견줘 제목을 다시 물을 만큼 달라졌는가: 처음이거나, 앞머리가 바뀌었거나, 길이가 4분의 1 넘게(24자 이상) 바뀌었을 때 */
export function enoughChange(prev: string, now: string) {
	if (!prev) return true;
	if (prev === now) return false;
	// 앞머리는 지난번 글 길이까지만 견준다: 짧은 글 뒤에 이어 쓴 것을 앞머리가 바뀐 것으로 보지 않게
	// 지금 글이 더 짧으면 그 길이까지만: 끝 글자 하나를 지워도 앞머리가 바뀐 것으로 보여 다시 물었다 (2026.12.04)
	const n = Math.min(40, prev.length, now.length);
	if (prev.slice(0, n) !== now.slice(0, n)) return true;
	return Math.abs(now.length - prev.length) >= Math.max(24, prev.length * 0.25);
}

/** 내용 칸 글자 크기: 80자까지 26px, 그 뒤로 길이가 두 배가 될 때마다 3.6px 씩 작아져 15px 에서 멈춘다. 줄바꿈 하나는 30자로 센다.
 *  글이 작아질수록 줄 사이를 넓히고 굵기를 낮춘다: 큰 글의 빽빽한 줄 간격 · 500 굵기를 작은 글에 그대로 쓰면 긴 글이 덩어리로 보인다 */
export function contentSize(text: string) {
	const len = text.length + (text.match(/\n/g)?.length ?? 0) * 30;
	const size = len <= 80 ? 26 : Math.max(15, 26 - 3.6 * Math.log2(len / 80));
	const k = (26 - size) / 11;
	return { size: Math.round(size * 10) / 10, line: Math.round((1.35 + 0.2 * k) * 100) / 100, weight: size > 19 ? 500 : 400 };
}

// 이름 · 설명 제안 — 버전을 남길 때 그동안의 요청 · 슬라이드 제목을 연결된 엔진(Claude Code · Codex · Gemini)에 보여 이름 한 줄과 설명 몇 줄을 받는다.
// 부르는 길은 색 제안(colorAsk.ts)과 같은 claude_run 이다. 읽기 전용(review) 모드 · 앱 데이터 폴더에서 돌려 프레젠테이션 파일 · 대화 기록에 닿지 않는다.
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

/** 프레젠테이션 제목 · 슬라이드 제목 · 지난 버전 이름 · 그동안의 요청 → 이름 · 설명 */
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

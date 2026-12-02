// 색 제안의 「Claude 에게 묻기」 — 말로 적은 분위기 · 기관 · 주제를 기준 색과 배색 종류로 바꾼다.
// Claude 는 두 값만 고르고, 실제 색 한 벌은 oklch.ts 가 만든다. Claude 가 hex 를 여러 개 내게 하면 대비 · 색약 구분을 다시 검사해야 하고,
// 떨어지면 고칠 길이 없다. 두 값만 받으면 결과는 늘 같은 검사를 통과한 색이다.
// 부르는 길은 글꼴 찾기 · 점검 검토와 같은 claude_run 이다. 읽기 전용(review) 모드로 돌려 파일을 고칠 수 없게 한다.
// 2026.11.30 : 처음 만들었다.
// 2026.12.02 : 배색은 같은 계열(유사색 · 단색)만 고르게 한다 — 「색 제안」 카드가 그 둘만 보인다.
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
import { tNow } from "./i18n";
import { FAMILY, type Harmony } from "./oklch";
import { engineRun, useSettings } from "./settings";

const SYSTEM = (lang: "ko" | "en") => `You pick a base color for a presentation template. The app builds the full palette from your choice and checks contrast and color-blind separation itself, so you choose only two things.

Reply with only this JSON, no prose, no tools:
{"seed":"#RRGGBB","harmony":"analogous|mono","why":"<one short sentence in ${lang === "ko" ? "Korean" : "English"}>"}

- seed: the accent color that fits the description, as it would appear on white slides. Prefer medium to deep colors; avoid near-white, pale pastels and pure black.
- If the description names a real organization or brand and you know its widely published brand color, use that. Otherwise infer from the mood, field and audience.
- harmony: the palette stays in the seed's color family. analogous for a unified look with distinguishable chart series; mono for ordered data or a very restrained, formal tone.
- why: say what the color and harmony convey, without hex codes.`;

export interface ColorPick { seed: string; harmony: Harmony; why: string }

let current: string | null = null;
/** 묻는 중인 것을 멈춘다 */
export const stopColorAsk = () => { if (current) api.claudeStop(current).catch(() => {}); };

/** 설명 한 줄 → 기준 색 · 배색 종류. 프레젠테이션이 열려 있으면 제목을 함께 준다 (주제가 색을 고르는 단서가 된다) */
export async function askColor(text: string, deckTitle?: string): Promise<ColorPick> {
	const s = useSettings.getState().s;
	// 돌 자리는 앱 데이터 폴더 — 프레젠테이션 폴더에서 돌리면 그 프레젠테이션의 대화 기록(.claudeppt/sessions)에 색 묻기가 섞인다
	const { data } = await api.paths();
	const turn = "c" + Date.now().toString(36);
	current = turn;
	let result = "";
	const un = await listen<{ turn: string; line: string }>("claude", (e) => {
		if (e.payload.turn !== turn) return;
		try { const m = JSON.parse(e.payload.line); if (m.type === "result") result = m.result || ""; } catch { /* 줄 하나가 깨져도 다음 줄은 읽는다 */ }
	});
	try {
		const r = await api.claudeRun({
			turn, dir: data, mode: "review", system: SYSTEM(s.lang),
			prompt: (deckTitle ? `Presentation title: ${deckTitle}\n` : "") + `Description: ${text.trim()}`,
			// 두 값만 고르는 짧은 일이라 생각 깊이는 낮게 둔다. 모델은 사람이 고른 것을 따른다
			...engineRun(s), effort: "low",
		});
		if (r.code !== 0 && !result) throw new Error(r.stderr.trim().split("\n").slice(-2).join(" ") || `Claude exit ${r.code}`);
	} finally {
		un();
		if (current === turn) current = null;
	}
	return parsePick(result);
}

/** Claude 의 답을 읽는다 — 꼴이 틀리면 버린다. 색은 대문자 #RRGGBB, 배색은 같은 계열 둘 중 하나만 받는다 */
export function parsePick(text: string): ColorPick {
	let v: any;
	try { v = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || ""); } catch { throw new Error(tNow("colorAskBad")); }
	const seed = typeof v?.seed === "string" && /^#[0-9a-f]{6}$/i.test(v.seed.trim()) ? v.seed.trim().toUpperCase() : null;
	if (!seed) throw new Error(tNow("colorAskBad"));
	const harmony = (FAMILY as readonly string[]).includes(v?.harmony) ? (v.harmony as Harmony) : "analogous";
	return { seed, harmony, why: typeof v?.why === "string" ? v.why.slice(0, 200) : "" };
}

// 잉크를 수식으로 — 리본 「그리기 › 변환 › 잉크를 수식으로」 (2026.12.02).
// 고른 잉크 획을 슬라이드 창(rt.js inkImage)이 흰 바탕 그림으로 그려 넘기면, 그 그림을 Claude 에게 보여 LaTeX 한 줄을 받는다.
// 받은 식은 바로 넣지 않는다 — 수식 읽기 상자(InkMath.tsx)에서 미리 보고 고친 뒤 넣는다 (손글씨는 잘못 읽기 쉽다).
// 부르는 길은 색 묻기(colorAsk.ts) · 점검 검토와 같은 claude_run 의 읽기 전용(review) 모드다. 그림은 앱 데이터 폴더에 파일로 두고 Read 로 읽게 한다
// (점검 검토가 쪽 그림을 보이는 길과 같다 · 대화에 그림을 바로 붙이는 길은 claude_run 에 없다).
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
import { tNow } from "./i18n";
import { useSettings } from "./settings";

/** 그림을 둘 자리 — 앱 데이터 폴더 안. 한 장만 두고 매번 덮어쓴다 */
const PIC = ".claudeppt/run/ink-math.png";

const SYSTEM = `You transcribe handwritten math from a picture into LaTeX for a presentation app.

Read the picture file named in the request with the Read tool, then reply with only this JSON, no prose:
{"latex":"<one line of LaTeX>"}

- Write only what is drawn. Do not solve, simplify or complete the expression.
- Use only this subset (the app draws nothing else): letters, digits, + - = < > ( ) [ ] , . / | !, ^{} and _{} for scripts, \\frac{}{}, \\sqrt{} and \\sqrt[n]{}, \\sum \\prod \\int with _{} ^{} limits, \\left( \\right), \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}, \\text{}, \\sin \\cos \\tan \\log \\ln \\lim, Greek letters (\\alpha … \\omega, \\Delta …), \\pm \\times \\cdot \\div \\le \\ge \\ne \\approx \\infty \\to \\partial \\in.
- If a stroke is unclear, pick the most likely reading for a math expression.
- If the picture holds no math at all, reply {"latex":""}.`;

let current: string | null = null;
/** 읽는 중인 것을 멈춘다 */
export const stopInkMath = () => { if (current) api.claudeStop(current).catch(() => {}); };

/** 잉크 그림(PNG data URL) → LaTeX 한 줄 */
export async function readInkMath(png: string): Promise<string> {
	const s = useSettings.getState().s;
	// 돌 자리는 앱 데이터 폴더 — 덱 폴더에서 돌리면 그 덱의 대화 기록에 수식 읽기가 섞인다 (colorAsk 와 같다)
	const { data } = await api.paths();
	await api.writeB64(data, PIC, png.replace(/^data:image\/png;base64,/, ""));
	const turn = "m" + Date.now().toString(36);
	current = turn;
	let result = "";
	const un = await listen<{ turn: string; line: string }>("claude", (e) => {
		if (e.payload.turn !== turn) return;
		try { const m = JSON.parse(e.payload.line); if (m.type === "result") result = m.result || ""; } catch { /* 줄 하나가 깨져도 다음 줄은 읽는다 */ }
	});
	try {
		const r = await api.claudeRun({
			turn, dir: data, mode: "review", system: SYSTEM,
			prompt: `Picture: ${PIC}`,
			// 그림 한 장을 읽는 짧은 일이라 생각 깊이는 낮게 둔다. 모델은 사람이 고른 것을 따른다
			claudePath: s.claude.path, model: s.claude.model, effort: "low",
		});
		if (r.code !== 0 && !result) throw new Error(r.stderr.trim().split("\n").slice(-2).join(" ") || `Claude exit ${r.code}`);
	} finally {
		un();
		if (current === turn) current = null;
	}
	return parseLatex(result);
}

/** Claude 의 답을 읽는다 — JSON 의 latex 한 줄. 꼴이 틀리면 버린다. 줄바꿈 · 감싼 $ 는 걷는다 (수식 상자는 한 줄 식이다) */
export function parseLatex(text: string): string {
	let v: any;
	try { v = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || ""); } catch { throw new Error(tNow("inkMathBad")); }
	if (typeof v?.latex !== "string") throw new Error(tNow("inkMathBad"));
	return v.latex.replace(/[\r\n]+/g, " ").trim().replace(/^\$+|\$+$/g, "").replace(/^\\\[|\\\]$/g, "").trim();
}

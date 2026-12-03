// 템플릿 업데이트 검토 (Figma 「라이브러리 업데이트」 · 2026.12.03)
//
// 프레젠테이션은 템플릿 id 만 적어 두고(deck.json template), 색 · 글꼴 · 글자 크기는 theme.css 의 템플릿 구획에 「적용」할 때 베껴 넣는다.
// 그래서 설정에서 템플릿을 고치면 Claude 가 받는 규칙(prompt.ts templateRules)은 새 값인데 쪽은 옛 값으로 그려져 둘이 어긋난다.
// 열 때 · 템플릿을 고칠 때 두 값을 견주어, 다르면 알리고 검토 판(TplReview.tsx)에 바뀐 값 전후를 보인다. 건너뛴 업데이트는 이 PC 가 기억한다
import { templateBlock } from "./deck";
import type { Template } from "./settings";

/** 구획 안 변수들 — `--이름: 값;`. 같은 이름이 여러 번이면 뒤의 것 */
const varsOf = (block: string) => {
	const m = new Map<string, string>();
	for (const x of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) m.set(x[1], x[2].trim().replace(/\s+/g, " "));
	return m;
};

/** theme.css 의 템플릿 구획 (표시 줄째). 없으면 null — 구획이 없는 옛 프레젠테이션은 견주지 않는다 */
export function tplBlockOf(css: string) {
	const a = css.indexOf("/* @template start"), b = css.indexOf("/* @template end */");
	return a >= 0 && b > a ? css.slice(a, b) : null;
}

/** 바뀐 값 한 줄 — 검토 판(TplReview.tsx)이 전후를 견줘 보인다. kind 로 그리는 꼴이 갈린다(색 칸 · 글꼴 견본 · 수).
 *  --muted · --line · --soft 는 글자 · 바탕 색에서 지어지므로 따로 보이지 않는다 */
export interface Change { v: string; kind: "color" | "font" | "num"; before: string | null; after: string | null }
const DERIVED = new Set(["--muted", "--line", "--soft"]);
export function templateChanges(css: string, tpl: Template): Change[] | null {
	const cur = tplBlockOf(css);
	if (cur == null) return null;
	const a = varsOf(cur), b = varsOf(templateBlock(tpl));
	const kind = (v: string): Change["kind"] => (/^--(ink|paper|accent|c\d+)$/.test(v) ? "color" : /^--font(-head)?$/.test(v) ? "font" : "num");
	// 차례 — 색 · 글꼴 · 글자 위계 · 모양. 사람이 먼저 알아보는 것부터
	const rank = (v: string) => ["--ink", "--paper", "--accent"].includes(v) ? 0 : /^--c\d/.test(v) ? 1 : /^--font/.test(v) ? 2 : /^--f[sw]-/.test(v) ? 3 : 4;
	return [...new Set([...a.keys(), ...b.keys()])]
		.filter((v) => !DERIVED.has(v) && a.get(v) !== b.get(v))
		.sort((x, y) => rank(x) - rank(y))
		.map((v) => ({ v, kind: kind(v), before: a.get(v) ?? null, after: b.get(v) ?? null }));
}
/** 글꼴 변수 값 → 첫 글꼴 이름. 제목 글꼴이 본문 글꼴을 따르면(var(--font)) null */
export const fontName = (v: string | null) => (!v || v.startsWith("var(") ? null : (/^\s*["']?([^"',]+)/.exec(v)?.[1] ?? v).trim());

/** 업데이트 하나를 가리키는 글 — 건너뛴 것을 이 PC 에 적어 둘 열쇠. 템플릿이 또 바뀌면 다른 열쇠라 다시 알린다 */
export function updateKey(deckId: string, tpl: Template) {
	let h = 0;
	for (const ch of templateBlock(tpl)) h = (h * 31 + ch.charCodeAt(0)) | 0;
	return `claudeppt.tplSkip.${deckId}.${(h >>> 0).toString(36)}`;
}

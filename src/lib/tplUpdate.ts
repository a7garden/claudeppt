// 템플릿 업데이트 검토 (Figma 「라이브러리 업데이트」 · 2026.12.03)
//
// 프레젠테이션은 템플릿 id 만 적어 두고(deck.json template), 색 · 글꼴 · 글자 크기는 theme.css 의 템플릿 구획에 「적용」할 때 베껴 넣는다.
// 그래서 설정에서 템플릿을 고치면 Claude 가 받는 규칙(prompt.ts templateRules)은 새 값인데 쪽은 옛 값으로 그려져 둘이 어긋난다.
// 열 때 · 템플릿을 고칠 때 두 값을 견주어, 다르면 무엇이 바뀌었는지 알리고 「업데이트 적용」을 건넨다. 건너뛴 업데이트는 이 PC 가 기억한다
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

/** 바뀐 변수 이름 — 템플릿과 프레젠테이션이 같으면 빈 배열, 견줄 수 없으면 null.
 *  변수만 본다: 구획 첫 줄(템플릿 이름)과 줄 바꿈 · 띄어쓰기는 다르기만 해서는 업데이트가 아니다 */
export function templateDiff(css: string, tpl: Template): string[] | null {
	const cur = tplBlockOf(css);
	if (cur == null) return null;
	const a = varsOf(cur), b = varsOf(templateBlock(tpl));
	return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));
}

/** 바뀐 변수 → 사람이 읽는 묶음 이름 (글자색 · 강조색 · 보조 색 · 글꼴 · 글자 크기 …). 같은 묶음은 한 번만 */
export type ChangeKind = "ink" | "paper" | "accent" | "palette" | "font" | "headFont" | "scale" | "radius" | "stroke" | "margin" | "other";
export function changeKinds(names: string[]): ChangeKind[] {
	const kind = (n: string): ChangeKind =>
		n === "--ink" ? "ink" : n === "--paper" ? "paper" : n === "--accent" ? "accent" : /^--c\d+$/.test(n) ? "palette"
			: n === "--font" ? "font" : n === "--font-head" ? "headFont" : /^--f[sw]-/.test(n) ? "scale"
				: n === "--radius" ? "radius" : n === "--stroke" ? "stroke" : n === "--margin" ? "margin" : "other";
	return [...new Set(names.map(kind))];
}

/** 업데이트 하나를 가리키는 글 — 건너뛴 것을 이 PC 에 적어 둘 열쇠. 템플릿이 또 바뀌면 다른 열쇠라 다시 알린다 */
export function updateKey(deckId: string, tpl: Template) {
	let h = 0;
	for (const ch of templateBlock(tpl)) h = (h * 31 + ch.charCodeAt(0)) | 0;
	return `claudeppt.tplSkip.${deckId}.${(h >>> 0).toString(36)}`;
}

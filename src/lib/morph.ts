// 되돌리기 · 다시 하기를 무대 창에 바로 그려 넣는다 — 쪽 원본 HTML 두 벌의 차이를 요소 길(자식 번호) 단위 고침으로 바꾼다 (2026.12.02).
// 전에는 Ctrl+Z 마다 쪽 파일을 되쓴 뒤 무대 창을 통째로 새로 읽어 갈아 끼웠다 — 글꼴 · 차트 · 자동 맞춤을 다시 그리느라 늦고, 고른 것이 풀렸다.
// 길은 edits.ts 와 같다: .slide 부터 요소 자식(children) 번호. 런타임(rt.js morph)은 모든 길을 먼저 찾은 뒤 고친다 — 넣기 · 지우기로 뒤의 길이 밀리지 않게.
// 고칠 수 없는 차이(쪽 밖 · <head> · 스크립트가 든 조각 · 쪽 뿌리를 통째로)는 null — 그때는 예전대로 창을 새로 읽는다.
//
//   attrs   속성 바꾸기 · 지우기 (null)          html    그 요소의 안 HTML (글 고치기 되돌리기)
//   outer   요소를 통째로 바꾸기                  insert  path 요소의 자식 before 번째 앞에 넣기 (-1 이면 맨 뒤)
//   remove  지우기

export type Morph =
	| { path: number[]; attrs: Record<string, string | null> }
	| { path: number[]; html: string }
	| { path: number[]; outer: string }
	| { path: number[]; before: number; insert: string }
	| { path: number[]; remove: true };

/** 새로 넣는 조각에 들면 창을 새로 읽는다 — innerHTML 로 넣은 스크립트는 돌지 않고, 라이브 요소 · 내장 개체는 새 문서로 다시 떠야 한다 */
const UNSAFE = "script, iframe, object, embed";
/** 고칠 것이 이보다 많으면 창을 새로 읽는 편이 낫다 */
const MAX_OPS = 60;

const rootOf = (doc: Document) => doc.querySelector(".slide") || doc.body;
const unsafe = (html: string) => {
	const t = document.createElement("template");
	t.innerHTML = html;
	return !!t.content.querySelector(UNSAFE);
};
/** 쪽 뿌리를 표시 하나로 바꾼 문서 — 쪽 밖(<head> · 쪽 뒤 스크립트)이 같은지 견준다. 쪽 뿌리의 속성은 고침(path [])으로 넘긴다 */
function shell(doc: Document): string {
	const root = rootOf(doc), mark = doc.createComment("slide");
	root.replaceWith(mark);
	const s = doc.documentElement.outerHTML;
	mark.replaceWith(root);
	// 태그 사이 공백만 다른 것은 같다 — 손 편집이 쪽을 되쓰면(edits.ts) 쪽 뒤에 빈 줄이 하나 붙는다
	return s.replace(/>\s+</g, "><").trim();
}
/** 요소 바로 밑의 글 — 공백뿐인 마디는 빼고 이어진 공백은 하나로 본다 (그려지는 모습이 같다) */
const ownText = (e: Element) => [...e.childNodes].filter((n) => n.nodeType === 3 && /\S/.test(n.nodeValue!)).map((n) => n.nodeValue!.replace(/\s+/g, " ")).join("\u0000");
const sameTags = (a: Element[], b: Element[]) => a.length === b.length && a.every((x, i) => x.tagName === b[i].tagName);

export function morphOps(before: string, after: string): Morph[] | null {
	if (before === after) return [];
	const P = new DOMParser();
	const da = P.parseFromString(before, "text/html"), db = P.parseFromString(after, "text/html");
	if (shell(da) !== shell(db)) return null;
	const out: Morph[] = [];
	// a 를 b 로 — 안에서 고칠 수 없으면 false (부모가 통째로 바꾼다)
	const walk = (a: Element, b: Element, path: number[]): boolean => {
		if (a.tagName !== b.tagName) return false;
		const attrs: Record<string, string | null> = {};
		let changed = false;
		for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) { attrs[name] = value; changed = true; }
		for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) { attrs[name] = null; changed = true; }
		// 차트는 런타임이 그 안에 SVG 를 그려 넣는다 — 안을 고치지 않고 통째로 바꿔 다시 그리게 한다
		if (a.hasAttribute("data-chart") && a.innerHTML !== b.innerHTML) return false;
		const ka = [...a.children], kb = [...b.children];
		if (ownText(a) !== ownText(b)) {
			// 글이 바뀌었다 — 글자 서식(굵게 · 색 조각)이 섞인 문단이라 안을 통째로 넣는다
			if (!path.length || unsafe(b.innerHTML)) return false;
			if (changed) out.push({ path, attrs });
			out.push({ path, html: b.innerHTML });
			return true;
		}
		if (changed) out.push({ path, attrs });
		// 수가 같으면 자리마다 — 태그가 다른 자리는 통째로 바꾼다
		if (ka.length === kb.length) {
			ka.forEach((x, i) => { if (x.outerHTML !== kb[i].outerHTML && !walk(x, kb[i], [...path, i])) replace(kb[i], [...path, i]); });
			return true;
		}
		// 자식 하나가 빠졌거나(지우기 되돌리기 · 넣기) 하나가 들어왔다 — 처음 어긋난 자리에서 하나를 빼고 넣으면 나머지 짜임이 맞는지
		const k = ka.findIndex((x, i) => x.outerHTML !== kb[i]?.outerHTML);
		if (ka.length === kb.length + 1 && sameTags([...ka.slice(0, k), ...ka.slice(k + 1)], kb)) {
			out.push({ path: [...path, k], remove: true });
			ka.forEach((x, i) => { if (i === k) return; const y = kb[i < k ? i : i - 1]; if (x.outerHTML !== y.outerHTML && !walk(x, y, [...path, i])) replace(y, [...path, i]); });
			return true;
		}
		const j = kb.findIndex((y, i) => y.outerHTML !== ka[i]?.outerHTML);
		if (kb.length === ka.length + 1 && sameTags(ka, [...kb.slice(0, j), ...kb.slice(j + 1)])) {
			if (unsafe(kb[j].outerHTML)) return false;
			out.push({ path, before: j < ka.length ? j : -1, insert: kb[j].outerHTML });
			ka.forEach((x, i) => { const y = kb[i < j ? i : i + 1]; if (x.outerHTML !== y.outerHTML && !walk(x, y, [...path, i])) replace(y, [...path, i]); });
			return true;
		}
		return false;
	};
	let bad = false;
	const replace = (b: Element, path: number[]) => {
		if (!path.length || unsafe(b.outerHTML)) bad = true;
		else out.push({ path, outer: b.outerHTML });
	};
	if (!walk(rootOf(da), rootOf(db), []) || bad || out.length > MAX_OPS) return null;
	return out;
}

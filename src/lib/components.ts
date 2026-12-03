// 컴포넌트 · 인스턴스 (Figma 「Components」 · 2026.12.03)
//
//   원본      components/<id>.html — 부품 하나(카드 · 배지 · 출처 줄 …)의 HTML 조각. deck.json components 에 id · 이름이 있다
//   인스턴스  쪽 안에 펼친 사본 — 뿌리에 data-comp="<id>", 인스턴스마다 다르게 쓸 자리(글 · 그림)에 data-slot="<이름>"
//   맞추기    원본이 바뀌면 인스턴스를 원본으로 다시 짓는다. 인스턴스의 자리 글 · 그림 주소, 뿌리의 자리 · 크기 · 이름 · 애니메이션 · 링크는 지킨다
//
// 참조(<use> 같은 꼴)가 아니라 펼친 사본으로 두는 까닭: 쪽 HTML 이 혼자 서 있어야 PPTX 내보내기 · 쪽 그림 · 손 편집 되쓰기(edits.ts 자식 번호 길)가
// 지금처럼 돈다. Claude 도 쪽 파일 하나만 읽고 부품을 본다.
//
// 목차
//   CompRef · compFile · newCompId        목차 항목 · 원본 파일 자리 · 새 id
//   markSlots                              원본으로 만들 요소에 자리 표시를 단다
//   rebuild                                원본 HTML + 인스턴스 → 다시 지은 인스턴스
//   syncSlide · resetIn · detachIn         쪽 HTML 글 단위 — 맞추기 · 원본대로 되돌리기 · 인스턴스 분리 (바뀐 것이 없으면 null)

/** w · h 는 만들 때의 크기 — 리본 「삽입 › 컴포넌트」가 흐름 배치 부품을 쪽에 절대 위치로 놓을 때 쓴다 */
export interface CompRef { id: string; name: string; w?: number; h?: number }

export const COMP_DIR = "components";
export const compFile = (id: string) => `${COMP_DIR}/${id}.html`;
export const COMP_ID = /^c[a-z0-9]{4,16}$/;
export const newCompId = () => "c" + Math.random().toString(36).slice(2, 10).padEnd(6, "0");

/** 글 줄 안에 드는 꾸밈 요소 — 이것만 품은 블록이 글 자리 하나다 (edits.ts INLINE 과 같다) */
const INLINE = new Set(["SPAN", "B", "STRONG", "I", "EM", "U", "A", "BR", "SUP", "SUB", "CODE", "SMALL", "MARK", "S", "DEL", "INS", "LABEL", "ABBR", "Q"]);
/** 인스턴스 뿌리가 지키는 서식 — 쪽마다 놓인 자리 · 크기 · 흐름 배치 안의 차례. 나머지(바탕 · 테두리 · 글꼴 …)는 원본을 따른다 */
const GEOM = /^(position|left|top|right|bottom|inset(-.+)?|width|height|(min|max)-(width|height)|margin(-.+)?|transform|translate|rotate|scale|z-index|grid-.+|order|flex|flex-(grow|shrink|basis)|(align|justify|place)-self)$/;
/** 인스턴스 뿌리가 지키는 속성 — 선택 창 이름 · 숨기기 · 애니메이션 · 링크 · id */
const KEEP_ATTR = /^(id|data-name|data-hide|data-anim(-.+)?|data-link(-.+)?|aria-label)$/;

/** 글 자리인가 — 글이 있고 자식이 모두 글 줄 꾸밈 요소인 요소 (<p>가 <b>굵게</b></p> · <h3>제목</h3>) */
const textHolder = (el: Element) => !!el.textContent?.trim() && [...el.children].every((c) => INLINE.has(c.tagName));

/** 원본으로 만들 요소에 자리 표시를 단다 — 글 자리 · 그림마다 data-slot="t1" · "img1" …. 이미 단 자리는 그대로, 자리 안은 더 들어가지 않는다 */
export function markSlots(el: Element) {
	const used = new Set([...el.querySelectorAll("[data-slot]")].map((x) => x.getAttribute("data-slot")));
	const n: Record<string, number> = {};
	const next = (p: string) => { let k: string; do k = p + (n[p] = (n[p] ?? 0) + 1); while (used.has(k)); used.add(k); return k; };
	for (const x of [el, ...el.querySelectorAll("*")]) {
		// 이미 단 자리 · 자리 안 · 그림처럼 통째로 그리는 것(SVG · 수식 · 차트) 안은 건너뛴다
		const s = x.parentElement?.closest("[data-slot]");
		if (x.hasAttribute("data-slot") || (s && el.contains(s)) || x.closest("svg, math, [data-chart], [data-eq]")) continue;
		if (x.tagName === "IMG") x.setAttribute("data-slot", next("img"));
		else if (textHolder(x)) x.setAttribute("data-slot", next("t"));
	}
}

const slotsOf = (el: Element) => {
	const m = new Map<string, Element>();
	for (const s of [el, ...el.querySelectorAll("[data-slot]")]) { const k = s.getAttribute("data-slot"); if (k && !m.has(k)) m.set(k, s); }
	return m;
};

/** 원본 HTML 로 인스턴스를 다시 짓는다 — keepSlots 이면 인스턴스의 자리 글 · 그림을 지킨다(맞추기), 아니면 원본 그대로(원본대로 되돌리기).
 *  어느 쪽이든 뿌리의 자리 · 크기 · 이름 · 애니메이션 · 링크는 인스턴스 것이다. 원본이 비었거나 깨졌으면 null */
export function rebuild(main: string, inst: Element, keepSlots = true): Element | null {
	const doc = inst.ownerDocument;
	const t = doc.createElement("template");
	t.innerHTML = main.trim();
	const m = t.content.firstElementChild;
	if (!m) return null;
	const fresh = doc.importNode(m, true) as HTMLElement;
	const id = inst.getAttribute("data-comp") || m.getAttribute("data-comp") || "";
	if (keepSlots) {
		const have = slotsOf(inst);
		for (const [k, s] of slotsOf(fresh)) {
			const o = have.get(k);
			if (!o) continue;
			if (s.tagName === "IMG") { for (const a of ["src", "alt", "data-gen", "data-gen-size"]) { const v = o.getAttribute(a); if (v == null) s.removeAttribute(a); else s.setAttribute(a, v); } }
			else s.innerHTML = o.innerHTML;
		}
	}
	const st = fresh.style, is = (inst as HTMLElement).style;
	// 서식 이름 목록 — 차례대로 item(i) (CSSStyleDeclaration 을 펼쳐 읽지 못하는 DOM 도 있다)
	const names = (s: CSSStyleDeclaration) => Array.from({ length: s.length }, (_, i) => s.item(i));
	for (const k of names(st)) if (GEOM.test(k)) st.removeProperty(k);
	for (const k of names(is)) if (GEOM.test(k)) st.setProperty(k, is.getPropertyValue(k), is.getPropertyPriority(k));
	if (!fresh.getAttribute("style")?.trim()) fresh.removeAttribute("style");
	for (const a of [...fresh.attributes]) if (KEEP_ATTR.test(a.name)) fresh.removeAttribute(a.name);
	for (const a of [...inst.attributes]) if (KEEP_ATTR.test(a.name)) fresh.setAttribute(a.name, a.value);
	fresh.setAttribute("data-comp", id);
	return fresh;
}

const parse = (src: string) => new DOMParser().parseFromString(src, "text/html");
const rootOf = (doc: Document) => doc.querySelector(".slide") || doc.body;
const serialize = (src: string, doc: Document) => (/^\s*<!doctype[^>]*>/i.exec(src)?.[0] ?? "<!doctype html>") + "\n" + doc.documentElement.outerHTML + "\n";
/** 다시 지은 것이 지금 인스턴스와 같은가 — 인스턴스도 같은 손질(뿌리 서식 · 속성 차례)을 거쳐 견준다.
 *  그냥 outerHTML 로 견주면 서식 차례만 다른 인스턴스를 처음 맞출 때마다 바뀐 것으로 보고 쪽 파일을 다시 쓴다 */
const same = (fresh: Element, inst: Element) => fresh.outerHTML === (rebuild(inst.outerHTML, inst)?.outerHTML ?? inst.outerHTML);
/** 인스턴스가 원본과 짜임 · 꾸밈이 달라졌나 — 바꿔 쓸 자리 · 자리 · 크기 밖을 고쳤으면 참. 미니 도구 모음이 「원본과 다름 · 모두에 반영 · 되돌리기」를 보인다 (2026.12.03) */
export function drifted(main: string, instHtml: string): boolean {
	const t = parse(`<!doctype html><body><section class="slide">${instHtml}</section></body>`);
	const inst = rootOf(t).firstElementChild;
	const fresh = inst && rebuild(main, inst);
	return !!inst && !!fresh && !same(fresh, inst);
}
/** 인스턴스 뿌리들 — 다른 인스턴스 안의 것은 빼고 (바깥 인스턴스를 다시 지으면 그 안도 원본대로 선다) */
const instancesIn = (root: Element) => [...root.querySelectorAll("[data-comp]")].filter((x) => !x.parentElement?.closest("[data-comp]"));

/** 쪽 하나의 인스턴스를 원본에 맞춘다. mains 는 id → 원본 HTML (맞출 것만). 바뀐 인스턴스가 없으면 null */
export function syncSlide(src: string, mains: Map<string, string>): { html: string; n: number } | null {
	const doc = parse(src);
	let n = 0;
	for (const inst of instancesIn(rootOf(doc))) {
		const main = mains.get(inst.getAttribute("data-comp") || "");
		if (main == null) continue;
		const fresh = rebuild(main, inst);
		if (!fresh || same(fresh, inst)) continue;
		inst.replaceWith(fresh);
		n++;
	}
	return n ? { html: serialize(src, doc), n } : null;
}

/** 길(자식 번호)이 가리킨 요소를 품은 인스턴스 뿌리 */
export function instanceAt(root: Element, path: number[]): Element | null {
	let el: Element | null = root;
	for (const i of path) el = el?.children[i] ?? null;
	return el?.closest("[data-comp]") ?? null;
}

/** 원본대로 되돌리기 — 자리 글까지 원본 것으로. 자리 · 크기는 그대로 */
export function resetIn(src: string, path: number[], main: string): string | null {
	const doc = parse(src);
	const inst = instanceAt(rootOf(doc), path);
	const fresh = inst && rebuild(main, inst, false);
	if (!inst || !fresh || same(fresh, inst)) return null;
	inst.replaceWith(fresh);
	return serialize(src, doc);
}

/** 인스턴스 분리 — 컴포넌트 표시(data-comp · data-slot)를 걷어 보통 요소로. 그 뒤로는 원본이 바뀌어도 따라가지 않는다 */
export function detachIn(src: string, path: number[]): string | null {
	const doc = parse(src);
	const inst = instanceAt(rootOf(doc), path);
	if (!inst) return null;
	inst.removeAttribute("data-comp");
	for (const s of [inst, ...inst.querySelectorAll("[data-slot]")]) s.removeAttribute("data-slot");
	return serialize(src, doc);
}

/** 그 컴포넌트의 인스턴스를 쪽에서 모두 분리한다 — 컴포넌트를 목록에서 지울 때. 없으면 null */
export function detachAll(src: string, id: string): string | null {
	const doc = parse(src);
	const all = [...rootOf(doc).querySelectorAll("[data-comp]")].filter((x) => x.getAttribute("data-comp") === id);
	for (const inst of all) {
		inst.removeAttribute("data-comp");
		for (const s of [inst, ...inst.querySelectorAll("[data-slot]")]) s.removeAttribute("data-slot");
	}
	return all.length ? serialize(src, doc) : null;
}

/** 원본으로 만들기 — 그 요소에 자리 표시와 data-comp 를 달아 쪽 글과 원본 HTML 을 함께 돌려준다. 이미 인스턴스면 null */
export function makeIn(src: string, path: number[], id: string): { html: string; main: string } | null {
	const doc = parse(src);
	let el: Element | null = rootOf(doc);
	for (const i of path) el = el?.children[i] ?? null;
	if (!el || el === rootOf(doc) || el.closest("[data-comp]")) return null;
	markSlots(el);
	el.setAttribute("data-comp", id);
	return { html: serialize(src, doc), main: el.outerHTML };
}

/** 인스턴스를 원본으로 — 「컴포넌트에 반영」. 그 인스턴스의 지금 HTML 이 새 원본이다 */
export function mainFrom(src: string, path: number[]): { id: string; main: string } | null {
	const inst = instanceAt(rootOf(parse(src)), path);
	const id = inst?.getAttribute("data-comp");
	return inst && id ? { id, main: inst.outerHTML } : null;
}

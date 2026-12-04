// 직접 편집을 원본 HTML 에 되쓴다. 런타임이 보낸 「자식 번호 길」로 원본 DOM 에서 같은 요소를 찾는다.
// 화면의 DOM 과 원본을 DOMParser 로 읽은 DOM 은 같은 HTML 에서 나와 길이 맞는다 (런타임 스크립트는 .slide 밖 맨 끝에 붙는다).
//   edit    글자를 고쳤다 (innerHTML)          patch   서식 · 자리 · 크기 (style 속성, 빈 값은 지운다)
//   remove  지웠다                            append  쪽 맨 위(마지막 자식)에 새 요소 — 서식 띠의 삽입 · 붙여 넣기
//   after   그 요소 바로 뒤에 새 요소 — 복제     order   같은 부모 안에서 자리(z 순서)를 바꾼다
//   attr    리본이 쓰는 속성만 쓰고 지운다 (null) — 애니메이션(data-anim*) · 미디어(data-media*) · 차트 값(data-chart) · 자동 맞춤(data-fit)
//   batch   여러 요소를 한 번에 (여러 개 고르고 옮기기 · 맞춤 · 묶기). 파일 한 번 쓰기 · 되돌리기 한 칸.
//           ops 는 런타임이 한 것과 같은 차례로 적용한다. 길은 앞의 op 가 적용된 뒤의 문서에서 잰 것이라 차례가 맞으면 지우기 · 넣기가 섞여도 같은 요소를 찾는다
import { api } from "./api";
import { isLinkHref } from "./links";

export type Op =
	| { t: "edit"; html: string }
	| { t: "patch"; style: Record<string, string> }
	| { t: "remove" }
	| { t: "append"; html: string }
	| { t: "after"; html: string }
	| { t: "order"; to: number }
	| { t: "attr"; attrs: Record<string, string | null> }
	| { t: "batch"; ops: { path: number[] | null; op: Op }[] };

/** 글 줄 안에 드는 꾸밈 요소 — 핀이 낱말 하나에 꽂혀도 그 낱말을 감싼 것이 아니라 그 문단 · 제목을 가리키게 */
const INLINE = new Set(["SPAN", "B", "STRONG", "I", "EM", "U", "A", "BR", "SUP", "SUB", "CODE", "SMALL", "MARK", "S", "DEL", "INS", "LABEL", "ABBR", "Q"]);

/**
 * 핀이 가리킨 요소를 원본 HTML 에서 찾아 Claude 가 바로 찾아갈 꼴로 — CSS 경로(nth-child)와 그 요소의 HTML 조각 (2026.11.27).
 * 전에는 「<div> "글"」만 넘겨, 같은 글이 여럿이거나 글 없는 요소(그림 · 도형 · 상자)면 Claude 가 쪽 전체를 보고 짐작했다.
 * label 은 핀을 꽂을 때 그 요소의 글 — 그 뒤 쪽이 바뀌어 같은 길이 다른 요소를 가리키면(글이 안 맞으면) 돌려주지 않는다
 */
export function locate(src: string, path: number[] | null, label = ""): { css: string; html: string } | null {
	if (!path?.length) return null;
	const doc = new DOMParser().parseFromString(src, "text/html");
	const root = doc.querySelector(".slide") || doc.body;
	const chain: Element[] = [];
	let el: Element | null = root;
	for (const i of path) {
		el = el?.children[i] ?? null;
		if (!el) return null;
		chain.push(el);
	}
	// 핀의 글은 화면에 보인 글(innerText · 대문자 꾸밈) 또는 그림의 alt, 60자에서 잘린다 — 앞부분만 대소문자 없이 견준다
	const want = label.replace(/\s+/g, " ").replace(/…$/, "").trim().slice(0, 24).toLowerCase();
	const have = `${el!.textContent ?? ""} ${el!.getAttribute("alt") ?? ""}`.replace(/\s+/g, " ").toLowerCase();
	if (want && !have.includes(want)) return null;
	// 낱말을 감싼 꾸밈 요소면 그것을 담은 덩어리까지 올라간다
	while (chain.length > 1 && INLINE.has(chain[chain.length - 1].tagName)) chain.pop();
	const head = root.tagName.toLowerCase() + (root.classList[0] ? `.${root.classList[0]}` : "");
	const css = [head, ...chain.map((e) => `${e.tagName.toLowerCase()}:nth-child(${[...e.parentElement!.children].indexOf(e) + 1})`)].join(" > ");
	const html = chain[chain.length - 1].outerHTML.replace(/\s+/g, " ");
	return { css, html: html.length > 700 ? html.slice(0, 700) + " …" : html };
}

/** 리본 「애니메이션」이 쓰는 속성 (deck.ts Anim) */
export const isAnimAttr = (k: string) => /^data-anim(-(order|start|dur|delay|dir|by|path|trigger|more))?$/.test(k);
/** attr 연산이 쓸 수 있는 속성 — 애니메이션 · 미디어 재생 설정 · 차트 값 · 자동 맞춤 · 선택 창 · 도형 링크와 동작 · 대체 텍스트(2026.12.01) */
// 2026.12.01 : 선택 창의 숨기기(data-hide) · 이름(data-name), 표 스타일 이름 · 켠 옵션(data-tbl-style · data-tbl-opts — 표 디자인 탭 · tableStyle.ts)을 더했다
// 2026.12.02 : 「확대/축소」 서식 탭 — 돌아가기 · 기간(data-zoom-return · data-zoom-dur) · 그림(src: 덱 assets/ 안의 그림만 · isAssetSrc)
export const isRibbonAttr = (k: string) => isAnimAttr(k) || /^data-media(-(loop|vol|hide))?$/.test(k) || k === "data-chart" || k === "data-fit" || k === "data-hide" || k === "data-name" ||
	k === "data-link" || k === "data-link-hover" || k === "alt" || k === "aria-label" || k === "data-deco" || k === "data-shape" || k === "data-path" || k === "data-tbl-style" || k === "data-tbl-opts" ||
	k === "data-zoom-return" || k === "data-zoom-dur" || k === "src" ||
	// 2026.12.02 : 그림 서식의 배경 제거 · 꾸밈 효과 — 만든 그림으로 바꾼 src 와 원본 · 값 (rt.js picFile). 원본 주소도 src 와 같은 규칙(isAssetSrc)
	k === "data-pic-orig" || k === "data-pic-bg" || k === "data-pic-fx" ||
	// 2026.12.03 : 투표 결과 숨기기 (polls.ts) — 우클릭 「결과 숨기기」 · 쇼의 「결과 공개」
	k === "data-poll-hide" ||
	// 2026.12.04 : 모양 도형의 조절값 (rt.js 조절점 · 서식 창). 수만 받는다 (okRibbonValue). 길쭉한 도형은 끝값이 100000 × 긴 변 / 짧은 변이라 열 자리까지
	k === "data-adj";
/** 그 속성에 쓸 수 있는 값인가 — 링크는 웹 · 메일 · 이 문서의 슬라이드 주소만 (javascript: 같은 주소를 심지 못하게) */
/** 덱 assets/ 안의 그림 주소 (쪽 HTML 에서 본 ../assets/…) — 밖 주소 · 위로 올라가는 길 · 따옴표를 막는다 */
export const isAssetSrc = (v: string) => /^\.\.\/assets\/(?:[A-Za-z0-9_~%-][A-Za-z0-9._~%-]*\/)*[A-Za-z0-9_~%-][A-Za-z0-9._~%-]*$/.test(v) && !v.includes("/../");
export const okRibbonValue = (k: string, v: string | null) => v == null || (k === "data-adj" ? /^-?\d{1,10}( -?\d{1,10}){0,7}$/.test(v) : k === "src" || k === "data-pic-orig" ? isAssetSrc(v) : (k !== "data-link" && k !== "data-link-hover") || isLinkHref(v));

export async function applyOp(dir: string, file: string, p: number[] | null, op: Op) {
	const out = applyOpText(await api.readText(dir, file), p, op);
	if (out == null) return false;
	await api.writeText(dir, file, out);
	return true;
}

/** op 를 쪽 HTML 글에 적용한 새 글 — 길을 못 찾으면 null. 읽은 글을 이미 쥔 곳(직접 편집)은 파일을 다시 읽지 않고 이것을 쓴다 (2026.11.30) */
export function applyOpText(src: string, p: number[] | null, op: Op): string | null {
	const doc = new DOMParser().parseFromString(src, "text/html");
	const root = doc.querySelector(".slide") || doc.body;
	const ok = op.t === "batch" ? op.ops.length > 0 && op.ops.every((x) => x.op.t !== "batch" && applyOne(root, x.path, x.op)) : applyOne(root, p, op);
	// 묶음의 한 op 라도 길을 못 찾으면 쓰지 않는다: 반만 적용된 쪽은 화면과 원본이 어긋난다
	if (!ok) return null;
	const doctype = /^\s*<!doctype[^>]*>/i.exec(src)?.[0] ?? "<!doctype html>";
	return doctype + "\n" + doc.documentElement.outerHTML + "\n";
}

function applyOne(root: Element, p: number[] | null, op: Op) {
	if (!p) return false;
	let el: Element | null = root;
	for (const i of p) el = el?.children[i] ?? null;
	if (!el) return false;
	// 쪽 뿌리에 할 수 있는 것은 덧붙이기와 서식뿐이다 — 뿌리를 지우거나 고치면 쪽이 통째로 사라진다.
	// 2026.11.30 : 서식(patch)을 열었다 — 리본 「디자인 › 배경 서식」이 쪽 바탕 색을 뿌리에 쓴다
	if (op.t === "append") el.insertAdjacentHTML("beforeend", op.html);
	else if (op.t === "patch") for (const [k, v] of Object.entries(op.style)) (el as HTMLElement).style.setProperty(k, v);
	else if (el === root) return false;
	else if (op.t === "edit") el.innerHTML = op.html;
	else if (op.t === "after") el.insertAdjacentHTML("afterend", op.html);
	else if (op.t === "order") {
		const parent = el.parentElement!;
		el.remove();
		parent.insertBefore(el, parent.children[op.to] ?? null);
	} else if (op.t === "remove") el.remove();
	else if (op.t === "attr") {
		// 애니메이션 속성만 — 슬라이드 창이 보낸 말로 이벤트 속성(onclick …)이나 주소를 심지 못하게
		if (!Object.entries(op.attrs).every(([k, v]) => isRibbonAttr(k) && okRibbonValue(k, v))) return false;
		// 그림 주소는 확대/축소 그림 · 그림 서식이 만든 그림(원본 data-pic-orig 를 함께 적는 rt.js picFile)에만 — 다른 요소(스크립트 · 틀)의 주소를 바꾸지 못하게
		if ("src" in op.attrs && !(el.tagName === "IMG" && (el.hasAttribute("data-zoom") || "data-pic-orig" in op.attrs))) return false;
		for (const [k, v] of Object.entries(op.attrs)) if (v == null) el.removeAttribute(k); else el.setAttribute(k, String(v));
	} else return false;
	return true;
}

/** 슬라이드 창이 보낸 손 편집 한 가지 (rt.js 의 edit · patch · remove · append · after · order · attr) — 무대(Workspace)와 마스터 보기(SlideMaster)가 같이 받는다 */
export type FrameEdit = { t: string; path?: number[] | null; html?: string; style?: Record<string, string>; to?: number; attrs?: Record<string, string | null> };
/** 편집 메시지 → 원본에 쓸 op. 편집이 아니면 null */
export function opOf(m: FrameEdit): { path: number[] | null; op: Op } | null {
	const path = m.path ?? null;
	if (m.t === "edit") return { path, op: { t: "edit", html: String(m.html ?? "") } };
	if (m.t === "patch") return { path, op: { t: "patch", style: m.style ?? {} } };
	if (m.t === "remove") return { path, op: { t: "remove" } };
	if (m.t === "append") return { path: [], op: { t: "append", html: String(m.html ?? "") } };
	if (m.t === "after") return { path, op: { t: "after", html: String(m.html ?? "") } };
	if (m.t === "order") return { path, op: { t: "order", to: Number(m.to) } };
	if (m.t === "attr") return { path, op: { t: "attr", attrs: m.attrs ?? {} } };
	return null;
}

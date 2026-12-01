// 개요 보기 — 쪽 HTML 을 「제목 · 본문 문단」 줄로 읽고, 고친 줄을 다시 쪽 HTML 에 쓴다 (PowerPoint 「보기 › 개요 보기」 · 2026.12.01).
//
// 목차
//   outlineOf     쪽 HTML → 줄 목록. 제목(개체 틀 title, 없으면 첫 h1 · h2) · 본문 문단(개체 틀 body · left · right · subtitle 의 p · li …) · 그 밖의 글(읽기만)
//   setLine       한 줄의 글을 바꾼다
//   addLineAfter  본문 줄 뒤에 빈 문단을 넣는다 (Enter)
//   removeLine    본문 줄을 뺀다 (빈 줄에서 Backspace · 줄을 새 쪽 제목으로 올리기)
//   appendBody    쪽의 첫 본문 개체 틀 끝에 문단들을 붙인다 (제목을 앞 쪽 본문으로 내리기)
//   titleOnlyBody 쪽이 제목 · 본문 개체 틀만 가진 틀 쪽인가 — 내리기(쪽을 앞 쪽에 합치기)는 이때만 한다. 그림 · 도형이 있으면 합치면 잃는다
//
// 고칠 수 있는 줄은 글만 든 요소다 (자식이 <br> 뿐). 굵게 · 색 같은 서식이 든 문단은 글로 바꾸면 서식이 사라지므로 읽기만 하고 쪽에서 고친다.
// Claude 가 자유롭게 짠 쪽(개체 틀이 없다)은 제목만 고치고 나머지 글은 읽기만 한다 — 어느 요소가 본문인지 알 수 없어서다.
// 줄 번호(idx)는 같은 HTML 을 같은 규칙으로 읽은 차례다. 쓰기 전에 파일을 다시 읽어 그 줄의 글이 화면의 것과 같은지 본다(was) — 그 사이 Claude 가 고쳤으면 쓰지 않는다

export type LineKind = "title" | "body" | "text";
export interface OLine { kind: LineKind; text: string; editable: boolean; level: number; idx: number }

const BODY_PH = ["subtitle", "leftHead", "body", "left", "rightHead", "right", "caption"];
const BLOCK = "p, li, h1, h2, h3, h4, h5, h6, div, blockquote";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 글만 든 요소인가 — 자식 요소가 <br> 뿐 */
const plain = (el: Element) => [...el.children].every((c) => c.tagName === "BR");
/** 요소의 글 — <br> 은 줄 바꿈. 앞뒤 빈칸은 걷는다 */
const textOf = (el: Element) => {
	// HTML 의 줄 바꿈 · 들여쓰기는 빈칸 하나다 (브라우저와 같다) — 줄 바꿈은 <br> 만
	let s = "";
	for (const n of el.childNodes) s += n.nodeType === 3 ? (n.nodeValue ?? "").replace(/\s+/g, " ") : (n as Element).tagName === "BR" ? "\n" : (n.textContent ?? "").replace(/\s+/g, " ");
	return s.split("\n").map((l) => l.trim()).join("\n").trim();
};
/** 개체 틀 안의 문단 — 글이 든 맨 안쪽 덩이 요소들. 덩이 자식이 없으면 개체 틀 자체가 한 문단 */
function parasOf(ph: Element): Element[] {
	// 빈 문단도 줄이다 — Enter 로 만든 빈 줄에 바로 이어 쓴다
	const leaves = [...ph.querySelectorAll(BLOCK)].filter((e) => !e.querySelector(BLOCK));
	return leaves.length ? leaves : [ph];
}
const depth = (el: Element, ph: Element) => { let d = 0; for (let e = el.parentElement; e && e !== ph; e = e.parentElement) if (e.tagName === "UL" || e.tagName === "OL") d++; return Math.max(0, d - 1); };

interface Item { el: Element; kind: LineKind; level: number }
function items(doc: Document): { list: Item[]; root: Element | null } {
	const root = doc.querySelector(".slide");
	if (!root) return { list: [], root: null };
	const list: Item[] = [];
	const title = root.querySelector('[data-ph="title"]') ?? [...root.querySelectorAll("h1, h2")].find((h) => (h.textContent ?? "").trim()) ?? null;
	if (title) list.push({ el: title, kind: "title", level: 0 });
	const phs = [...root.querySelectorAll("[data-ph]")].filter((e) => BODY_PH.includes(e.getAttribute("data-ph")!));
	if (phs.length) {
		for (const ph of phs) for (const el of parasOf(ph)) list.push({ el, kind: "body", level: depth(el, ph) });
	} else {
		// 자유 배치 쪽 — 제목 밖의 글 덩이를 읽기만으로
		for (const el of [...root.querySelectorAll(BLOCK)].filter((e) => !e.querySelector(BLOCK) && (e.textContent ?? "").trim() && !(title && (title === e || title.contains(e) || e.contains(title)))))
			list.push({ el, kind: "text", level: 0 });
	}
	return { list, root };
}
const parse = (src: string) => new DOMParser().parseFromString(src, "text/html");
const out = (src: string, doc: Document) => (/^\s*<!doctype[^>]*>/i.exec(src)?.[0] ?? "<!doctype html>") + "\n" + doc.documentElement.outerHTML + "\n";

/** 쪽 HTML → 개요 줄 */
export function outlineOf(src: string): OLine[] {
	const { list } = items(parse(src));
	return list.map((it, idx) => ({ kind: it.kind, text: textOf(it.el), editable: it.kind !== "text" && plain(it.el), level: it.level, idx }));
}

/** 줄 idx 의 글을 text 로 — 파일의 그 줄이 was 와 다르거나 고칠 수 없는 줄이면 null */
export function setLine(src: string, idx: number, was: string, text: string): string | null {
	const doc = parse(src);
	const it = items(doc).list[idx];
	if (!it || it.kind === "text" || !plain(it.el) || textOf(it.el) !== was) return null;
	it.el.innerHTML = esc(text).replace(/\n/g, "<br>");
	return out(src, doc);
}

/** 본문 줄 idx 뒤에 빈 문단 — 문단이 p · li 면 같은 꼴, 개체 틀 자체가 한 문단이면 문단 둘로 나눈다. 새 줄의 idx 를 함께 */
export function addLineAfter(src: string, idx: number, text = ""): { html: string; idx: number } | null {
	const doc = parse(src);
	const it = items(doc).list[idx];
	if (!it || it.kind !== "body") return null;
	const el = it.el;
	if (el.hasAttribute("data-ph")) {
		// 개체 틀에 글만 있었다 — 문단 둘로. 여백 0 은 테마의 문단 여백이 글 사이를 벌리지 않게 (전에는 한 덩이 글이었다)
		const keep = el.innerHTML.trim();
		el.innerHTML = `<p style="margin:0">${keep}</p><p style="margin:0">${esc(text)}</p>`;
	} else {
		const n = doc.createElement(el.tagName.toLowerCase());
		for (const a of ["class", "style"]) { const v = el.getAttribute(a); if (v) n.setAttribute(a, v); }
		n.innerHTML = esc(text);
		el.after(n);
	}
	return { html: out(src, doc), idx: idx + 1 };
}

/** 본문 줄을 뺀다 — 개체 틀 자체가 한 문단이면 비운다(개체 틀은 남는다) */
export function removeLine(src: string, idx: number): string | null {
	const doc = parse(src);
	const it = items(doc).list[idx];
	if (!it || it.kind !== "body") return null;
	if (it.el.hasAttribute("data-ph")) it.el.innerHTML = "";
	else it.el.remove();
	return out(src, doc);
}

/** 첫 본문 개체 틀 끝에 문단들 — 마지막 문단이 li 면 li 로, 아니면 p 로. 본문 개체 틀이 없으면 null */
export function appendBody(src: string, texts: string[]): string | null {
	const doc = parse(src);
	const root = doc.querySelector(".slide");
	const ph = root && [...root.querySelectorAll("[data-ph]")].find((e) => ["body", "left"].includes(e.getAttribute("data-ph")!));
	if (!ph) return null;
	const paras = parasOf(ph);
	const last = paras[paras.length - 1];
	if (last && last !== ph && last.tagName === "LI") {
		for (const t of texts) { const li = doc.createElement("li"); li.innerHTML = esc(t); last.parentElement!.append(li); }
	} else {
		if (last === ph) { const keep = ph.innerHTML.trim(); ph.innerHTML = keep ? `<p style="margin:0">${keep}</p>` : ""; }
		for (const t of texts) { const p = doc.createElement("p"); p.setAttribute("style", "margin:0"); p.innerHTML = esc(t); ph.append(p); }
	}
	return out(src, doc);
}

/** 틀로 만든 쪽이고, 개체 틀 밖에 글 · 그림 · 도형이 없고, 개체 틀 안도 글만 들었다 — 앞 쪽에 합쳐도 잃는 것이 없다 */
export function titleOnlyBody(src: string): boolean {
	const root = parse(src).querySelector(".slide");
	if (!root || !root.hasAttribute("data-layout")) return false;
	for (const c of root.children) {
		if (!c.hasAttribute("data-ph")) return false;
		if (c.querySelector("img, svg, video, audio, table, canvas, [data-chart], [data-eq]")) return false;
	}
	return true;
}

// @vitest-environment happy-dom
// 컴포넌트 · 인스턴스 — 원본을 고치면 인스턴스가 따라오되, 인스턴스마다 쓴 글 · 놓인 자리는 지킨다 (npm test)
import { describe, expect, it } from "vitest";
import { detachIn, drifted, mainFrom, makeIn, markSlots, resetIn, syncSlide } from "./components";

const page = (body: string) => `<!doctype html>\n<html><head><link rel="stylesheet" href="../theme.css"></head><body><section class="slide">${body}</section></body></html>\n`;
const card = (title: string, body: string, style = "position:absolute;left:40px;top:60px;width:300px") =>
	`<div class="card" style="${style};background:#F3F4F6"><h3>${title}</h3><p>${body} <b>굵게</b></p><img src="../assets/a.png"></div>`;
const doc = (html: string) => new DOMParser().parseFromString(html, "text/html");

describe("markSlots", () => {
	it("글 자리와 그림마다 표시를 달고, 자리 안은 더 들어가지 않는다", () => {
		const d = doc(card("제목", "본문"));
		const el = d.querySelector(".card")!;
		markSlots(el);
		expect(el.querySelector("h3")!.getAttribute("data-slot")).toBe("t1");
		expect(el.querySelector("p")!.getAttribute("data-slot")).toBe("t2");
		expect(el.querySelector("b")!.hasAttribute("data-slot")).toBe(false);
		expect(el.querySelector("img")!.getAttribute("data-slot")).toBe("img1");
		expect(el.hasAttribute("data-slot")).toBe(false);
	});
	it("이미 단 자리 이름은 그대로 두고 겹치지 않게 다음 이름을 쓴다", () => {
		const d = doc(`<div><h3 data-slot="t1">가</h3><p>나</p></div>`);
		const el = d.body.firstElementChild!;
		markSlots(el);
		expect(el.querySelector("p")!.getAttribute("data-slot")).toBe("t2");
	});
});

describe("만들기 · 맞추기", () => {
	const src = page(card("첫째", "하나") + card("둘째", "둘", "position:absolute;left:400px;top:60px;width:300px"));

	it("makeIn 은 쪽의 요소에 data-comp 와 자리를 달고 원본 HTML 을 준다", () => {
		const r = makeIn(src, [0], "cabc123")!;
		expect(r.main).toContain('data-comp="cabc123"');
		expect(r.main).toContain('data-slot="t1"');
		expect(doc(r.html).querySelector(".card")!.getAttribute("data-comp")).toBe("cabc123");
		// 이미 인스턴스인 요소는 다시 만들지 않는다
		expect(makeIn(r.html, [0, 0], "cother1")).toBeNull();
	});

	it("원본의 꾸밈을 바꾸면 모든 인스턴스가 따라오고, 글 · 자리 · 그림은 인스턴스 것을 지킨다", () => {
		const a = makeIn(src, [0], "cabc123")!;
		// 둘째 카드를 첫째의 사본으로 — 글과 자리만 다르다
		const d = doc(a.html);
		const second = d.querySelectorAll(".card")[1] as HTMLElement;
		const copy = d.querySelector(".card")!.cloneNode(true) as HTMLElement;
		copy.querySelector("h3")!.textContent = "둘째";
		copy.querySelector("img")!.setAttribute("src", "../assets/b.png");
		copy.style.left = "400px";
		second.replaceWith(copy);
		const twoInst = "<!doctype html>\n" + d.documentElement.outerHTML + "\n";
		// 아직 원본 그대로면 바꿀 것이 없다
		expect(syncSlide(twoInst, new Map([["cabc123", a.main]]))).toBeNull();
		// 원본 바탕을 바꾸고 제목에 클래스를 단다
		const main = a.main.replace("background:#F3F4F6", "background:var(--soft)").replace('<h3 data-slot="t1">', '<h3 data-slot="t1" class="t-title">');
		const r = syncSlide(twoInst, new Map([["cabc123", main]]))!;
		expect(r.n).toBe(2);
		const cards = [...doc(r.html).querySelectorAll(".card")] as HTMLElement[];
		expect(cards.map((c) => c.style.background)).toEqual(["var(--soft)", "var(--soft)"]);
		expect(cards.map((c) => c.querySelector("h3")!.className)).toEqual(["t-title", "t-title"]);
		expect(cards.map((c) => c.querySelector("h3")!.textContent)).toEqual(["첫째", "둘째"]);
		expect(cards.map((c) => c.style.left)).toEqual(["40px", "400px"]);
		expect(cards[1].querySelector("img")!.getAttribute("src")).toBe("../assets/b.png");
		// 두 번 맞춰도 같다
		expect(syncSlide(r.html, new Map([["cabc123", main]]))).toBeNull();
	});

	it("원본에서 자리를 지우면 인스턴스에서도 사라지고, 새 자리는 원본 글로 선다", () => {
		const a = makeIn(src, [0], "cabc123")!;
		const main = a.main.replace(/<p data-slot="t2">.*?<\/p>/, '<span data-slot="t9">새 표시</span>');
		const r = syncSlide(a.html, new Map([["cabc123", main]]))!;
		const c = doc(r.html).querySelector(".card")!;
		expect(c.querySelector("p")).toBeNull();
		expect(c.querySelector('[data-slot="t9"]')!.textContent).toBe("새 표시");
	});

	it("인스턴스 뿌리의 이름 · 애니메이션은 인스턴스 것이다", () => {
		const a = makeIn(src, [0], "cabc123")!;
		const withAnim = a.html.replace('data-comp="cabc123"', 'data-comp="cabc123" data-name="첫 카드" data-anim="fade"');
		const main = a.main.replace("#F3F4F6", "#FFFFFF");
		const c = doc(syncSlide(withAnim, new Map([["cabc123", main]]))!.html).querySelector(".card")!;
		expect(c.getAttribute("data-name")).toBe("첫 카드");
		expect(c.getAttribute("data-anim")).toBe("fade");
	});
});

describe("되돌리기 · 분리 · 반영", () => {
	const a = makeIn(page(card("원래 제목", "원래 본문")), [0], "cabc123")!;
	const edited = a.html.replace("원래 제목", "바꾼 제목").replace("left:40px", "left:90px");

	it("resetIn 은 글을 원본대로 되돌리되 자리는 지킨다", () => {
		const c = doc(resetIn(edited, [0, 0], a.main)!).querySelector(".card") as HTMLElement;
		expect(c.querySelector("h3")!.textContent).toBe("원래 제목");
		expect(c.style.left).toBe("90px");
	});

	it("detachIn 은 컴포넌트 표시를 걷고, 그 뒤로는 맞추기가 건드리지 않는다", () => {
		const out = detachIn(edited, [0])!;
		expect(out).not.toContain("data-comp");
		expect(out).not.toContain("data-slot");
		expect(syncSlide(out, new Map([["cabc123", a.main.replace("#F3F4F6", "#000000")]]))).toBeNull();
	});

	it("mainFrom 은 안쪽 요소의 길로도 그 인스턴스를 새 원본으로 준다", () => {
		const r = mainFrom(edited, [0, 1])!;
		expect(r.id).toBe("cabc123");
		expect(r.main).toContain("바꾼 제목");
	});

	it("drifted 는 자리 글 · 자리를 고친 것은 그대로로, 꾸밈 · 짜임을 고친 것은 원본과 다름으로 본다", () => {
		const inst = (html: string) => new DOMParser().parseFromString(html, "text/html").querySelector(".card")!.outerHTML;
		expect(drifted(a.main, inst(edited))).toBe(false);
		expect(drifted(a.main, inst(edited.replace("#F3F4F6", "#000000")))).toBe(true);
		expect(drifted(a.main, inst(edited.replace("<img", "<span>새 줄</span><img")))).toBe(true);
	});
});

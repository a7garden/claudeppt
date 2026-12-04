// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { type Deck, mixedSizes, slideSize } from "./deck";
import { sectionSizeHtml } from "./design";
import { imagePdf } from "./pdf";
import { deckOutline } from "./prompt";

const deck = (slides: Deck["slides"]): Deck => ({ format: "decko/1", title: "보고", size: { w: 1280, h: 720 }, slides, theme: "theme.css", created: "" });

describe("쪽마다 다른 크기 (2026.12.04)", () => {
	it("쪽 크기가 없으면 덱 크기", () => {
		const d = deck([{ id: "a", file: "slides/a.html" }, { id: "b", file: "slides/b.html", size: { w: 1080, h: 1080 } }]);
		expect(slideSize(d, d.slides[0])).toEqual({ w: 1280, h: 720 });
		expect(slideSize(d, d.slides[1])).toEqual({ w: 1080, h: 1080 });
		expect(slideSize(d, undefined)).toEqual({ w: 1280, h: 720 });
		expect(mixedSizes(d)).toBe(true);
		expect(mixedSizes(deck([{ id: "a", file: "slides/a.html", size: { w: 1280, h: 720 } }]))).toBe(false);
	});
	it("<section> 의 인라인 크기만 고치고 나머지 속성 · 내용은 그대로 둔다", () => {
		const src = `<!doctype html>\n<section class="slide" data-layout="title" style="background:#fff;width:1280px">\n\t<h1>제목</h1>\n</section>`;
		const sized = sectionSizeHtml(src, { w: 1080, h: 1080 });
		expect(sized).toContain(`<section class="slide" data-layout="title" style="width:1080px;height:1080px;background:#fff">`);
		expect(sized).toContain("\t<h1>제목</h1>");
		// 덱 크기로 되돌리면 크기만 걷는다
		expect(sectionSizeHtml(sized, null)).toContain(`<section class="slide" data-layout="title" style="background:#fff">`);
		// style 이 없는 쪽에는 새로 단다 · 다 걷히면 style 도 뺀다
		expect(sectionSizeHtml(`<section class="slide">x</section>`, { w: 720, h: 1280 })).toBe(`<section class="slide" style="width:720px;height:1280px">x</section>`);
		expect(sectionSizeHtml(`<section class="slide" style="width:720px;height:1280px">x</section>`, null)).toBe(`<section class="slide">x</section>`);
	});
	it("Claude 에게 덱 크기와 다른 쪽의 크기를 함께 말한다", () => {
		const d = deck([{ id: "a", file: "slides/a.html", title: "표지" }, { id: "b", file: "slides/b.html", title: "카드", size: { w: 1080, h: 1080 } }]);
		const out = deckOutline(d);
		expect(out).toContain(`1. slides/a.html "표지"\n`);
		expect(out).toContain(`2. slides/b.html "카드" [1080×1080px]`);
	});
	it("제목이 없는 덱이면 Claude 에게 제목을 지으라고 말한다", () => {
		expect(deckOutline({ ...deck([]), title: "" })).toContain("no title yet");
		expect(deckOutline(deck([]))).toContain(`Deck now: "보고"`);
	});
	it("PDF 는 쪽마다 제 크기", () => {
		const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
		const text = new TextDecoder("latin1").decode(imagePdf([{ jpeg, w: 2, h: 1 }, { jpeg, w: 1, h: 1, pw: 810, ph: 810 }], 960, 540));
		expect(text).toContain("/MediaBox [0 0 960 540]");
		expect(text).toContain("/MediaBox [0 0 810 810]");
	});
});

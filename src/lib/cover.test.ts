import { describe, expect, it } from "vitest";
import { coverFromLayout } from "./deck";

// 2026.12.03 : 템플릿이 고친 제목 슬라이드 틀로 새 덱 표지를 짓는다 (createDeck)
describe("coverFromLayout — 제목 틀로 표지", () => {
	const sec = `<section data-layout="title" class="slide">\n\t<div class="t-display" data-ph="title" data-ph-text="제목" style="left:8%"></div>\n\t<div class="t-subtitle" data-ph="subtitle" data-ph-text="부제목"></div>\n</section>`;
	it("제목 개체 틀에 덱 제목을 넣고 다른 틀은 비워 둔다", () => {
		const out = coverFromLayout(sec, "분기 <보고>");
		expect(out).toContain(`data-ph="title" data-ph-text="제목" style="left:8%">분기 &lt;보고&gt;</div>`);
		expect(out).toContain(`data-ph="subtitle" data-ph-text="부제목"></div>`);
	});
	it("제목 틀이 없으면 그대로", () => {
		const s = `<section class="slide"><div data-ph="body"></div></section>`;
		expect(coverFromLayout(s, "x")).toBe(s);
	});
});

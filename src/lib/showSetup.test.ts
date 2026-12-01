// @vitest-environment happy-dom
// 슬라이드 쇼 설정 · 쇼 재구성 — 쇼 차례와 PPTX 꼴 (showSetup.ts)
import { describe, expect, it } from "vitest";
import type { Deck } from "./deck";
import { transitionXml } from "./exportPptx";
import { custShowLstXml, fmtTime, putCustShows, putShowPr, showOrder, showPrXml } from "./showSetup";

const deck = (p: Partial<Deck> = {}): Deck => ({
	format: "claudeppt/1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css",
	slides: [{ id: "a", file: "a" }, { id: "b", file: "b", skip: true }, { id: "c", file: "c" }, { id: "d", file: "d" }],
	...p,
} as Deck);

describe("쇼 차례", () => {
	it("숨긴 슬라이드는 뺀다 · 범위는 1 부터", () => {
		expect(showOrder(deck())).toEqual([0, 2, 3]);
		expect(showOrder(deck({ show: { range: { from: 3, to: 4 } } }))).toEqual([2, 3]);
		expect(showOrder(deck({ show: { range: { from: 4, to: 1 } } }))).toEqual([0, 2, 3]);
	});
	it("쇼 재구성은 고른 차례 그대로 · 지운 쪽은 빼고 · 모르는 이름이면 모두", () => {
		const d = deck({ customShows: [{ name: "짧게", slides: ["d", "a", "x"] }] });
		expect(showOrder(d, "짧게")).toEqual([3, 0]);
		expect(showOrder(d, "없는 쇼")).toEqual([0, 2, 3]);
		expect(showOrder({ ...d, show: { range: { custom: "짧게" } } })).toEqual([3, 0]);
	});
});

describe("PPTX 쇼 설정 (presProps.xml)", () => {
	it("기본 — 발표자가 진행 · 모두 · 빨간 펜", () => {
		expect(showPrXml(deck({ show: {} }))).toBe(`<p:showPr showNarration="1"><p:present/><p:sldAll/><p:penClr><a:srgbClr val="FF0000"/></p:penClr></p:showPr>`);
	});
	it("키오스크는 반복 · 범위 · 수동 · 애니메이션 없이 · 펜 · 레이저 색", () => {
		expect(showPrXml(deck({ show: { type: "kiosk", manual: true } }))).toContain(`<p:showPr loop="1" showNarration="1"><p:kiosk/>`);
		const x = showPrXml(deck({ show: { type: "window", noAnimation: true, noNarration: true, manual: true, range: { from: 2, to: 3 }, penColor: "#0078d4", laserColor: "#00ff00" } }));
		expect(x).toContain(`<p:showPr showNarration="0" showAnimation="0" useTimings="0"><p:browse/><p:sldRg st="2" end="3"/>`);
		expect(x).toContain(`<a:srgbClr val="0078D4"/></p:penClr>`);
		expect(x).toContain(`<p15:laserClr xmlns:p15="http://schemas.microsoft.com/office/powerpoint/2012/main"><a:srgbClr val="00FF00"/>`);
	});
	it("쇼 재구성 범위는 그 번호(0 부터)로", () => {
		const d = deck({ customShows: [{ name: "가", slides: ["a"] }, { name: "나", slides: ["c"] }], show: { range: { custom: "나" } } });
		expect(showPrXml(d)).toContain(`<p:custShow id="1"/>`);
	});
	it("pptxgenjs 의 빈 presentationPr 를 열어 넣고, 있던 것은 바꾼다 · 설정이 없으면 그대로", () => {
		const empty = `<?xml version="1.0"?><p:presentationPr xmlns:p="p" xmlns:a="a"/>`;
		const once = putShowPr(empty, deck({ show: { loop: true } }));
		expect(once).toMatch(/^<\?xml version="1.0"\?><p:presentationPr xmlns:p="p" xmlns:a="a"><p:showPr loop="1"[^>]*>.*<\/p:showPr><\/p:presentationPr>$/);
		expect(putShowPr(once, deck({ show: {} })).match(/<p:showPr/g)?.length).toBe(1);
		expect(putShowPr(empty, deck())).toBe(empty);
	});
});

describe("PPTX 쇼 재구성 (presentation.xml)", () => {
	const PRES = `<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/><p:sldId id="259" r:id="rId5"/></p:sldIdLst><p:sldSz/><p:notesSz/><p:defaultTextStyle/><p:extLst/></p:presentation>`;
	it("쪽은 sldIdLst 의 r:id 로 · defaultTextStyle 앞에 (스키마 차례)", () => {
		const d = deck({ customShows: [{ name: "요약 & 끝", slides: ["d", "a"] }] });
		const x = putCustShows(PRES, d);
		expect(x).toContain(`<p:notesSz/><p:custShowLst><p:custShow name="요약 &amp; 끝" id="0"><p:sldLst><p:sld r:id="rId5"/><p:sld r:id="rId2"/></p:sldLst></p:custShow></p:custShowLst><p:defaultTextStyle/>`);
		expect(putCustShows(x, d).match(/<p:custShowLst>/g)?.length).toBe(1);
		expect(putCustShows(PRES, deck())).toBe(PRES);
		expect(custShowLstXml(deck(), () => "rId9")).toBe("");
	});
});

describe("전환 「없음」 · 시간 꼴", () => {
	it("효과 없이 시간만 — 효과 요소 없는 transition", () => {
		expect(transitionXml({ kind: "none", dur: 0, after: 12 })).toBe(`<p:transition advTm="12000"/>`);
		expect(transitionXml({ kind: "none", dur: 0 })).toBe("");
	});
	it("0:01:05", () => {
		expect(fmtTime(65.9)).toBe("0:01:05");
		expect(fmtTime(3725)).toBe("1:02:05");
	});
});

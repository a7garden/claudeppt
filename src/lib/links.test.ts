// @vitest-environment happy-dom
// 링크 주소 · 쇼에서 따라갈 쪽 · PPTX 쇼 이동 · 원본 되쓰기의 주소 막기 · 점검의 상자 넘침 · 대체 텍스트 (2026.12.01)
import { describe, expect, it } from "vitest";
import { type Node, auditSlide } from "./audit";
import { applyOpText } from "./edits";
import { JUMP_MARK, isLinkHref, linkIndex, parseLink, pptxLink, putJumps } from "./links";

const slides = [{ id: "a", file: "a.html" }, { id: "b", file: "b.html", skip: true }, { id: "c", file: "c.html" }, { id: "d", file: "d.html" }];

describe("링크 주소", () => {
	it("받는 꼴만 받는다", () => {
		for (const h of ["https://x.kr", "mailto:a@b.kr?subject=x", "#slide:s1abc", "#jump:next"]) expect(isLinkHref(h)).toBe(true);
		for (const h of ["javascript:alert(1)", "file:///c:/x", "#slide:", "#jump:home", "#top", ""]) expect(isLinkHref(h)).toBe(false);
	});
	it("갈래를 가린다", () => {
		expect(parseLink("#slide:c")).toEqual({ kind: "slide", id: "c" });
		expect(parseLink("#jump:prev")).toEqual({ kind: "jump", to: "prev" });
		expect(parseLink("https://x.kr")).toEqual({ kind: "url", url: "https://x.kr" });
	});
});

describe("쇼에서 따라갈 쪽", () => {
	it("이름으로 고른 쪽은 숨겼어도 가고, 다음 · 이전 · 처음 · 끝은 숨긴 쪽을 건너뛴다", () => {
		expect(linkIndex(parseLink("#slide:b")!, 0, slides)).toBe(1);
		expect(linkIndex(parseLink("#jump:next")!, 0, slides)).toBe(2);
		expect(linkIndex(parseLink("#jump:prev")!, 2, slides)).toBe(0);
		expect(linkIndex(parseLink("#jump:last")!, 0, slides)).toBe(3);
		expect(linkIndex(parseLink("#jump:first")!, 3, slides)).toBe(0);
		expect(linkIndex(parseLink("#jump:next")!, 3, slides)).toBe(-1);
		expect(linkIndex(parseLink("#slide:zz")!, 0, slides)).toBe(-1);
	});
});

describe("PPTX", () => {
	it("글 링크 — 쪽은 차례 번호, 이동은 표지 주소", () => {
		expect(pptxLink("#slide:c", slides)).toEqual({ slide: 3 });
		expect(pptxLink("https://x.kr", slides)).toEqual({ url: "https://x.kr" });
		expect(pptxLink("#jump:next", slides)).toEqual({ url: JUMP_MARK + "nextslide" });
		expect(pptxLink("#slide:zz", slides)).toBeUndefined();
	});
	it("표지 주소 관계를 걷고 PowerPoint 쇼 이동으로", () => {
		const rels = `<Relationships><Relationship Id="rId1" Type="x/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="x/hyperlink" Target="${JUMP_MARK}lastslide" TargetMode="External"/></Relationships>`;
		const xml = `<a:r><a:rPr><a:hlinkClick r:id="rId2"/></a:rPr><a:t>끝으로</a:t></a:r>`;
		const out = putJumps(xml, rels);
		expect(out.xml).toContain(`<a:hlinkClick r:id="" action="ppaction://hlinkshowjump?jump=lastslide"/>`);
		expect(out.rels).not.toContain("rId2");
		expect(out.rels).toContain("rId1");
	});
	it("pptxgenjs 가 적은 빈 action 을 겹치지 않는다", () => {
		const rels = `<Relationships><Relationship Id="rId2" Type="x/hyperlink" Target="${JUMP_MARK}nextslide" TargetMode="External"/></Relationships>`;
		const xml = `<a:rPr><a:hlinkClick r:id="rId2" invalidUrl="" action="" tgtFrame="" history="1"/></a:rPr>`;
		const out = putJumps(xml, rels).xml;
		expect(out.match(/action=/g)?.length).toBe(1);
		expect(out).toContain(`<a:hlinkClick r:id="" action="ppaction://hlinkshowjump?jump=nextslide" invalidUrl="" tgtFrame="" history="1"/>`);
		expect(new DOMParser().parseFromString(`<x xmlns:a="a" xmlns:r="r">${out}</x>`, "application/xml").getElementsByTagName("parsererror").length).toBe(0);
	});
});

describe("원본 되쓰기", () => {
	const SRC = `<!doctype html><html><body><section class="slide"><div>가</div></section></body></html>`;
	it("도형 링크 · 대체 텍스트를 쓴다", () => {
		const out = applyOpText(SRC, [0], { t: "attr", attrs: { "data-link": "#slide:c", "aria-label": "매출 막대", "data-deco": null } })!;
		expect(out).toContain(`data-link="#slide:c"`);
		expect(out).toContain(`aria-label="매출 막대"`);
	});
	it("받지 않는 주소는 쓰지 않는다", () => {
		expect(applyOpText(SRC, [0], { t: "attr", attrs: { "data-link": "javascript:alert(1)" } })).toBeNull();
		expect(applyOpText(SRC, [0], { t: "attr", attrs: { "data-link-hover": "file:///c:/x" } })).toBeNull();
	});
});

describe("점검", () => {
	const node = (o: Partial<Node>): Node => ({
		path: [0], tag: "div", cls: "", x: 100, y: 100, w: 200, h: 80, text: "", tbox: null, line: "", font: "Pretendard", size: 20, weight: 400,
		color: "111111", fill: null, border: null, radius: 0, shadow: false, tshadow: false, gradient: false, clip: false, bg: null, ink: null, ...o,
	});
	it("상자를 넘친 글 — 자동 맞춤 켜기를 단다", () => {
		const f = auditSlide([node({ path: [1], text: "긴 글", spill: true }), node({ path: [2], text: "짧은 글" })], 1280, 720, null, null).find((x) => x.rule === "spill")!;
		expect(f.act).toEqual({ kind: "fit", paths: [[1]] });
	});
	it("대체 텍스트 없는 그림 — 대체 텍스트 쓰기를 단다", () => {
		const f = auditSlide([node({ path: [3], tag: "img", noAlt: true })], 1280, 720, null, null).find((x) => x.rule === "alt")!;
		expect(f.act).toEqual({ kind: "alt", paths: [[3]] });
	});
});

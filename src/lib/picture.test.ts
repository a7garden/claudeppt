// @vitest-environment happy-dom
// 그림 서식 → PPTX 조각 (exportPptx picParts). 요소에 붙이는 것(stylePic)은 happy-dom 의 XML 이름공간 찾기가 비어 Chromium 시험 판에서 본다
import { describe, expect, it } from "vitest";
import { type PicFmt, picParts } from "./exportPptx";

const base: PicFmt = { crop: [0, 0, 0, 0], bright: 0, contrast: 0, gray: false, alpha: 1, line: null, radius: 0, round: false, shadow: null };

describe("그림 서식 → PowerPoint", () => {
	it("서식이 없으면 아무것도 넣지 않는다", () => {
		const p = picParts(base, 400, 300);
		expect([p.srcRect, p.fx, p.ln, p.effect].join("")).toBe("");
		expect(p.geom).toEqual({ prst: "rect", adj: null });
	});
	it("자르기는 srcRect (1/1000 %) · 위 오른쪽 아래 왼쪽 차례를 l t r b 로", () => {
		expect(picParts({ ...base, crop: [0.1, 0.25, 0, 0.05] }, 400, 300).srcRect).toBe(`<a:srcRect l="5000" t="10000" r="25000" b="0"/>`);
	});
	it("투명도 · 회색조 · 밝기 · 대비", () => {
		expect(picParts({ ...base, alpha: 0.7, gray: true, bright: 0.2, contrast: -0.4 }, 400, 300).fx)
			.toBe(`<a:alphaModFix amt="70000"/><a:grayscl/><a:lum bright="20000" contrast="-40000"/>`);
	});
	it("강조색으로 다시 칠하기는 PowerPoint 와 같은 duotone 두 색 (어둡게 · 밝게)", () => {
		expect(picParts({ ...base, recolor: { hex: "2F6FDE", dark: true } }, 400, 300).fx)
			.toBe(`<a:duotone><a:srgbClr val="2F6FDE"><a:shade val="45000"/><a:satMod val="135000"/></a:srgbClr><a:prstClr val="white"/></a:duotone>`);
		expect(picParts({ ...base, recolor: { hex: "2F6FDE", dark: false } }, 400, 300).fx)
			.toBe(`<a:duotone><a:prstClr val="black"/><a:srgbClr val="2F6FDE"><a:tint val="45000"/><a:satMod val="400000"/></a:srgbClr></a:duotone>`);
	});
	it("타원 · 둥근 사각형의 모서리는 짧은 변에 대한 비율", () => {
		expect(picParts({ ...base, round: true }, 400, 300).geom.prst).toBe("ellipse");
		expect(picParts({ ...base, radius: 30 }, 400, 300).geom).toEqual({ prst: "roundRect", adj: 10000 });
		expect(picParts({ ...base, radius: 9999 }, 400, 300).geom.adj).toBe(50000);
	});
	it("테두리 · 그림자 (EMU · 1/60000 도)", () => {
		const p = picParts({ ...base, line: { hex: "E5482D", alpha: 1, w: 4, dash: "dashed" }, shadow: { x: 0, y: 4, blur: 14, hex: "000000", alpha: 0.22 } }, 400, 300);
		expect(p.ln).toBe(`<a:ln w="38100"><a:solidFill><a:srgbClr val="E5482D"></a:srgbClr></a:solidFill><a:prstDash val="dash"/></a:ln>`);
		expect(p.effect).toContain(`dist="38100" dir="5400000"`);
		expect(p.effect).toContain(`<a:alpha val="22000"/>`);
	});
});

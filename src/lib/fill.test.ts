// @vitest-environment happy-dom
// 도형 채우기 · 도형 효과 — CSS 그라데이션 각 · 그라데이션 XML · 꽉 채우기 자르기 · 그림 채우기 XML · 네온 · 부드러운 가장자리 · 반사 (exportPptx)
// 도형 XML 에 넣는 일(putFill · addFillMedia)은 XML 이름공간을 찾아야 해서 여기서 재지 못한다 — 브라우저 시험 판에서 PowerPoint 로 본다
import { describe, expect, it } from "vitest";
import { blipXml, coverRect, fxXml, gradXml, linAng } from "./exportPptx";

describe("그라데이션", () => {
	it("CSS 각 → DrawingML 각 (CSS 0 = 위로 · 90 = 오른쪽으로, DrawingML 0 = 오른쪽으로 · 90 = 아래로)", () => {
		expect(linAng(90)).toBe(0);
		expect(linAng(180)).toBe(5400000);
		expect(linAng(0)).toBe(16200000);
		expect(linAng(270)).toBe(10800000);
	});
	it("선형 · 방사형 · 투명도", () => {
		const lin = gradXml({ radial: false, angle: 180, stops: [{ pos: 0, hex: "FFFFFF", alpha: 1 }, { pos: 1, hex: "4472C4", alpha: 0.5 }] });
		expect(lin).toContain(`<a:gs pos="0"><a:srgbClr val="FFFFFF"></a:srgbClr></a:gs>`);
		expect(lin).toContain(`<a:gs pos="100000"><a:srgbClr val="4472C4"><a:alpha val="50000"/></a:srgbClr></a:gs>`);
		expect(lin).toContain(`<a:lin ang="5400000" scaled="0"/>`);
		const rad = gradXml({ radial: true, angle: 180, stops: [{ pos: 0, hex: "000000", alpha: 1 }, { pos: 1, hex: "FFFFFF", alpha: 1 }] });
		expect(rad).toContain(`<a:path path="circle">`);
		expect(rad).not.toContain("<a:lin");
	});
});

describe("그림 채우기", () => {
	it("꽉 채우기는 가운데를 두고 넘치는 쪽만 자른다", () => {
		// 400×200 그림을 100×100 상자에: 가로 절반을 버린다(왼쪽 · 오른쪽 25% 씩)
		expect(coverRect(400, 200, 100, 100)).toEqual({ l: 25000, t: 0, r: 25000, b: 0 });
		// 비율이 같으면 자르지 않는다
		expect(coverRect(160, 90, 1280, 720)).toEqual({ l: 0, t: 0, r: 0, b: 0 });
	});
	it("질감은 바둑판(tile), 그림은 늘이기 + 자르기", () => {
		expect(blipXml("rId9", "tile", 1, null)).toContain(`<a:tile tx="0" ty="0" sx="100000" sy="100000" flip="none" algn="tl"/>`);
		const cover = blipXml("rId9", "cover", 0.6, { l: 25000, t: 0, r: 25000, b: 0 });
		expect(cover).toContain(`<a:blip r:embed="rId9"><a:alphaModFix amt="60000"/></a:blip>`);
		expect(cover).toContain(`<a:srcRect l="25000" t="0" r="25000" b="0"/><a:stretch><a:fillRect/></a:stretch>`);
	});
});

describe("도형 효과", () => {
	it("네온 · 부드러운 가장자리는 px → EMU, 색 · 투명도 그대로", () => {
		const x = fxXml({ glow: { r: 10, hex: "FFC000", alpha: 0.6 }, soft: 5, reflect: null });
		expect(x.glow).toBe(`<a:glow rad="95250"><a:srgbClr val="FFC000"><a:alpha val="60000"/></a:srgbClr></a:glow>`);
		expect(x.soft).toBe(`<a:softEdge rad="47625"/>`);
		expect(x.reflection).toBe("");
	});
	it("반사 세 가지 — 근접 · 4pt 오프셋 절반 · 전체", () => {
		expect(fxXml({ glow: null, soft: 0, reflect: "tight" }).reflection).toContain(`endPos="35000" dist="0"`);
		expect(fxXml({ glow: null, soft: 0, reflect: "half" }).reflection).toContain(`endPos="55000" dist="50800"`);
		expect(fxXml({ glow: null, soft: 0, reflect: "full" }).reflection).toContain(`endPos="90000" dist="0"`);
	});
});

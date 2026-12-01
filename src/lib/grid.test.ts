// @vitest-environment happy-dom
// 눈금자 · 눈금 · 안내선 셈 (grid.ts) — 쪽 가운데가 0 이다 (PowerPoint 와 같다)
import { describe, expect, it } from "vitest";
import { clampGuide, CM, guideXml, putGuides, readGuides, snapAxis, ticks } from "./grid";

describe("눈금에 붙기", () => {
	it("가운데에서 간격마다 — 가까우면 붙고 멀면 그대로", () => {
		expect(snapAxis(681, 640, CM, 8)).toBeCloseTo(640 + CM);
		expect(snapAxis(660, 640, CM, 8)).toBeNull();
		expect(snapAxis(643, 640, CM, 8)).toBe(640);
	});
	it("간격이 없으면 붙지 않는다", () => expect(snapAxis(10, 640, 0, 8)).toBeNull());
});

describe("눈금자 눈금", () => {
	it("가운데가 0, 양쪽으로 같은 숫자", () => {
		const k = ticks(1280, 1);
		const zero = k.find((x) => x.label === "0")!;
		expect(zero.at).toBe(640);
		const ones = k.filter((x) => x.label === "1").map((x) => x.at);
		expect(ones.length).toBe(2);
		expect(ones[0] + ones[1]).toBeCloseTo(1280);
	});
	it("작게 볼수록 눈금을 성기게 — 화면에서 6px 보다 좁지 않다", () => {
		const k = ticks(1280, 0.3);
		expect((k[1].at - k[0].at) * 0.3).toBeGreaterThanOrEqual(6);
	});
});

describe("안내선", () => {
	it("쪽 밖이면 지운다 · 안이면 0.5px 로 다듬는다", () => {
		expect(clampGuide(-1, 720)).toBeNull();
		expect(clampGuide(721, 720)).toBeNull();
		expect(clampGuide(288.37, 720)).toBe(288.5);
	});
	it("PPTX — PowerPoint 꼴: 세로는 orient 없음 · 가로는 horz, 자리는 1/8 pt (쪽 1px = 6)", () => {
		const x = guideXml({ x: [640], y: [360] });
		expect(x).toContain(`<p15:guide id="1" pos="3840" userDrawn="1"><p15:clr><a:srgbClr val="A4A3A4"/></p15:clr></p15:guide>`);
		expect(x).toContain(`<p15:guide id="2" orient="horz" pos="2160" userDrawn="1">`);
		expect(guideXml({ x: [], y: [] })).toBe("");
		const pres = `<p:presentation><p:sldIdLst/><p:extLst><p:ext uri="{X}"/></p:extLst></p:presentation>`;
		const once = putGuides(pres, x);
		expect(once).toBe(`<p:presentation><p:sldIdLst/><p:extLst><p:ext uri="{X}"/>${x}</p:extLst></p:presentation>`);
		expect(putGuides(once, x).match(/sldGuideLst /g)?.length).toBe(1);
	});
	it("가져오기 — 내보낸 안내선을 같은 자리로 읽는다", () => {
		const pres = putGuides(`<p:presentation xmlns:p="urn:p" xmlns:a="urn:a"></p:presentation>`, guideXml({ x: [640, 100], y: [360] }));
		const doc = new DOMParser().parseFromString(pres, "application/xml");
		// 13.333in(12192000 EMU) 너비를 1280px 로 — 쪽 1px = 9525 EMU
		expect(readGuides(doc, 1 / 9525)).toEqual({ x: [640, 100], y: [360] });
	});
});

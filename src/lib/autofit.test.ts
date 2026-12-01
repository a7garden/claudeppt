// @vitest-environment happy-dom
// 자동 맞춤 → PowerPoint bodyPr (exportPptx fitXml). 글상자에 넣는 것(putAutofit)과 실제 줄이기(rt.js)는 Chromium 시험 판에서 본다
import { describe, expect, it } from "vitest";
import { fitXml } from "./exportPptx";

describe("자동 맞춤 → PowerPoint", () => {
	it("넘칠 때 텍스트 크기 조정은 normAutofit · 줄인 비율은 1% 걸음의 fontScale", () => {
		expect(fitXml("shrink", 0.734)).toBe(`<a:normAutofit fontScale="73000"/>`);
		expect(fitXml("shrink", 1)).toBe(`<a:normAutofit/>`);
	});
	it("25% 아래로는 줄이지 않는다 (PowerPoint 와 rt.js 의 하한)", () => {
		expect(fitXml("shrink", 0.1)).toBe(`<a:normAutofit fontScale="25000"/>`);
	});
	it("도형을 텍스트 크기에 맞춤은 spAutoFit · 그 밖은 없음", () => {
		expect(fitXml("grow", 1)).toBe("<a:spAutoFit/>");
		expect(fitXml("none", 1)).toBe("");
	});
});

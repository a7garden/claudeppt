// @vitest-environment happy-dom
// 화면 전환 → PPTX 슬라이드 XML (exportPptx putTransition)
import { describe, expect, it } from "vitest";
import { putTransition, transitionXml } from "./exportPptx";

const SLD = `<p:sld><p:cSld><p:spTree/></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

describe("화면 전환", () => {
	it("clrMapOvr 바로 뒤에 넣는다 (스키마 차례)", () => {
		const x = putTransition(SLD, { kind: "push", dur: 1 });
		expect(x).toBe(`<p:sld><p:cSld><p:spTree/></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr><p:transition spd="slow"><p:push/></p:transition></p:sld>`);
	});
	it("기간은 세 걸음, 다음 시간 후는 advTm(ms)", () => {
		expect(transitionXml({ kind: "fade", dur: 0.5 })).toBe(`<p:transition spd="fast"><p:fade/></p:transition>`);
		expect(transitionXml({ kind: "fade", dur: 0.7, after: 3 })).toBe(`<p:transition spd="med" advTm="3000"><p:fade/></p:transition>`);
	});
	it("있던 전환은 바꾸고, 없으면 그대로", () => {
		const once = putTransition(SLD, { kind: "wipe", dur: 1 });
		expect(putTransition(once, { kind: "zoom", dur: 0.5 }).match(/<p:transition/g)?.length).toBe(1);
		expect(putTransition(SLD, undefined)).toBe(SLD);
	});
	it("clrMapOvr 가 없으면 </p:sld> 앞에", () => {
		expect(putTransition("<p:sld><p:cSld/></p:sld>", { kind: "cover", dur: 1 })).toBe(`<p:sld><p:cSld/><p:transition spd="slow"><p:cover/></p:transition></p:sld>`);
	});
});

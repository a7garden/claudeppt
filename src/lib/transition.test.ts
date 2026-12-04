// @vitest-environment happy-dom
// 화면 전환 → PPTX 슬라이드 XML (exportPptx putTransition)
import { describe, expect, it } from "vitest";
import { trClass } from "../components/TransitionFx";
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
	it("마우스를 클릭할 때를 끄면 advClick=0, 효과 없이 그것만 둔 쪽도 나간다", () => {
		expect(transitionXml({ kind: "fade", dur: 0.7, noClick: true })).toBe(`<p:transition spd="med" advClick="0"><p:fade/></p:transition>`);
		expect(transitionXml({ kind: "none", dur: 0, noClick: true, after: 5 })).toBe(`<p:transition advClick="0" advTm="5000"/>`);
		expect(transitionXml({ kind: "none", dur: 0, noClick: true })).toBe(`<p:transition advClick="0"/>`);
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

describe("전환 종류 · 효과 옵션 (2026.12.01)", () => {
	it("방향은 기본값이면 빼고, 아니면 PPTX dir 로", () => {
		expect(transitionXml({ kind: "push", dur: 1 })).toBe(`<p:transition spd="slow"><p:push/></p:transition>`);
		expect(transitionXml({ kind: "push", dur: 1, dir: "u" })).toBe(`<p:transition spd="slow"><p:push dir="u"/></p:transition>`);
		expect(transitionXml({ kind: "wipe", dur: 1, dir: "r" })).toContain(`<p:wipe dir="r"/>`);
		expect(transitionXml({ kind: "blinds", dur: 1.6, dir: "vert" })).toContain(`<p:blinds dir="vert"/>`);
		// 고를 수 없는 방향은 버린다
		expect(transitionXml({ kind: "fade", dur: 0.7, dir: "u" })).toBe(`<p:transition spd="med"><p:fade/></p:transition>`);
	});
	it("벗기기는 p:pull · 나누기는 orient · dir · 바퀴는 살 하나", () => {
		expect(transitionXml({ kind: "uncover", dur: 1, dir: "d" })).toContain(`<p:pull dir="d"/>`);
		expect(transitionXml({ kind: "split", dur: 1.25 })).toContain(`<p:split/>`);
		expect(transitionXml({ kind: "split", dur: 1.25, dir: "vert-in" })).toContain(`<p:split orient="vert" dir="in"/>`);
		expect(transitionXml({ kind: "wheel", dur: 2 })).toContain(`<p:wheel spokes="1"/>`);
		expect(transitionXml({ kind: "cut", dur: 0 })).toBe(`<p:transition spd="fast"><p:cut/></p:transition>`);
	});
	it("형태 변환은 AlternateContent · 모르는 프로그램은 밝기 변화", () => {
		const x = transitionXml({ kind: "morph", dur: 2, after: 3 });
		expect(x).toMatch(/^<mc:AlternateContent xmlns:mc="[^"]+"><mc:Choice xmlns:p159="http:\/\/schemas.microsoft.com\/office\/powerpoint\/2015\/09\/main" Requires="p159">/);
		expect(x).toContain(`<p:transition spd="slow" advTm="3000"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="slow" advTm="3000"><p:fade/></p:transition></mc:Fallback>`);
		// 다시 넣으면 감싼 것째 바뀐다
		const once = putTransition(SLD, { kind: "morph", dur: 2 });
		const twice = putTransition(once, { kind: "push", dur: 1 });
		expect(twice).not.toContain("mc:AlternateContent");
		expect(twice.match(/<p:transition/g)?.length).toBe(1);
	});
	it("쇼 겹 class — 방향 · 위에 서는 나가는 쪽 · 형태 변환 기다림", () => {
		expect(trClass({ kind: "push", dur: 1, dir: "u" }, true, true)).toBe(" tr-push d-u");
		expect(trClass({ kind: "uncover", dur: 1 }, false, true)).toBe(" tr-uncover-out d-l top");
		expect(trClass({ kind: "split", dur: 1, dir: "horz-in" }, false, true)).toBe(" tr-split-out d-horz-in top");
		expect(trClass({ kind: "morph", dur: 2 }, true, true, false)).toBe(" morph-wait");
		expect(trClass({ kind: "morph", dur: 2 }, false, true, true)).toBe(" tr-morph-out");
		// 쇼를 연 첫 쪽(앞 쪽 없음)은 밝기 변화로
		expect(trClass({ kind: "morph", dur: 2 }, true, false)).toBe(" tr-morph-fade");
	});
});

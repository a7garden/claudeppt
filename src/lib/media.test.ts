// @vitest-environment happy-dom
// 비디오 · 오디오 → PowerPoint 타이밍 (exportPptx animTiming 의 미디어 몫)
import { describe, expect, it } from "vitest";
import { animTiming, type MediaFx } from "./exportPptx";

const vid = (o: Partial<MediaFx> = {}): MediaFx => ({ spid: 4, kind: "video", start: "click", loop: false, vol: 1, hide: false, dur: 3000, ...o });
const wellFormed = (x: string) => new DOMParser().parseFromString(x.replace("<p:timing>", `<p:timing xmlns:p="urn:p">`), "application/xml").getElementsByTagName("parsererror").length === 0;

describe("미디어 타이밍", () => {
	it("클릭할 때 — 클릭 묶음 하나 · 재생 명령 · 미디어 노드", () => {
		const x = animTiming([], [vid()]);
		expect(wellFormed(x)).toBe(true);
		expect(x).toContain(`presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="clickEffect"`);
		expect(x).toContain(`<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="`);
		expect(x).toContain(`dur="3000" fill="hold"/><p:tgtEl><p:spTgt spid="4"/>`);
		expect(x).toContain(`<p:video><p:cMediaNode vol="100000">`);
		expect(x).not.toContain("onBegin");
	});
	it("자동 실행 — 쪽이 뜨면 (onBegin) · 반복 · 볼륨 · 숨기기 · 오디오는 쪽을 넘기면 멈춘다", () => {
		const x = animTiming([], [vid({ start: "auto", loop: true }), vid({ spid: 5, kind: "audio", start: "auto", vol: 0.5, hide: true })]);
		expect(wellFormed(x)).toBe(true);
		expect(x.match(/onBegin/g)?.length).toBe(1);
		expect(x.match(/nodeType="withEffect"/g)?.length).toBe(2);
		expect(x).toContain(`repeatCount="indefinite"`);
		expect(x).toContain(`<p:audio><p:cMediaNode vol="50000" showWhenStopped="0">`);
		expect(x).toContain(`evt="onStopAudio"`);
	});
	it("음소거", () => {
		expect(animTiming([], [vid({ vol: 0 })])).toContain(`vol="0" mute="1"`);
	});
	it("cTn 번호는 겹치지 않는다", () => {
		const x = animTiming([], [vid({ start: "auto" }), vid({ spid: 5 }), vid({ spid: 6, kind: "audio" })]);
		const ids = [...x.matchAll(/<p:cTn id="(\d+)"/g)].map((m) => m[1]);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

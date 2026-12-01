// @vitest-environment happy-dom
// 애니메이션 — 요소 속성 읽기 · 클릭 묶음 · PPTX <p:timing> · 원본 HTML 되쓰기
// 요소 → 도형 · 그룹 번호 잇기(groupSlides)는 여기서 재지 못한다: happy-dom 은 XML 이름공간 찾기(getElementsByTagNameNS)가 비어 나온다.
// 그것은 앱과 같은 Chromium 에서 실제 내보내기로 본다
import { describe, expect, it } from "vitest";
import { type Anim, animAttrs, animOf, animsOf, animSort, animSteps } from "./deck";
import { applyOpText } from "./edits";
import { animTiming, putTiming, putTransition } from "./exportPptx";

const A = (attrs: Record<string, string>) => animOf((k) => attrs[k])!;
const item = (attrs: Record<string, string>) => ({ anim: A(attrs) });

describe("속성 읽기", () => {
	it("효과가 없거나 모르는 이름이면 없다", () => {
		expect(animOf(() => null)).toBeNull();
		expect(animOf((k) => (k === "data-anim" ? "wobble" : null))).toBeNull();
	});
	it("빠진 값은 PowerPoint 기본값", () => {
		expect(A({ "data-anim": "fade" })).toEqual({ kind: "fade", start: "click", dur: 0.5, delay: 0, dir: "bottom", order: null, by: "one" });
		expect(A({ "data-anim": "float" }).dur).toBe(1);
		// 나타내기는 시간이 없다
		expect(A({ "data-anim": "appear", "data-anim-dur": "2" }).dur).toBe(0);
	});
	it("방향은 날아오기 · 닦아내기만", () => {
		expect(A({ "data-anim": "fly", "data-anim-dir": "left" }).dir).toBe("left");
		expect(A({ "data-anim": "fade", "data-anim-dir": "left" }).dir).toBe("bottom");
	});
	it("차례 있는 것 먼저, 나머지는 문서 차례", () => {
		const list = [item({ "data-anim": "fade" }), item({ "data-anim": "fly", "data-anim-order": "2" }), item({ "data-anim": "zoom", "data-anim-order": "1" })];
		expect(animSort(list).map((x) => x.anim.kind)).toEqual(["zoom", "fly", "fade"]);
	});
});

describe("클릭 묶음", () => {
	it("클릭할 때가 새 묶음을 연다 · 함께는 같은 때 · 다음에는 앞이 끝난 뒤", () => {
		const { auto, steps } = animSteps([
			item({ "data-anim": "fade" }),
			item({ "data-anim": "fly", "data-anim-start": "with", "data-anim-delay": "0.2" }),
			item({ "data-anim": "zoom", "data-anim-start": "after" }),
			item({ "data-anim": "wipe" }),
		]);
		expect(auto).toBe(false);
		expect(steps.map((s) => s.map((x) => x.at))).toEqual([[0, 0.2, 0.7], [0]]);
	});
	it("첫 효과가 클릭이 아니면 쪽이 뜨자마자 돈다", () => {
		expect(animSteps([item({ "data-anim": "fade", "data-anim-start": "after" })]).auto).toBe(true);
		expect(animSteps([]).auto).toBe(false);
	});
});

const EFF = (spid: number, attrs: Record<string, string>) => ({ spid, anim: A(attrs) as Anim });

describe("PPTX <p:timing>", () => {
	it("PowerPoint 효과 번호 · 방향 · 클릭 묶음", () => {
		const x = animTiming([EFF(3, { "data-anim": "fade" }), EFF(4, { "data-anim": "fly", "data-anim-dir": "left", "data-anim-start": "with" }), EFF(5, { "data-anim": "wipe" })]);
		// 잘 짜인 XML
		const doc = new DOMParser().parseFromString(x.replace("<p:timing>", `<p:timing xmlns:p="urn:p">`), "application/xml");
		expect(doc.getElementsByTagName("parsererror").length).toBe(0);
		expect(x.match(/presetID="(\d+)"/g)).toEqual(['presetID="10"', 'presetID="2"', 'presetID="22"']);
		expect(x).toContain(`presetSubtype="8" fill="hold" grpId="0" nodeType="withEffect"`);
		expect(x).toContain(`filter="wipe(up)"`);
		// 클릭 묶음 둘 — 둘 다 클릭을 기다린다
		expect(x.match(/<p:cond delay="indefinite"\/>/g)?.length).toBe(2);
		expect(x).not.toContain("onBegin");
		// cTn 번호는 겹치지 않는다
		const ids = [...x.matchAll(/<p:cTn id="(\d+)"/g)].map((m) => m[1]);
		expect(new Set(ids).size).toBe(ids.length);
	});
	it("저절로 도는 첫 묶음은 주 순서가 시작할 때", () => {
		const x = animTiming([EFF(3, { "data-anim": "appear", "data-anim-start": "after", "data-anim-delay": "1" })]);
		expect(x).toContain(`<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>`);
		expect(x).toContain(`nodeType="afterEffect"><p:stCondLst><p:cond delay="1000"/>`);
	});
	it("다음에는 새 시간 묶음을 앞 효과가 끝나는 때에 연다", () => {
		const x = animTiming([EFF(3, { "data-anim": "fade", "data-anim-dur": "2" }), EFF(4, { "data-anim": "zoom", "data-anim-start": "after" })]);
		expect(x).toContain(`<p:cond delay="2000"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="`);
	});
	it("전환 · 타이밍 차례 (transition 다음 timing) · 바꾸면 하나만", () => {
		const SLD = `<p:sld><p:cSld/><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
		const tm = animTiming([EFF(2, { "data-anim": "fade" })]);
		const both = putTransition(putTiming(SLD, tm), { kind: "fade", dur: 0.7 });
		expect(both.indexOf("<p:transition")).toBeLessThan(both.indexOf("<p:timing>"));
		expect(both.indexOf("</p:clrMapOvr>")).toBeLessThan(both.indexOf("<p:transition"));
		expect(putTiming(putTiming(SLD, tm), tm).match(/<p:timing>/g)?.length).toBe(1);
	});
});

describe("원본 HTML 되쓰기 (attr)", () => {
	const SRC = `<!doctype html><html><body><section class="slide"><div>가</div></section></body></html>`;
	it("애니메이션 속성을 쓰고 지운다", () => {
		const out = applyOpText(SRC, [0], { t: "attr", attrs: { "data-anim": "fade", "data-anim-order": "1" } })!;
		expect(out).toContain(`<div data-anim="fade" data-anim-order="1">가</div>`);
		const back = applyOpText(out, [0], { t: "attr", attrs: { "data-anim": null, "data-anim-order": null } })!;
		expect(back).toContain(`<div>가</div>`);
	});
	it("다른 속성은 받지 않는다", () => {
		expect(applyOpText(SRC, [0], { t: "attr", attrs: { onclick: "x()" } })).toBeNull();
		expect(applyOpText(SRC, [0], { t: "attr", attrs: { "data-anim-x": "1" } })).toBeNull();
	});
});

describe("한 개체에 효과 여럿 · 강조 · 끝내기 (2026.12.01)", () => {
	const get = (attrs: Record<string, string>) => (k: string) => attrs[k];
	it("둘째 효과부터는 data-anim-more 에서 읽는다", () => {
		const list = animsOf(get({ "data-anim": "fly", "data-anim-order": "1", "data-anim-by": "p", "data-anim-more": "kind=spin order=3 start=with; kind=fade-out order=5 dur=1 delay=0.5; kind=nope" }));
		expect(list.map((a) => [a.kind, a.order, a.start, a.by])).toEqual([["fly", 1, "click", "p"], ["spin", 3, "with", "one"], ["fade-out", 5, "click", "one"]]);
		expect(list[2].dur).toBe(1);
		expect(list[2].delay).toBe(0.5);
		expect(list[1].dur).toBe(2);
	});
	it("속성으로 되쓰면 다시 같게 읽힌다 · 기본값은 적지 않는다", () => {
		const list = animsOf(get({ "data-anim": "fade", "data-anim-order": "2", "data-anim-more": "kind=fly-out order=4 dir=left start=after; kind=grow order=7" }));
		const attrs = animAttrs(list);
		expect(attrs).toEqual({
			"data-anim": "fade", "data-anim-order": "2", "data-anim-start": null, "data-anim-dur": null, "data-anim-delay": null, "data-anim-dir": null, "data-anim-by": null,
			"data-anim-more": "kind=fly-out order=4 start=after dir=left; kind=grow order=7",
		});
		expect(animsOf((k) => attrs[k] ?? null)).toEqual(list);
		expect(Object.values(animAttrs([])).every((v) => v === null)).toBe(true);
	});
	it("강조 · 끝내기는 PowerPoint 갈래 · 번호로", () => {
		const E = (spid: number, attrs: Record<string, string>) => ({ spid, anim: A(attrs) as Anim });
		const x = animTiming([E(2, { "data-anim": "spin" }), E(3, { "data-anim": "grow", "data-anim-start": "with" }), E(4, { "data-anim": "pulse" }), E(5, { "data-anim": "teeter" }),
			E(6, { "data-anim": "fade-out" }), E(7, { "data-anim": "fly-out", "data-anim-dir": "right" }), E(8, { "data-anim": "disappear" }), E(9, { "data-anim": "zoom-out" })]);
		expect([...x.matchAll(/presetID="(\d+)" presetClass="(\w+)"/g)].map((m) => m[1] + m[2])).toEqual(["8emph", "6emph", "26emph", "32emph", "10exit", "2exit", "1exit", "53exit"]);
		expect(x).toContain(`<p:animRot by="21600000">`);
		expect(x).toContain(`<p:by x="150000" y="150000"/>`);
		expect(x).toContain(`autoRev="1"`);
		expect(x.match(/<p:animRot /g)?.length).toBe(6);
		expect(x).toContain(`transition="out" filter="fade"`);
		// 끝내기는 끝에 숨긴다 — 사라지기는 바로
		expect(x.match(/<p:strVal val="hidden"\/>/g)?.length).toBe(4);
		expect(x).toContain(`presetID="2" presetClass="exit" presetSubtype="2"`);
		const doc = new DOMParser().parseFromString(x.replace("<p:timing>", `<p:timing xmlns:p="urn:p">`), "application/xml");
		expect(doc.getElementsByTagName("parsererror").length).toBe(0);
	});
	it("단락별로 · 속성 이름 by · more 도 되쓴다", () => {
		const SRC = `<!doctype html><html><body><section class="slide"><ul><li>가</li><li>나</li></ul></section></body></html>`;
		const out = applyOpText(SRC, [0], { t: "attr", attrs: { "data-anim": "fade", "data-anim-by": "p", "data-anim-more": "kind=spin order=2" } })!;
		expect(out).toContain(`data-anim-by="p"`);
		expect(out).toContain(`data-anim-more="kind=spin order=2"`);
	});
});

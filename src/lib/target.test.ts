// @vitest-environment happy-dom
// 만들 방향 (2026.12.02) — 프레젠테이션 메뉴 「웹 표현 우선」이 Claude 규칙 · 점검에 실리는가, 범위 「프레젠테이션 전체」가 요청문에 실리는가
import { describe, expect, it } from "vitest";
import { auditFixPrompt, auditSlide, type AuditReport, type Finding, newFindings, type Node, selfCheckPrompt } from "./audit";
import { templateRules, targetRules, turnPrompt, WHOLE_NOTE } from "./prompt";
import { BASIC } from "./settings";

const deck = { title: "t", size: { w: 1280, h: 720 }, slides: [], theme: "theme.css", format: "claudeppt/1", created: "" } as any;

describe("만들 방향", () => {
	it("웹 표현 우선일 때만 규칙을 붙인다", () => {
		expect(targetRules(deck)).toBe("");
		const web = targetRules({ ...deck, target: "web" });
		expect(web).toContain("Output target of this deck: web");
		expect(web).toContain("Live elements");
	});

	it("웹 우선 프레젠테이션은 PPTX 맞춤 제약을 풀고 CSS 표현 · 움직임을 쓰라고 이른다", () => {
		const web = targetRules({ ...deck, target: "web" });
		expect(web).toContain("do not apply here");
		expect(web).toContain("conic gradients");
		expect(web).toContain("@keyframes");
		// 글은 여전히 슬라이드 HTML 에 — 고치고 찾을 수 있게
		expect(web).toContain("slide text in slide HTML");
	});

	it("웹 우선 프레젠테이션은 차트도 PowerPoint 차트 종류에 묶지 않는다", () => {
		const web = targetRules({ ...deck, target: "web" });
		expect(web).toContain("Charts are not limited to the data-chart types");
		expect(web).toContain("live element with d3");
	});

	it("웹 우선 프레젠테이션의 템플릿 규칙은 그라데이션을 점검한다고 말하지 않는다", () => {
		expect(templateRules(BASIC)).toContain("em dashes and gradients");
		expect(templateRules(BASIC, true)).not.toContain("gradients");
	});

	it("웹 우선 프레젠테이션의 점검은 그라데이션 · 글자 효과를 짚지 않는다", () => {
		const node = (over: Partial<Node>): Node => ({
			path: [0, 1], tag: "div", cls: "", x: 100, y: 100, w: 200, h: 40, text: "", tbox: null, line: "",
			font: BASIC.font, size: BASIC.scale.body.size, weight: 400, color: null, fill: null, border: null,
			radius: 0, shadow: false, tshadow: false, gradient: false, clip: false, bg: null, ink: null, ...over,
		});
		const nodes = [node({ gradient: true }), node({ path: [0, 2], text: "글", tshadow: true })];
		const ppt = auditSlide(nodes, 1280, 720, BASIC, null).map((f) => f.rule);
		expect(ppt).toContain("gradient");
		expect(ppt).toContain("glow");
		const web = auditSlide(nodes, 1280, 720, BASIC, null, true).map((f) => f.rule);
		expect(web).not.toContain("gradient");
		expect(web).not.toContain("glow");
	});

	it("웹 우선 프레젠테이션의 점검 고치기 요청은 납작한 색으로 되돌리라고 하지 않는다", () => {
		const f = [{ rule: "size", kind: "template" as const, msg: "", fix: "font sizes off the type scale.", boxes: [] }];
		const r: AuditReport = { at: "", template: "기본", kinds: ["template"], note: "", margins: null, slides: [{ id: "s1", no: 1, findings: f }] };
		expect(auditFixPrompt(r)).toContain("flat colors");
		expect(auditFixPrompt({ ...r, web: true })).not.toContain("flat colors");
	});
});

describe("고친 뒤 점검", () => {
	const f = (rule: string, n: number): Finding => ({ rule, kind: "layout", msg: "", fix: `${rule} fix`, boxes: Array.from({ length: n }, () => ({ x: 0, y: 0, w: 1, h: 1 })) });

	it("고치기 전에 없던 규칙 · 늘어난 곳만 돌려준다", () => {
		const before = [f("overflow", 1), f("contrast", 2)];
		const after = [f("overflow", 1), f("contrast", 3), f("spill", 1)];
		expect(newFindings(after, before).map((x) => x.rule)).toEqual(["contrast", "spill"]);
	});

	it("고치기 전 판이 없는 새 쪽은 모두 새것이다", () => {
		expect(newFindings([f("overflow", 1)], []).map((x) => x.rule)).toEqual(["overflow"]);
	});

	it("대체 텍스트 · 템플릿 회색은 돌려주지 않는다 (앱이 바로 고치거나 Claude 가 고칠 수 없다)", () => {
		expect(newFindings([f("alt", 1), f("contrastTpl", 1)], [])).toEqual([]);
	});

	it("요청은 앱의 측정이라는 것과 다른 쪽을 건드리지 말라는 것을 이른다", () => {
		const p = selfCheckPrompt([{ id: "s1", no: 3, file: "slides/s1.html", findings: [f("spill", 1)] }]);
		expect(p).toContain("The app rendered the slides you just changed");
		expect(p).toContain("Do not touch other slides");
		expect(p).toContain("- slide 3 (slides/s1.html): spill fix");
	});
});

describe("범위 「프레젠테이션 전체」", () => {
	const cur = { id: "s2", no: 2 };
	it("범위를 정하지 않은 요청은 보던 쪽에 묶이지 않고 프레젠테이션 전체를 맡는다", () => {
		const p = turnPrompt("자랑하는 슬라이드를 만들어봐", [], cur, [], [], [], undefined, true);
		expect(p).toContain(WHOLE_NOTE);
		expect(p).toContain("add the slides it needs");
		expect(p).toContain("not a limit on the request");
	});

	it("쪽을 정한 요청에는 붙이지 않는다", () => {
		const p = turnPrompt("제목 색 바꿔", [], cur, []);
		expect(p).not.toContain(WHOLE_NOTE);
		expect(p).toContain("(The person is looking at slide 2: slides/s2.html)");
	});
});

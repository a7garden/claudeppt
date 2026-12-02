// @vitest-environment happy-dom
// 텍스트 상자 서식 — 텍스트 방향 · 여백 · 단이 PowerPoint 글상자(bodyPr vert · lIns … · numCol)로 오가는지 (exportPptx textBox · putCols · paraOpts, importPptx bodyCss).
// 브라우저가 실제로 잰 자리(rt.js colText · runsOf)는 Chromium 시험 판과 PowerPoint 쪽 그림에서 본다
import { describe, expect, it } from "vitest";
import { paraOpts, putCols, textBox } from "./exportPptx";
import { bodyCss } from "./importPptx";

const NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const sp = (pr = `<a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="t"/>`) =>
	new DOMParser().parseFromString(`<p:sp xmlns:p="${NS_P}" xmlns:a="${NS_A}"><p:txBody>${pr}<a:p/></p:txBody></p:sp>`, "application/xml").documentElement;

describe("글상자 자리 · 여백 (textBox)", () => {
	it("여백만큼 넓히고 그 몫을 안쪽 여백(pt)으로 — pptxgenjs 차례 [왼쪽, 오른쪽, 아래, 위]", () => {
		const b = textBox({ x: 100, y: 50, w: 200, h: 40, align: "left", ins: [4, 8, 12, 16] });
		expect(b.x).toBeCloseTo(84);
		expect(b.y).toBeCloseTo(46);
		// 너비는 4% 넓힌 글 자리 + 좌우 여백
		expect(b.w).toBeCloseTo(208 + 24);
		expect(b.h).toBeCloseTo(40 + 16);
		expect(b.margin).toEqual([12, 6, 9, 3]);
	});
	it("여백이 없으면 전과 같다 (가운데 · 오른쪽 맞춤은 넓힌 몫을 반대쪽으로)", () => {
		expect(textBox({ x: 100, y: 50, w: 200, h: 40, align: "center" })).toMatchObject({ x: 96, y: 50, w: 208, h: 40, margin: [0, 0, 0, 0] });
		expect(textBox({ x: 100, y: 50, w: 200, h: 40, align: "right" }, 3)).toMatchObject({ x: 92, y: 53 });
	});
	it("세로 글은 높이를 넓힌다 — 90° 는 위에서, 270° 는 아래에서 시작한다", () => {
		expect(textBox({ x: 10, y: 100, w: 50, h: 200, align: "left", vert: "vert" })).toMatchObject({ x: 10, y: 100, w: 50, h: 208 });
		expect(textBox({ x: 10, y: 100, w: 50, h: 200, align: "left", vert: "vert270" })).toMatchObject({ y: 92, h: 208 });
		expect(textBox({ x: 10, y: 100, w: 50, h: 200, align: "right", vert: "vert270" })).toMatchObject({ y: 100 });
	});
	it("돌린 글은 여백을 넓히지 않는다 (돌린 축이 어긋난다)", () => {
		expect(textBox({ x: 0, y: 0, w: 100, h: 20, ins: [5, 5, 5, 5], rot: 30 }).margin).toEqual([0, 0, 0, 0]);
	});
});

describe("단 → bodyPr numCol · spcCol", () => {
	it("단 수와 간격(EMU)을 bodyPr 에 · 한 단이면 그대로", () => {
		const a = sp();
		putCols(a, 2, 18.9);
		const pr = a.getElementsByTagName("a:bodyPr")[0];
		expect(pr.getAttribute("numCol")).toBe("2");
		expect(pr.getAttribute("spcCol")).toBe(String(Math.round(18.9 * 9525)));
		const b = sp();
		putCols(b, 1, 10);
		expect(b.getElementsByTagName("a:bodyPr")[0].hasAttribute("numCol")).toBe(false);
	});
	it("PowerPoint 는 열여섯 단까지", () => {
		const a = sp();
		putCols(a, 40, 0);
		expect(a.getElementsByTagName("a:bodyPr")[0].getAttribute("numCol")).toBe("16");
	});
});

describe("단을 나눈 글의 문단 서식 (paraOpts)", () => {
	it("줄 간격 · 앞 간격(pt) · 글머리(글 시작 자리 = 들여쓰기)", () => {
		expect(paraOpts({ lh: 32, before: 12, lead: 0, bullet: null })).toEqual({ lineSpacing: 24, paraSpaceBefore: 9, bullet: undefined });
		expect(paraOpts({ lh: 32, lead: 40, bullet: { char: "•" } }).bullet).toEqual({ characterCode: "2022", indent: 30 });
		expect(paraOpts({ lh: 32, lead: 40, bullet: { num: 3 } }).bullet).toEqual({ type: "number", numberStartAt: 3, indent: 30 });
	});
});

describe("가져오기 — bodyPr 텍스트 방향 · 단 → CSS (bodyCss)", () => {
	const pr = (a: string) => sp(`<a:bodyPr ${a}/>`).getElementsByTagName("a:bodyPr")[0];
	it("넷은 앱의 텍스트 방향과 같은 CSS · 가로는 비운다", () => {
		expect(bodyCss(pr(`vert="vert"`), 1).dir).toBe("writing-mode:vertical-rl;text-orientation:sideways");
		expect(bodyCss(pr(`vert="vert270"`), 1).dir).toBe("writing-mode:sideways-lr");
		expect(bodyCss(pr(`vert="wordArtVert"`), 1).dir).toBe("writing-mode:vertical-lr;text-orientation:upright");
		expect(bodyCss(pr(`vert="wordArtVertRtl"`), 1).dir).toBe("writing-mode:vertical-rl;text-orientation:upright");
		expect(bodyCss(pr(`vert="horz"`), 1).dir).toBe("");
		expect(bodyCss(null, 1)).toEqual({ dir: "", cols: "" });
	});
	it("단은 개수와 간격(px)", () => {
		expect(bodyCss(pr(`numCol="2" spcCol="180000"`), 1 / 9525).cols).toBe("column-count:2;column-gap:18.9px");
		expect(bodyCss(pr(`numCol="1"`), 1).cols).toBe("");
	});
});

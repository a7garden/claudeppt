// 쪽 잉크 — 다듬기 · 「잉크를 도형으로」 알아보기 · 자유형 점 · 점 지우개 (slideInk.ts)
import { describe, expect, it } from "vitest";
import { inkPoints, recognize, smoothPath, splitStroke, thin } from "./slideInk";

type Pt = [number, number];
/** 꼭짓점들을 따라 n 걸음씩 — 손으로 그은 것처럼 조금 흔든다 */
const trace = (corners: Pt[], n = 20, wob = 1.5): Pt[] => {
	const out: Pt[] = [];
	for (let i = 0; i < corners.length - 1; i++) {
		const [a, b] = [corners[i], corners[i + 1]];
		for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n + Math.sin(i * 7 + k) * wob, a[1] + ((b[1] - a[1]) * k) / n + Math.cos(i * 5 + k) * wob]);
	}
	out.push(corners[corners.length - 1]);
	return out;
};
const circle = (cx: number, cy: number, rx: number, ry: number, n = 60): Pt[] =>
	Array.from({ length: n + 1 }, (_, i) => [cx + rx * Math.cos((i / n) * Math.PI * 2) + Math.sin(i) * 1.2, cy + ry * Math.sin((i / n) * Math.PI * 2)] as Pt);

describe("다듬기", () => {
	it("가까운 점을 걷고 끝점은 남긴다", () => {
		expect(thin([[0, 0], [0.5, 0], [1, 0], [5, 0], [5.2, 0]])).toEqual([[0, 0], [5, 0], [5.2, 0]]);
	});
	it("경로는 상자 안 좌표 · 상자는 두께 반만큼 넓다", () => {
		const p = smoothPath([[100, 100], [120, 110], [140, 100], [160, 120]], 4);
		expect(p.x).toBe(97);
		expect(p.y).toBe(97);
		expect(p.d.startsWith("M3 3 Q")).toBe(true);
		expect(p.d).toMatch(/L63 23$/);
	});
	it("누르기만 한 점도 보이게", () => {
		expect(smoothPath([[10, 10]], 4).d).toBe("M3 3 L3.1 3");
	});
});

describe("잉크를 도형으로", () => {
	it("곧은 선 · 화살표", () => {
		expect(recognize(trace([[100, 100], [300, 180]]))?.kind).toBe("line");
		const ar = recognize(trace([[100, 300], [400, 300], [370, 280], [400, 300], [370, 320]], 20, 0.8));
		expect(ar?.kind).toBe("arrow");
		expect(Math.abs(ar!.r.dx! - 300)).toBeLessThan(4);
	});
	it("사각형 · 삼각형 · 타원", () => {
		expect(recognize(trace([[100, 100], [300, 100], [300, 220], [100, 220], [102, 104]]))?.kind).toBe("rect");
		expect(recognize(trace([[200, 100], [300, 260], [100, 260], [198, 104]]))?.kind).toBe("triangle");
		const e = recognize(circle(300, 300, 120, 70));
		expect(e?.kind).toBe("ellipse");
		expect(Math.round(e!.r.w)).toBeGreaterThan(230);
	});
	it("글씨 · 작은 점 · 열린 곡선은 그대로 잉크", () => {
		expect(recognize(trace([[100, 100], [110, 108]]))).toBeNull();
		expect(recognize(trace([[100, 100], [160, 200], [220, 100], [280, 200], [340, 100]]))).toBeNull();
	});
});

describe("자유형 점", () => {
	it("M · Q · L → 인치, 크기를 바꿨으면 그만큼", () => {
		const p = inkPoints("M0 0 Q96 0 96 96 L192 96", 0.5, 1);
		expect(p).toEqual([{ x: 0, y: 0, moveTo: true }, { x: 0.5, y: 1, curve: { type: "quadratic", x1: 0.5, y1: 0 } }, { x: 1, y: 1 }]);
	});
});

describe("점 지우개", () => {
	/** 0 ~ 200 을 2px 간격으로 가로지른 획 */
	const line: Pt[] = Array.from({ length: 101 }, (_, i) => [i * 2, 50]);
	it("가운데를 세로로 지나가면 두 토막", () => {
		const out = splitStroke(line, [[100, 0], [100, 100]], 10)!;
		expect(out).toHaveLength(2);
		expect(out[0][out[0].length - 1][0]).toBe(88);
		expect(out[1][0][0]).toBe(112);
	});
	it("끝을 지우면 한 토막 · 다 지우면 빈 목록", () => {
		expect(splitStroke(line, [[0, 50]], 20)!.map((r) => r[0][0])).toEqual([22]);
		expect(splitStroke(line, [[-10, 50], [210, 50]], 5)).toEqual([]);
	});
	it("닿지 않으면 null (그 획은 그대로)", () => {
		expect(splitStroke(line, [[100, 80], [150, 90]], 10)).toBeNull();
	});
	it("점 하나만 남은 토막은 버린다", () => {
		expect(splitStroke([[0, 0], [10, 0], [20, 0]], [[0, 0], [10, 3]], 5)!.map((r) => r.length)).toEqual([]);
	});
});

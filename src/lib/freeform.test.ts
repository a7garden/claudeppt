// @vitest-environment happy-dom
// 사용자 지정 도형(점 편집 · 도형 병합)의 점 꼴 — rt.js 의 읽기 · 쓰기 · 펴기와 PPTX 자유형(custGeom) 점 (2026.12.02 곡선 점)
// rt.js 는 슬라이드 창에 끼워 넣는 스크립트라 모듈로 부를 수 없다 — 점 꼴 함수 묶음만 소스에서 잘라 돌린다 (끼워 넣는 코드와 같은 글)
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { custPoints } from "./exportPptx";

type Node = { x: number; y: number; ix: number; iy: number; ox: number; oy: number; k: string };
const src = readFileSync(resolve(__dirname, "../../src-tauri/runtime/rt.js"), "utf8");
const from = src.indexOf("\n\tconst near = (a, b)"), to = src.indexOf("\n\tconst customClip = ");
const rt = new Function(`${src.slice(from, to)}; return { node, curved, parseNodes, fmtNodes, bezAt, flatRing, parseD, fmtD, ringsD };`)() as {
	node: (x: number, y: number) => Node;
	curved: (a: Node, b: Node) => boolean;
	parseNodes: (d: string) => Node[][];
	fmtNodes: (r: Node[][]) => string;
	bezAt: (a: Node, b: Node, t: number) => [number, number];
	flatRing: (r: Node[], n?: number) => [number, number][];
	parseD: (d: string) => [number, number][][];
	fmtD: (r: [number, number][][]) => string;
	ringsD: (r: Node[][], w: number, h: number) => string;
};

describe("rt.js 점 꼴", () => {
	it("꺾은선 점은 예전 꼴 그대로 읽고 쓴다 (병합 결과 · 옛 쪽)", () => {
		const d = "0,0 1,0 0.5,1;0.2,0.2 0.4,0.2 0.3,0.4";
		const r = rt.parseNodes(d);
		expect(r).toHaveLength(2);
		expect(r[0][1]).toMatchObject({ x: 1, y: 0, ix: 1, iy: 0, ox: 1, oy: 0, k: "c" });
		expect(rt.fmtNodes(r)).toBe(d);
		expect(rt.parseD(d)[0]).toEqual([[0, 0], [1, 0], [0.5, 1]]);
		expect(rt.fmtD([[[0, 0], [1, 0], [0.5, 1]]])).toBe("0,0 1,0 0.5,1");
	});
	it("곡선 점은 손잡이 · 종류째 읽고 쓴다", () => {
		const d = "0.5,0,0.2,0,0.8,0,s 1,1 0,1,0,1,0,1,t";
		const r = rt.parseNodes(d);
		expect(r[0][0]).toMatchObject({ x: 0.5, y: 0, ix: 0.2, iy: 0, ox: 0.8, oy: 0, k: "s" });
		expect(r[0][2].k).toBe("t");
		// 손잡이가 점 위에 있는 직선 점은 종류를 남기려고 긴 꼴로 쓴다
		expect(rt.fmtNodes(r)).toBe(d);
		expect(rt.curved(r[0][0], r[0][1])).toBe(true);
		expect(rt.curved(r[0][1], r[0][2])).toBe(false);
	});
	it("잘못된 점 · 점이 모자란 고리는 버린다", () => {
		expect(rt.parseNodes("0,0 1,0")).toEqual([]);
		expect(rt.parseNodes("0,0 1,x 0,1")).toEqual([]);
		expect(rt.parseNodes("0,0,1 1,0 0,1")).toEqual([]);
		expect(rt.parseNodes("")).toEqual([]);
		// 곡선이면 두 점으로도 모양이 된다 (렌즈)
		expect(rt.parseNodes("0,0.5,0,0.5,0.5,0 1,0.5,0.5,0,1,0.5")).toHaveLength(1);
	});
	it("곡선을 꺾은선으로 펴면 끝점을 지나고 곡선 위에 선다", () => {
		const [a, b] = rt.parseNodes("0,1,0,1,0,0 1,1,1,0,1,1 0.5,2")[0];
		expect(rt.bezAt(a, b, 0)).toEqual([0, 1]);
		expect(rt.bezAt(a, b, 1)).toEqual([1, 1]);
		expect(rt.bezAt(a, b, 0.5)).toEqual([0.5, 0.25]);
		const flat = rt.flatRing(rt.parseNodes("0,1,0,1,0,0 1,1,1,0,1,1 0.5,2")[0], 4);
		// 곡선 4토막 + 곧은 선분 둘의 시작점
		expect(flat).toHaveLength(6);
		expect(flat[2]).toEqual([0.5, 0.25]);
	});
	it("SVG 경로는 곡선 선분에 C, 곧은 선분에 L 을 쓰고 마지막 점 → 첫 점까지 긋는다", () => {
		const r = rt.parseNodes("0,1,0,1,0,0 1,1,1,0,1,1 0.5,2");
		expect(rt.ringsD(r, 100, 50)).toBe("M0 50 C0 0 100 0 100 50 L50 100 L0 50 Z");
	});
});

describe("자유형 점 → PowerPoint custGeom", () => {
	it("꺾은선 고리는 moveTo · lnTo · close (옛 [x, y] 꼴도)", () => {
		expect(custPoints([[[0, 0], [1, 0], [0.5, 1]]], 2, 1)).toEqual([
			{ x: 0, y: 0, moveTo: true }, { x: 2, y: 0 }, { x: 1, y: 1 }, { close: true },
		]);
	});
	it("곡선 선분은 cubicBezTo — 닫는 선분이 곡선이면 그것도", () => {
		const n = (x: number, y: number, ix = x, iy = y, ox = x, oy = y) => ({ x, y, ix, iy, ox, oy });
		const pts = custPoints([[n(0, 0.5, 0, 1, 0, 0), n(1, 0.5, 1, 0, 1, 1)]], 2, 2);
		expect(pts).toEqual([
			{ x: 0, y: 1, moveTo: true },
			{ x: 2, y: 1, curve: { type: "cubic", x1: 0, y1: 0, x2: 2, y2: 0 } },
			{ x: 0, y: 1, curve: { type: "cubic", x1: 2, y1: 2, x2: 0, y2: 2 } },
			{ close: true },
		]);
	});
	it("고리가 여럿이면 고리마다 새로 시작한다 (구멍 뚫린 도형)", () => {
		const pts = custPoints([[[0, 0], [1, 0], [1, 1]], [[0.2, 0.2], [0.4, 0.2], [0.4, 0.4]]], 1, 1);
		expect(pts.filter((p) => p.moveTo)).toHaveLength(2);
		expect(pts.filter((p) => p.close)).toHaveLength(2);
	});
});

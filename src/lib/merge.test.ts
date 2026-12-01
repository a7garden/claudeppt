// 도형 병합 — 다각형 불 연산과 data-path 글 (merge.ts)
import { describe, expect, it } from "vitest";
import { mergeShapes, parseRings, ringsGeom, toPiece } from "./merge";

type R = [number, number][];
const box = (x: number, y: number, w: number, h: number): R => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const A = [box(0, 0, 100, 100)], B = [box(50, 50, 100, 100)];
const areaOf = (mp: ReturnType<typeof mergeShapes>[number]) => {
	const ring = (r: R) => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0) / 2);
	return mp.reduce((s, poly) => s + ring(poly[0] as R) - poly.slice(1).reduce((h, r) => h + ring(r as R), 0), 0);
};

describe("도형 병합", () => {
	it("통합 · 교차 · 빼기 · 결합의 넓이", () => {
		expect(areaOf(mergeShapes("union", [A, B])[0])).toBe(17500);
		expect(areaOf(mergeShapes("intersect", [A, B])[0])).toBe(2500);
		expect(areaOf(mergeShapes("subtract", [A, B])[0])).toBe(7500);
		expect(areaOf(mergeShapes("combine", [A, B])[0])).toBe(15000);
	});
	it("조각은 겹침으로 나뉜 자리마다 하나 (둘이 겹치면 셋)", () => {
		const out = mergeShapes("fragment", [A, B]);
		expect(out.length).toBe(3);
		expect(out.map(areaOf).sort((x, y) => x - y)).toEqual([2500, 7500, 7500]);
	});
	it("겹치지 않으면 교차는 비고, 도형이 하나면 아무것도 하지 않는다", () => {
		expect(mergeShapes("intersect", [A, [box(300, 300, 10, 10)]])).toEqual([]);
		expect(mergeShapes("union", [A])).toEqual([]);
	});
	it("구멍 — 한 도형의 고리 둘은 짝홀로 합친다 (도넛)", () => {
		const donut = ringsGeom([box(0, 0, 100, 100), box(25, 25, 50, 50)]);
		expect(areaOf(donut)).toBe(7500);
	});
	it("data-path 글은 감싼 네모 안 0~1 이고, 다시 읽으면 같은 고리다", () => {
		const p = toPiece(mergeShapes("union", [A, B])[0]);
		expect([p.x, p.y, p.w, p.h]).toEqual([0, 0, 150, 150]);
		const rings = parseRings(p.d);
		expect(rings.length).toBe(1);
		expect(rings[0].length).toBe(8);
		expect(rings[0].flat().every((v) => v >= 0 && v <= 1)).toBe(true);
		expect(parseRings("0,0 1,0;x")).toEqual([]);
	});
});

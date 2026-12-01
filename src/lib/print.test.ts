// @vitest-environment happy-dom
// 인쇄 모양 계산 (print.ts layout · pickSlides · pageCount)
import { describe, expect, it } from "vitest";
import { A4, layout, pageCount, pickSlides, type PrintOpts, wrap } from "./print";

const O = (p: Partial<PrintOpts>): PrintOpts => ({ kind: "handout", per: 6, landscape: false, frame: true, hidden: false, range: null, ...p });
const WIDE = 16 / 9;
const inside = (r: { x: number; y: number; w: number; h: number }, page: { w: number; h: number }) => r.x >= 0 && r.y >= 0 && r.x + r.w <= page.w + 0.01 && r.y + r.h <= page.h + 0.01;
const apart = (rs: { x: number; y: number; w: number; h: number }[]) => rs.every((a, i) => rs.every((b, j) => i === j || a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01));

describe("인쇄 모양", () => {
	it("전체 페이지 슬라이드 — 와이드 슬라이드는 가로 A4 한 장에 하나, 비율 그대로", () => {
		const L = layout(O({ kind: "full" }), WIDE);
		expect(L.page).toEqual({ w: A4.h, h: A4.w });
		expect(L.cells.length).toBe(1);
		expect(L.cells[0].w / L.cells[0].h).toBeCloseTo(WIDE, 5);
	});
	it("유인물 칸 수 · 차례(가로 먼저) · 겹치지 않고 장 안에", () => {
		for (const land of [false, true]) for (const per of [1, 2, 3, 4, 6, 9] as const) {
			const L = layout(O({ per, landscape: land }), WIDE);
			expect(L.cells.length).toBe(per);
			expect(L.cells.every((r) => inside(r, L.page))).toBe(true);
			expect(apart(L.cells)).toBe(true);
			expect(L.cells.every((r) => Math.abs(r.w / r.h - WIDE) < 1e-6)).toBe(true);
		}
		// 6 장 세로: 2열 3행 — 둘째 칸은 첫 칸 오른쪽
		const six = layout(O({ per: 6 }), WIDE).cells;
		expect(six[1].x).toBeGreaterThan(six[0].x);
		expect(six[1].y).toBeCloseTo(six[0].y, 5);
	});
	it("유인물 3 장 세로만 필기 줄 칸이 슬라이드 오른쪽에", () => {
		const L = layout(O({ per: 3 }), WIDE);
		expect(L.lines.length).toBe(3);
		L.lines.forEach((ln, i) => expect(ln.x).toBeGreaterThan(L.cells[i].x + L.cells[i].w));
		expect(layout(O({ per: 3, landscape: true }), WIDE).lines.length).toBe(0);
	});
	it("슬라이드 노트 — 슬라이드 아래에 메모 칸", () => {
		const L = layout(O({ kind: "notes" }), WIDE);
		expect(L.notes!.y).toBeGreaterThan(L.cells[0].y + L.cells[0].h);
		expect(inside(L.notes!, L.page)).toBe(true);
	});
	it("장 수 · 고를 쪽 (숨긴 슬라이드 · 범위 · 자리만 받은 쪽)", () => {
		expect(pageCount(O({ per: 6 }), 13, WIDE)).toBe(3);
		const slides = [{ id: "a", file: "a" }, { id: "b", file: "b", skip: true }, { id: "c", file: "c" }, { id: "d", file: "" }];
		expect(pickSlides(slides, { hidden: false, range: null }).map((s) => s.id)).toEqual(["a", "c"]);
		expect(pickSlides(slides, { hidden: true, range: null }).map((s) => s.id)).toEqual(["a", "b", "c"]);
		expect(pickSlides(slides, { hidden: true, range: [2, 4] }).map((s) => s.id)).toEqual(["b"]);
	});
});

describe("메모 줄 나눔", () => {
	// 글자마다 폭 10 — 칸 폭 60 이면 한 줄에 여섯 글자
	const g = { measureText: (x: string) => ({ width: [...x].length * 10 }) as TextMetrics };
	it("띄어쓰기 자리에서 끊고 낱말을 가르지 않는다", () => {
		expect(wrap(g, "발표 메모 줄을 나눈다", 60, 9)).toEqual(["발표 메모", "줄을 나눈다"]);
	});
	it("한 줄보다 긴 낱말만 글자 단위 · 줄 바꿈은 문단 · 넘치면 …", () => {
		expect(wrap(g, "가나다라마바사아", 60, 9)).toEqual(["가나다라마바", "사아"]);
		expect(wrap(g, "가\n나", 60, 9)).toEqual(["가", "나"]);
		expect(wrap(g, "가 나 다 라 마 바 사 아 자 차", 30, 2)).toEqual(["가 나", "다 …"]);
	});
});

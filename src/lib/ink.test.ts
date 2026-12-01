// 쇼 중 도구 — 단축키 · 획 다루기 · 남길 잉크 HTML (ink.ts)
import { describe, expect, it } from "vitest";
import { addPoint, eraseAt, inkHtml, showKeyAction, type Stroke, strokePath } from "./ink";

const k = (key: string, ctrl = false) => showKeyAction({ key, ctrlKey: ctrl, altKey: false });

describe("쇼 단축키 (PowerPoint 와 같다)", () => {
	it("Ctrl 과 함께 — 도구 · 잉크 보임 · 단추 숨기기", () => {
		expect(k("p", true)).toEqual({ a: "tool", tool: "pen" });
		expect(k("I", true)).toEqual({ a: "tool", tool: "hl" });
		expect(k("e", true)).toEqual({ a: "tool", tool: "eraser" });
		expect(k("l", true)).toEqual({ a: "tool", tool: "laser" });
		expect(k("a", true)).toEqual({ a: "tool", tool: "arrow" });
		expect(k("m", true)).toEqual({ a: "inkVisible" });
		expect(k("h", true)).toEqual({ a: "hideUi" });
	});
	it("글자만 — 잉크 지우기 · 검은 · 흰 화면 · 모든 슬라이드", () => {
		expect(k("e")).toEqual({ a: "clearInk" });
		expect(k("B")).toEqual({ a: "screen", v: "black" });
		expect(k(".")).toEqual({ a: "screen", v: "black" });
		expect(k("w")).toEqual({ a: "screen", v: "white" });
		expect(k(",")).toEqual({ a: "screen", v: "white" });
		expect(k("g")).toEqual({ a: "grid" });
	});
	it("쪽 넘기기 키는 건드리지 않는다 (Show.tsx 가 한다)", () => {
		for (const key of ["n", "p", "ArrowRight", " ", "Enter", "1", "Escape"]) expect(k(key)).toBeNull();
		expect(showKeyAction({ key: "p", ctrlKey: true, altKey: true })).toBeNull();
	});
});

describe("획", () => {
	it("가까운 점은 버린다", () => {
		const s: Stroke = { tool: "pen", color: "#000", w: 3, pts: [] };
		expect(addPoint(s, 10, 10)).toBe(true);
		expect(addPoint(s, 10.5, 10.5)).toBe(false);
		expect(addPoint(s, 20, 10)).toBe(true);
		expect(s.pts).toEqual([[10, 10], [20, 10]]);
		expect(strokePath(s)).toBe("M10 10L20 10");
	});
	it("지우개는 닿은 획을 통째로 지운다 · 안 닿으면 같은 배열", () => {
		const a: Stroke = { tool: "pen", color: "#000", w: 3, pts: [[0, 0], [100, 0]] };
		const b: Stroke = { tool: "hl", color: "#ff0", w: 18, pts: [[0, 100], [100, 100]] };
		const list = [a, b];
		expect(eraseAt(list, 50, 5, 4)).toEqual([b]);
		// 형광펜은 굵어 가장자리 근처에서도 닿는다 (반 굵기 9 + 반경 4)
		expect(eraseAt(list, 50, 112, 4)).toEqual([a]);
		expect(eraseAt(list, 50, 50, 4)).toBe(list);
	});
});

describe("남길 잉크 HTML", () => {
	it("획을 모두 감싼 상자 하나 — 자리는 굵기 반만큼 넓힌다", () => {
		const html = inkHtml([{ tool: "pen", color: "#e81123", w: 4, pts: [[100, 50], [200, 80]] }])!;
		expect(html).toContain("left:98px;top:48px;width:104px;height:34px");
		expect(html).toContain(`<path d="M2 2L102 32" fill="none" stroke="#e81123" stroke-width="4"`);
		expect(html).toContain('data-ink=""');
	});
	it("형광펜은 반투명 · 없으면 null", () => {
		expect(inkHtml([{ tool: "hl", color: "#ffe600", w: 18, pts: [[10, 10]] }])).toContain('stroke-opacity="0.45"');
		expect(inkHtml([])).toBeNull();
	});
});

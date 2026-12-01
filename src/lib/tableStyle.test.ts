// 표 스타일 규칙 (tableStyle.ts) — 칸 자리별 서식이 PowerPoint 표 스타일의 겹침 차례대로 나오는지
import { describe, expect, it } from "vitest";
import { TBL_COLORS, TBL_DIRS, TBL_KINDS, TBL_PADS, tblCellStyle, tblRules } from "./tableStyle";

const at = (r: number, c: number, rows = 4, cols = 3) => ({ r, c, r2: r, c2: c, rows, cols });

describe("표 스타일 규칙", () => {
	it("갈래 × 색마다 규칙이 있고, 모르는 이름은 없다", () => {
		for (const k of TBL_KINDS) for (const c of TBL_COLORS) expect(tblRules(`${k}:${c}`)).not.toBeNull();
		expect(tblRules("fancy:accent")).toBeNull();
		expect(tblRules("medium2:c9")).toBeNull();
		// 색을 빼면 강조 색
		expect(tblRules("medium2")).toEqual(tblRules("medium2:accent"));
	});
	it("머리글 행은 줄무늬보다 앞선다 · 줄무늬는 몸 행부터 번갈아", () => {
		const r = tblRules("medium2:c3")!;
		const head = tblCellStyle(r, ["hdr", "brow"], at(0, 0));
		expect(head.background).toBe("var(--c3, var(--accent, #2f6fde))");
		expect(head["font-weight"]).toBe("700");
		const b1 = tblCellStyle(r, ["hdr", "brow"], at(1, 0)), b2 = tblCellStyle(r, ["hdr", "brow"], at(2, 0));
		expect(b1.background).toContain("40%");
		expect(b2.background).toContain("22%");
		// 머리글 행을 끄면 첫 행부터 줄무늬
		expect(tblCellStyle(r, ["brow"], at(0, 0)).background).toContain("40%");
		// 줄무늬를 끄면 몸 행은 모두 같은 칠
		expect(tblCellStyle(r, ["hdr"], at(1, 0)).background).toBe(tblCellStyle(r, ["hdr"], at(2, 0)).background);
	});
	it("요약 행 · 첫째 · 마지막 열", () => {
		const r = tblRules("medium2:accent")!;
		expect(tblCellStyle(r, ["hdr", "tot"], at(3, 1))["border-top"]).toContain("double");
		expect(tblCellStyle(r, ["fcol"], at(2, 0))["font-weight"]).toBe("700");
		expect(tblCellStyle(r, ["lcol"], at(2, 2))["font-weight"]).toBe("700");
		expect(tblCellStyle(r, ["lcol"], at(2, 1))["font-weight"]).toBeUndefined();
		// 머리글 행 하나뿐인 표는 요약 행이 되지 않는다
		expect(tblCellStyle(r, ["hdr", "tot"], at(0, 0, 1)).background).toBe(r.header!.background);
	});
	it("밝게 스타일은 표 맨 위 · 아래 변만 긋는다", () => {
		const r = tblRules("light1:accent")!;
		expect(tblCellStyle(r, [], at(0, 1))["border-top"]).toBe(r.edgeTop);
		expect(tblCellStyle(r, [], at(3, 1))["border-bottom"]).toBe(r.edgeBottom);
		expect(tblCellStyle(r, [], at(1, 1))["border-top"]).toBeUndefined();
	});
	it("셀 여백 · 텍스트 방향 값", () => {
		// PowerPoint 기본 여백 — 위아래 0.13cm · 좌우 0.25cm
		expect(TBL_PADS.normal.map((v) => Math.round(v))).toEqual([5, 9, 5, 9]);
		expect(TBL_DIRS.vert.vert).toBe("vert");
		expect(TBL_DIRS.vert270.css["writing-mode"]).toBe("sideways-lr");
		expect(TBL_DIRS.horz.css["writing-mode"]).toBe("");
	});
});

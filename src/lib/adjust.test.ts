// @vitest-environment happy-dom
// 모양 도형의 조절점 (2026.12.04): rt.js 의 꼭짓점 셈(GEOM) · 조절값 읽기(adjOf) · 손잡이 자리와 값(ADJ_H), PPTX avLst(adjXml), 편집 허용 값
// rt.js 는 슬라이드 창에 끼워 넣는 스크립트라 모듈로 부를 수 없다. 해당 묶음만 소스에서 잘라 돌린다 (freeform.test.ts 와 같다)
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { okRibbonValue, isRibbonAttr } from "./edits";
import { adjXml } from "./exportPptx";

type Pt = [number, number];
type Handle = { at: (w: number, h: number, s: number, a: number[]) => Pt; val: (x: number, y: number, w: number, h: number, s: number) => number; max: (w: number, h: number, s: number) => number };
const src = readFileSync(resolve(__dirname, "../../src-tauri/runtime/rt.js"), "utf8");
const cut = (a: string, b: string) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error(a); return src.slice(i, j); };
const rt = new Function(`${cut("\n\tconst A = (v, max)", "\n\tconst clipOf = ")}${cut("\n\tconst ADJ_H = {", "\n\t// 모서리 둥글기")}; return { GEOM, ADJ, adjOf, geomPts, ADJ_H };`)() as {
	GEOM: Record<string, unknown>;
	ADJ: Record<string, number[]>;
	adjOf: (el: { getAttribute: (k: string) => string | null }, k?: string) => number[];
	geomPts: (k: string, w: number, h: number, a?: number[]) => Pt[];
	ADJ_H: Record<string, Handle[]>;
};
const el = (shape: string, adj: string | null) => ({ getAttribute: (k: string) => (k === "data-shape" ? shape : k === "data-adj" ? adj : null) });

describe("모양 도형 조절값", () => {
	it("기본값이면 조절점이 생기기 전과 같은 꼭짓점이다 (이미 만든 쪽이 그대로 보인다)", () => {
		const w = 200, h = 100, s = 100;
		expect(rt.geomPts("rightArrow", w, h)).toEqual([[0, h / 4], [w - s / 2, h / 4], [w - s / 2, 0], [w, h / 2], [w - s / 2, h], [w - s / 2, (h * 3) / 4], [0, (h * 3) / 4]]);
		expect(rt.geomPts("parallelogram", w, h)).toEqual([[0, h], [s / 4, 0], [w, 0], [w - s / 4, h]]);
		expect(rt.geomPts("triangle", w, h)).toEqual([[w / 2, 0], [w, h], [0, h]]);
		expect(rt.geomPts("chevron", w, h)).toEqual([[0, 0], [w - s / 2, 0], [w, h / 2], [w - s / 2, h], [0, h], [s / 2, h / 2]]);
	});
	it("data-adj 를 읽고, 빠지거나 수가 아닌 값은 기본값으로 채운다", () => {
		expect(rt.adjOf(el("rightArrow", "30000 80000"))).toEqual([30000, 80000]);
		expect(rt.adjOf(el("rightArrow", "30000"))).toEqual([30000, 50000]);
		expect(rt.adjOf(el("triangle", "abc"))).toEqual([50000]);
		expect(rt.adjOf(el("triangle", null))).toEqual([50000]);
	});
	it("조절값이 꼭짓점을 옮긴다: 화살촉 길이는 짧은 변, 몸통은 높이에 대한 비율", () => {
		const p = rt.geomPts("rightArrow", 300, 100, [20000, 100000]);
		expect(p[0]).toEqual([0, 40]);
		expect(p[1]).toEqual([200, 40]);
		// 화살촉이 너비를 넘지 않는다
		expect(rt.geomPts("rightArrow", 300, 100, [50000, 900000])[2]).toEqual([0, 0]);
	});
	it("손잡이를 그 자리에 두면 같은 값이 나온다 (끌 때 값이 튀지 않는다)", () => {
		const sizes: Pt[] = [[200, 100], [100, 240], [150, 150]];
		for (const [k, hs] of Object.entries(rt.ADJ_H)) {
			expect(rt.GEOM[k], k).toBeTruthy();
			for (const [w, h] of sizes) {
				const s = Math.min(w, h);
				hs.forEach((hd, i) => {
					const a = [...rt.ADJ[k]];
					a[i] = Math.round(hd.max(w, h, s) * 0.4);
					const [x, y] = hd.at(w, h, s, a);
					expect(Math.abs(hd.val(x, y, w, h, s) - a[i]), `${k}[${i}] ${w}x${h}`).toBeLessThan(1);
				});
			}
		}
	});
	it("PPTX 에는 하나면 adj, 둘이면 adj1 · adj2 로 나간다", () => {
		expect(adjXml([25000])).toBe(`<a:gd name="adj" fmla="val 25000"/>`);
		expect(adjXml([30000.4, 80000])).toBe(`<a:gd name="adj1" fmla="val 30000"/><a:gd name="adj2" fmla="val 80000"/>`);
	});
	it("data-adj 는 리본 편집으로 쓸 수 있고 수만 받는다", () => {
		expect(isRibbonAttr("data-adj")).toBe(true);
		expect(okRibbonValue("data-adj", "25000")).toBe(true);
		expect(okRibbonValue("data-adj", "50000 70000")).toBe(true);
		// 1920×15 띠 평행 사변형의 끝값 12800000 (100000 × 긴 변 / 짧은 변)
		expect(okRibbonValue("data-adj", "12800000")).toBe(true);
		expect(okRibbonValue("data-adj", "1;x")).toBe(false);
		expect(okRibbonValue("data-adj", null)).toBe(true);
	});
});

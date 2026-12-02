import { describe, expect, it } from "vitest";
import { contrast, familyOf, HARMONIES, hexLch, lchHex, schemeFrom, separation } from "./oklch";

const HEX = /^#[0-9A-F]{6}$/;
// 색조가 고루 퍼진 기준 색 — 「색 제안」이 고정 일곱 색을 내던 때의 것 (2026.12.02 화면에서는 뺐다)
const seeds = ["#1D4ED8", "#0F766E", "#15803D", "#C2410C", "#BE123C", "#6D28D9", "#334155", "#E5482D", "#F5C400", "#00A3E0", "#888888", "#000000", "#FFFFFF"];

describe("oklch 변환", () => {
	it("hex → OKLCH → hex 가 제자리로 돌아온다", () => {
		for (const c of ["#E5482D", "#1D4ED8", "#16181D", "#FFFFFF", "#00A3E0"]) expect(lchHex(hexLch(c))).toBe(c);
	});
	it("sRGB 밖의 색은 채도만 줄여 범위 안에 넣는다", () => {
		const x = lchHex({ l: 0.7, c: 0.4, h: 200 });
		expect(x).toMatch(HEX);
		const y = hexLch(x);
		expect(Math.abs(y.l - 0.7)).toBeLessThan(0.01);
		expect(y.c).toBeLessThan(0.4);
	});
});

describe("색 제안", () => {
	for (const seed of seeds) for (const h of HARMONIES) {
		it(`${seed} ${h}`, () => {
			const s = schemeFrom(seed, h, 4);
			for (const c of [s.ink, s.paper, s.accent, ...s.palette]) expect(c).toMatch(HEX);
			for (const n of [2, 3, 4, 5, 6]) for (const c of schemeFrom(seed, h, n).palette) expect(c, `${n}`).toMatch(HEX);
			expect(contrast(s.ink, s.paper)).toBeGreaterThanOrEqual(7);
			expect(contrast(s.accent, s.paper)).toBeGreaterThanOrEqual(3);
			expect(s.palette.length).toBeGreaterThanOrEqual(3);
			if (h === "mono") {
				// 밝기 순서 = 뜻. 어두운 것부터 차례로
				const ls = s.palette.map((c) => hexLch(c).l);
				for (let i = 1; i < ls.length; i++) expect(ls[i] - ls[i - 1]).toBeGreaterThanOrEqual(0.06);
				for (const n of [5, 6]) { const m = schemeFrom(seed, h, n).palette.map((c) => hexLch(c).l); for (let i = 1; i < m.length; i++) expect(m[i] - m[i - 1]).toBeGreaterThanOrEqual(0.06); }
				return;
			}
			// 이웃한 보조 색끼리 정상 시각으로 확실히 갈린다 (dataviz 검사의 바닥)
			for (const n of [3, 4, 5, 6]) { const p = schemeFrom(seed, h, n).palette; for (let i = 1; i < p.length; i++) expect(separation(p[i - 1], p[i]).n, `${n}`).toBeGreaterThanOrEqual(15); }
			for (const c of s.palette) {
				const x = hexLch(c);
				expect(x.l).toBeGreaterThanOrEqual(0.44);
				expect(x.l).toBeLessThanOrEqual(0.78);
				expect(x.c).toBeGreaterThanOrEqual(0.1);
			}
		});
	}
	it("보조 색 개수를 지금 템플릿 그대로 돌려준다 (적용하면 통째로 갈아 끼운다)", () => {
		for (const seed of seeds) for (const h of HARMONIES) for (const n of [2, 3, 4, 5, 6]) expect(schemeFrom(seed, h, n).palette, `${seed} ${h} ${n}`).toHaveLength(n);
	});
	it("흰색에 가까운 바탕은 그대로 두고, 어두운 바탕은 밝게 만든다", () => {
		expect(schemeFrom("#E5482D", "balanced", 4, "#FFFFFF").paper).toBe("#FFFFFF");
		expect(hexLch(schemeFrom("#E5482D", "balanced", 4, "#111318").paper).l).toBeGreaterThan(0.95);
	});
	it("바탕에서 잘 보이는 강조 색은 그대로 둔다", () => {
		expect(schemeFrom("#1D4ED8", "balanced").accent).toBe("#1D4ED8");
	});
	it("바탕에 묻히는 강조 색은 색조를 두고 어둡게 한다", () => {
		const a = schemeFrom("#F5C400", "balanced").accent;
		expect(a).not.toBe("#F5C400");
		expect(Math.abs(hexLch(a).h - hexLch("#F5C400").h)).toBeLessThan(3);
	});
});

describe("같은 계열 기준 색 (familyOf)", () => {
	it("첫 점은 강조 색 그대로, 나머지는 색조가 20° 안이다", () => {
		for (const seed of ["#1F5BD8", "#D9480F", "#1E7B4F", "#2F4BE0", "#D4AF37", "#E5482D"]) {
			const f = familyOf(seed);
			expect(f[0]).toBe(seed);
			expect(f.length).toBeGreaterThan(3);
			for (const c of f) {
				expect(c).toMatch(HEX);
				const d = Math.abs(((hexLch(c).h - hexLch(seed).h + 540) % 360) - 180);
				expect(d, `${seed} ${c}`).toBeLessThan(20);
			}
		}
	});
});

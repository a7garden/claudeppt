import { describe, expect, it } from "vitest";
import { contrast } from "./oklch";
import { presets } from "./presets";
import { BASIC, normalizeTemplate } from "./settings";

describe("샘플 템플릿", () => {
	it("두 말 모두 이름 · 지침이 있고 id 가 겹치지 않는다", () => {
		for (const lang of ["ko", "en"] as const) {
			const ps = presets(lang);
			expect(ps.length).toBeGreaterThan(0);
			expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
			for (const p of ps) {
				expect(p.id).toMatch(/^rec-/);
				expect(p.id).not.toBe(BASIC.id);
				expect(p.name.trim()).not.toBe("");
				expect(p.guide.trim()).not.toBe("");
			}
		}
	});
	it("설정에 들일 때 고쳐지는 칸이 없다 — 빠지거나 틀린 값이 없다", () => {
		for (const p of presets("ko")) expect(normalizeTemplate(p)).toEqual(p);
	});
	it("바탕 위 글자는 7:1, 강조색은 3:1 을 넘는다 (점검이 낮은 대비를 걸러 낸다)", () => {
		for (const p of presets("ko")) {
			expect(contrast(p.ink, p.paper), p.id).toBeGreaterThanOrEqual(7);
			expect(contrast(p.accent, p.paper), p.id).toBeGreaterThanOrEqual(3);
		}
	});
	it("화면 글에 긴 대시를 쓰지 않는다", () => {
		for (const lang of ["ko", "en"] as const) for (const p of presets(lang)) expect(p.name + p.guide).not.toContain("—");
	});
});

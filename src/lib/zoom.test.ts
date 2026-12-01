// @vitest-environment happy-dom
// 확대/축소 — 미리 보기 자리 · 돌아올 쪽 · 요약의 구역 (2026.12.01)
import { describe, expect, it } from "vitest";
import type { Deck } from "./deck";
import { summarySections, zoomGrid, zoomHtml, zoomUntil } from "./zoom";

const deck = (sections?: Deck["sections"]): Deck => ({
	format: "claudeppt/1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css", created: "",
	slides: [{ id: "a", file: "a", title: "표지" }, { id: "b", file: "b", title: "시장" }, { id: "c", file: "c", title: "근거", skip: true }, { id: "d", file: "d", title: "결론" }],
	sections,
} as Deck);

describe("확대/축소", () => {
	it("미리 보기 자리 — 한 줄에 4개까지, 쪽 안 가운데", () => {
		const r = zoomGrid(5, 1280, 720, 170);
		expect(r.length).toBe(5);
		expect(new Set(r.slice(0, 4).map((x) => x.y)).size).toBe(1);
		expect(r[4].y).toBeGreaterThan(r[0].y);
		for (const x of r) { expect(x.x).toBeGreaterThanOrEqual(0); expect(x.x + x.w).toBeLessThanOrEqual(1280); expect(x.y + x.h).toBeLessThanOrEqual(720); expect(Math.round((x.w * 720) / 1280)).toBe(x.h); }
		// 하나면 가운데
		const [one] = zoomGrid(1, 1280, 720);
		expect(Math.abs(one.x + one.w / 2 - 640)).toBeLessThanOrEqual(1);
	});
	it("돌아올 쪽 — 슬라이드는 그 쪽, 구역은 그 구역의 마지막 보이는 쪽", () => {
		const d = deck([{ name: "앞", start: "a" }, { name: "본론", start: "b" }]);
		expect(zoomUntil("slide", 1, d.slides, d.sections)).toBe(1);
		// 본론 = b c d, c 는 숨김 — 마지막 보이는 쪽은 d
		expect(zoomUntil("section", 1, d.slides, d.sections)).toBe(3);
		const d2 = deck([{ name: "앞", start: "a" }, { name: "가운데", start: "b" }, { name: "끝", start: "d" }]);
		// 가운데 = b c(숨김) — 마지막 보이는 쪽은 b
		expect(zoomUntil("section", 1, d2.slides, d2.sections)).toBe(1);
	});
	it("요약 — 고른 쪽이 구역의 시작이 되고, 첫 쪽에서 시작하는 구역이 없으면 기본 구역", () => {
		const s = summarySections(deck(), ["b", "d"]);
		expect(s.map((x) => x.start)).toEqual(["a", "b", "d"]);
		expect(s.find((x) => x.start === "b")?.name).toBe("시장");
		const kept = summarySections(deck([{ name: "앞", start: "a" }, { name: "본론", start: "b" }]), ["b"]);
		expect(kept).toEqual([{ name: "앞", start: "a" }, { name: "본론", start: "b" }]);
	});
	it("그림 HTML — 링크 · 대체 텍스트 · 자리", () => {
		const h = zoomHtml("section", "b", `"시장" <요약>`, { x: 10, y: 20, w: 320, h: 180 });
		expect(h).toContain(`data-zoom="section" data-link="#slide:b" src="../assets/zoom/b.png"`);
		expect(h).toContain(`alt="&quot;시장&quot; &lt;요약>"`);
		expect(h).toContain("left:10px;top:20px;width:320px;height:180px");
	});
});

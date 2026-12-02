// @vitest-environment happy-dom
// 만들 방향 (2026.12.02) — 덱 메뉴 「웹 표현 우선」이 Claude 규칙에 실리는가
import { describe, expect, it } from "vitest";
import { targetRules } from "./prompt";

describe("만들 방향", () => {
	it("웹 표현 우선일 때만 규칙을 붙인다", () => {
		const deck = { title: "t", size: { w: 1280, h: 720 }, slides: [], theme: "theme.css", format: "claudeppt/1", created: "" } as any;
		expect(targetRules(deck)).toBe("");
		const web = targetRules({ ...deck, target: "web" });
		expect(web).toContain("Output target of this deck: web");
		expect(web).toContain("live elements");
	});
});

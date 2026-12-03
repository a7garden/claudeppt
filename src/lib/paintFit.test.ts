// 선택 영역 색의 테마 맞춤 — 점검과 같은 기준으로 테마 밖 색을 가리고, 모양을 지키는 제안을 낸다 (npm test)
import { describe, expect, it } from "vitest";
import { fitTheme } from "./paintFit";

const theme = { "--ink": "1D2433", "--paper": "FFFFFF", "--accent": "E5482D", "--muted": "777C85", "--c1": "2B6CB0" };

describe("fitTheme", () => {
	it("테마 색 그대로 · 그 근처는 테마 안이다", () => {
		expect(fitTheme("E5482D", theme)).toMatchObject({ themed: true, to: "var(--accent)" });
		expect(fitTheme("E6492E", theme)).toMatchObject({ themed: true, v: "--accent" });
	});
	it("강조를 옅게 한 색은 테마 안이고, 그 몫으로 이름 붙는다", () => {
		// E5482D 의 12% + 흰 바탕
		const f = fitTheme("FCE9E6", theme)!;
		expect(f.themed).toBe(true);
		expect(f.v).toBe("--accent");
		expect(f.to).toMatch(/^color-mix\(in srgb, var\(--accent\) 1\d%, (var\(--paper\)|white)\)$/);
	});
	it("조금 벗어난 옅은 색은 테마 밖이고, 같은 계열의 옅은 테마 색을 제안한다", () => {
		const f = fitTheme("FDE8E4", theme)!;
		expect(f.v).toBe("--accent");
		expect(f.to).toContain("color-mix");
	});
	it("옅은 회색 카드 바탕은 흰색이 아니라 글자 색을 옅게 한 것으로", () => {
		const f = fitTheme("F3F4F6", theme)!;
		expect(f.v).toBe("--ink");
		expect(f.pct).toBeGreaterThan(0);
	});
	it("색상이 아주 다르면(초록 아이콘 ↔ 빨간 강조 · 파란 보조) 제안하지 않는다", () => {
		expect(fitTheme("2DA44E", theme)).toBeNull();
	});
	it("보조 색과 비슷한 파랑은 보조 색으로", () => {
		expect(fitTheme("2D6BE5", theme)?.v).toBe("--c1");
	});
});

import { describe, expect, it } from "vitest";
import { isSnowSeason } from "./Snow";

// 2026.12.03 : 처음 화면 눈은 12월 한 달만
describe("isSnowSeason", () => {
	it("12월 1일 · 31일은 눈", () => {
		expect(isSnowSeason(new Date(2026, 11, 1))).toBe(true);
		expect(isSnowSeason(new Date(2026, 11, 31, 23, 59))).toBe(true);
	});
	it("11월 · 1월은 아니다", () => {
		expect(isSnowSeason(new Date(2026, 10, 30))).toBe(false);
		expect(isSnowSeason(new Date(2027, 0, 1))).toBe(false);
	});
});

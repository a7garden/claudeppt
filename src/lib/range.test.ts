import { describe, expect, it } from "vitest";
import { parseRange, rangeText } from "./range";

describe("점검 범위 글", () => {
	it("범위와 낱장을 함께 읽는다", () => {
		expect(parseRange("3-6, 11", 12)).toEqual([3, 4, 5, 6, 11]);
		expect(parseRange(" 2 ~ 4 ,4,1 ", 12)).toEqual([1, 2, 3, 4]);
	});
	it("프레젠테이션 밖 번호 · 거꾸로 범위 · 빈 글 · 다른 글자는 받지 않는다", () => {
		expect(parseRange("3-20", 12)).toBeNull();
		expect(parseRange("0", 12)).toBeNull();
		expect(parseRange("8-3", 12)).toBeNull();
		expect(parseRange("", 12)).toBeNull();
		expect(parseRange("3쪽", 12)).toBeNull();
	});
	it("이어진 번호는 범위로 줄여 쓴다", () => {
		expect(rangeText([11, 3, 4, 5, 6])).toBe("3-6, 11");
		expect(rangeText([2])).toBe("2");
	});
});

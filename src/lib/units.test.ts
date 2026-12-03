import { describe, expect, it } from "vitest";
import { parseLen } from "./units";

describe("parseLen — 길이 칸의 글을 cm 로", () => {
	it("단위가 없으면 cm", () => {
		expect(parseLen("3.5")).toBe(3.5);
		expect(parseLen(" 3,5 ")).toBe(3.5);
		expect(parseLen("-2")).toBe(-2);
		expect(parseLen(".5")).toBe(0.5);
	});
	it("붙인 단위로 읽는다", () => {
		expect(parseLen("3.5 cm")).toBe(3.5);
		expect(parseLen("50mm")).toBeCloseTo(5);
		expect(parseLen("1in")).toBeCloseTo(2.54);
		expect(parseLen('1"')).toBeCloseTo(2.54);
		expect(parseLen("72pt")).toBeCloseTo(2.54);
		expect(parseLen("96PX")).toBeCloseTo(2.54);
	});
	it("숫자가 아니거나 모르는 단위면 null", () => {
		expect(parseLen("")).toBeNull();
		expect(parseLen("abc")).toBeNull();
		expect(parseLen("3 km")).toBeNull();
	});
});

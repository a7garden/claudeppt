// 잉크를 수식으로 — Claude 답 읽기 (inkMath.ts parseLatex)
import { describe, expect, it } from "vitest";
import { parseLatex } from "./inkMath";
import { parse, toMathML } from "./math";

describe("Claude 답 읽기", () => {
	it("앞뒤 글이 붙어도 JSON 의 latex 만 읽는다", () => {
		expect(parseLatex('읽었습니다.\n{"latex":"\\\\frac{a}{b}+c^{2}"}')).toBe("\\frac{a}{b}+c^{2}");
	});
	it("감싼 $ · 줄바꿈을 걷어 한 줄로", () => {
		expect(parseLatex('{"latex":"$$x^2\\n+1$$"}')).toBe("x^2 +1");
		expect(parseLatex('{"latex":"\\\\[ y=mx+b \\\\]"}')).toBe("y=mx+b");
	});
	it("수식이 없으면 빈 글", () => {
		expect(parseLatex('{"latex":""}')).toBe("");
	});
	it("꼴이 틀리면 버린다", () => {
		expect(() => parseLatex("x^2+1")).toThrow();
		expect(() => parseLatex('{"tex":"x"}')).toThrow();
	});
	it("읽은 식은 수식 상자가 그대로 그린다", () => {
		expect(toMathML(parse(parseLatex('{"latex":"\\\\sqrt{x}"}')))).toContain("<msqrt>");
	});
});

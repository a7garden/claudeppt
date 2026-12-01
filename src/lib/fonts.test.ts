import { describe, expect, it } from "vitest";
import { replaceFontNames, swapFontName } from "./fonts";

// 대체 글꼴로 바꿀 때 font-family · --font 값 안의 이름 전체만 바꾼다 — 다른 글자나 이름 일부는 건드리지 않는다
describe("replaceFontNames", () => {
	const map = { "Rix모던고딕 B": "Pretendard SemiBold" };

	it("따옴표 · &quot; · 따옴표 없는 이름을 모두 바꾼다", () => {
		expect(replaceFontNames(`<p style="font-family:&quot;Rix모던고딕 B&quot;,var(--font)">Rix모던고딕 B</p>`, map))
			.toBe(`<p style="font-family:&quot;Pretendard SemiBold&quot;,var(--font)">Rix모던고딕 B</p>`);
		expect(replaceFontNames(`.a { font-family: 'Rix모던고딕 B', sans-serif; }`, map)).toBe(`.a { font-family: 'Pretendard SemiBold', sans-serif; }`);
		expect(replaceFontNames(`<span style="font-family:Rix모던고딕 B,var(--font)">`, map)).toBe(`<span style="font-family:Pretendard SemiBold,var(--font)">`);
		expect(replaceFontNames(`:root { --font: "Rix모던고딕 B"; --font-head: var(--font); }`, map)).toBe(`:root { --font: "Pretendard SemiBold"; --font-head: var(--font); }`);
	});

	it("이름 일부만 같은 글꼴은 그대로 둔다", () => {
		expect(swapFontName(`"Rix모던고딕 Bold", serif`, "Rix모던고딕 B", "X")).toBe(`"Rix모던고딕 Bold", serif`);
		expect(swapFontName(`"New Rix모던고딕 B"`, "Rix모던고딕 B", "X")).toBe(`"New Rix모던고딕 B"`);
	});
});

// 글꼴 바꾸기 (fontReplace.ts)
import { describe, expect, it } from "vitest";
import { fontsIn, replaceFont } from "./fontReplace";

const CSS = `:root { --font: "Pretendard", sans-serif; --head-font: 'Noto Serif KR', serif; }
.slide { font: 600 28px/1.3 var(--font); }
.t-body { font-family: Pretendard, "맑은 고딕", sans-serif !important; }`;
const HTML = `<p style="font-family:&quot;맑은 고딕&quot;, sans-serif">Pretendard 라는 글꼴</p><h1 style="font: 700 40px 'Noto Serif KR'">t</h1>`;

describe("글꼴 바꾸기", () => {
	it("프레젠테이션이 쓰는 글꼴을 센다 — 일반 이름 · 변수는 뺀다", () => {
		expect([...fontsIn([CSS, HTML])]).toEqual([["Pretendard", 2], ["Noto Serif KR", 2], ["맑은 고딕", 2]]);
	});
	it("선언 안의 이름만 바꾸고 따옴표 꼴을 지킨다", () => {
		const css = replaceFont(CSS, "pretendard", "Nanum Gothic");
		expect(css).toContain(`--font: "Nanum Gothic", sans-serif;`);
		expect(css).toContain(`font-family: 'Nanum Gothic', "맑은 고딕", sans-serif !important;`);
		const html = replaceFont(HTML, "맑은 고딕", "Pretendard");
		expect(html).toContain(`font-family:&quot;Pretendard&quot;, sans-serif`);
		// 본문 글의 같은 낱말은 그대로
		expect(replaceFont(HTML, "Pretendard", "X")).toContain("Pretendard 라는 글꼴");
	});
	it("font 줄임은 크기 뒤의 글꼴 목록만", () => {
		expect(replaceFont(HTML, "Noto Serif KR", "Gowun Batang")).toContain(`font: 700 40px 'Gowun Batang'`);
		expect(replaceFont("a { font: 12px Arial }", "12px", "X")).toBe("a { font: 12px Arial }");
	});
});

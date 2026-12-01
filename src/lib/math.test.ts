// @vitest-environment happy-dom
// 수식 — 한 줄 식 → 나무 → MathML(쪽) · OMML(PPTX)
import { describe, expect, it } from "vitest";
import { parse, TEMPLATES, toMathML, toOMML } from "./math";

const mml = (s: string) => toMathML(parse(s));
const omml = (s: string) => toOMML(parse(s), "");
/** 잘 짜인 XML 인가 — 이름공간을 붙여 읽어 본다 */
const wellFormed = (x: string, ns: string) => new DOMParser().parseFromString(x.replace(/^<(\w+(:\w+)?)/, `<$1 ${ns}`), "application/xml").getElementsByTagName("parsererror").length === 0;

describe("읽기", () => {
	it("분수 · 첨자 · 근호", () => {
		expect(mml("\\frac{a+1}{2}")).toBe(`<math display="block"><mfrac><mrow><mi>a</mi><mo>+</mo><mn>1</mn></mrow><mn>2</mn></mfrac></math>`);
		expect(mml("x_i^2")).toBe(`<math display="block"><msubsup><mi>x</mi><mi>i</mi><mn>2</mn></msubsup></math>`);
		expect(mml("\\sqrt[3]{x}")).toBe(`<math display="block"><mroot><mi>x</mi><mn>3</mn></mroot></math>`);
	});
	it("합 · 적분은 뒤 끝까지가 몸통", () => {
		const t = parse("\\sum_{i=1}^{n} a_i + 1") as any;
		expect(t.t).toBe("nary");
		expect(t.body.items.length).toBe(3);
		expect(mml("\\int_0^1 x\\,dx")).toContain("<msubsup><mo largeop=\"true\" movablelimits=\"false\">∫</mo><mn>0</mn><mn>1</mn></msubsup>");
	});
	it("행렬 · 괄호 · 글 · 그리스 글자 · 빼기", () => {
		expect(mml("\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}")).toContain("<mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable>");
		expect(mml("\\left( x \\right)")).toBe(`<math display="block"><mrow><mo fence="true">(</mo><mi>x</mi><mo fence="true">)</mo></mrow></math>`);
		expect(mml("\\text{넓이 } = \\pi r^2")).toContain("<mtext>넓이 </mtext>");
		expect(mml("a-b")).toContain("<mo>−</mo>");
	});
	it("모르는 명령 · 닫지 않은 식도 그린다", () => {
		expect(mml("\\foo x")).toContain("<mtext>\\foo</mtext>");
		expect(() => mml("\\frac{a")).not.toThrow();
		expect(() => mml("x^")).not.toThrow();
	});
});

describe("OMML", () => {
	it("PowerPoint 수식 요소", () => {
		expect(omml("\\frac{a}{b}")).toBe(`<m:oMath><m:f><m:num><m:r><m:t>a</m:t></m:r></m:num><m:den><m:r><m:t>b</m:t></m:r></m:den></m:f></m:oMath>`);
		expect(omml("\\sqrt{x}")).toContain(`<m:degHide m:val="1"/>`);
		expect(omml("\\sum_{i=1}^n i")).toContain(`<m:chr m:val="∑"/><m:limLoc m:val="undOvr"/>`);
		expect(omml("\\int x")).toContain(`<m:subHide m:val="1"/><m:supHide m:val="1"/>`);
		expect(omml("\\lim_{x\\to0} f")).toContain("<m:limLow>");
	});
	it("틀 단추마다 잘 짜인 XML", () => {
		const M = `xmlns="http://www.w3.org/1998/Math/MathML"`, O = `xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"`;
		for (const x of TEMPLATES) {
			expect(wellFormed(mml(x.src), M), x.src).toBe(true);
			expect(wellFormed(omml(x.src), O), x.src).toBe(true);
		}
	});
});

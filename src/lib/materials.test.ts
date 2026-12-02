import { describe, expect, it } from "vitest";
import { isPdf, isPdfText, materialOf, materialsOf } from "./materials";
import { joinPage } from "./pdfText";

const A = ".claudeppt/attach/";

describe("자료함", () => {
	it("PDF 와 그 글자만 짝을 한 자료로 본다", () => {
		expect(isPdf(A + "x-보고서.pdf")).toBe(true);
		expect(isPdfText(A + "x-보고서.pdf.txt")).toBe(true);
		expect(isPdfText(A + "x-메모.txt")).toBe(false);
		expect(materialOf(A + "x-보고서.pdf.txt")).toBe(A + "x-보고서.pdf");
		expect(materialOf(A + "x-메모.txt")).toBe(A + "x-메모.txt");
	});
	it("첨부 폴더의 파일을 자료로, 앱이 만든 그림은 빼고 PDF 와 글자만 짝은 하나로 묶는다", () => {
		const list = materialsOf([["a.pdf", 900, 1], ["a.pdf.txt", 30, 2], ["b.png", 10, 5], ["marks-s1-x.png", 1, 9], ["sketch-y.png", 1, 9]], []);
		expect(list.map((x) => [x.key, x.last, x.n, x.size])).toEqual([[A + "b.png", A + "b.png", 0, 10], [A + "a.pdf", A + "a.pdf", 0, 900]]);
	});
	it("지난 요청에서 보낸 횟수를 세고, 마지막에 보낸 꼴 · 때를 남긴다 (요청 차례가 섞여도)", () => {
		const list = materialsOf([["a.pdf", 900, 1], ["a.pdf.txt", 30, 2], ["b.png", 10, 5]], [
			{ at: 30, attach: [A + "a.pdf.txt"] },
			{ at: 10, attach: [A + "a.pdf", A + "b.png"] },
			{ at: 20 },
			{ at: 40, attach: [A + "gone.pdf"] },
		]);
		expect(list.map((x) => [x.key, x.last, x.n, x.at])).toEqual([[A + "a.pdf", A + "a.pdf.txt", 2, 30], [A + "b.png", A + "b.png", 1, 10]]);
	});
	it("PDF 가 지워지고 글자만 짝이 남았으면 그 짝이 자료다", () => {
		expect(materialsOf([["c.pdf.txt", 5, 1]], []).map((x) => x.key)).toEqual([A + "c.pdf.txt"]);
	});
});

describe("PDF 글자 잇기", () => {
	it("줄 끝(hasEOL)에서 끊고, 빈 줄과 바로 앞 줄과 같은 줄(겹쳐 그린 글)은 뺀다", () => {
		const s = joinPage([
			{ str: "resume", hasEOL: true }, { str: "resume", hasEOL: true },
			{ str: "About ", hasEOL: false }, { str: "Me", hasEOL: true },
			{ str: "  ", hasEOL: true }, { str: "끝", hasEOL: false },
		]);
		expect(s).toBe("resume\nAbout Me\n끝");
	});
});

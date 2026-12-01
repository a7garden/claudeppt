// @vitest-environment happy-dom
// 쪽 그림 PDF (pdf.ts imagePdf) — 리더가 xref 로 객체를 찾으므로 자리 수가 정확해야 열린다
import { describe, expect, it } from "vitest";
import { imagePdf } from "./pdf";

const latin = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

describe("쪽 그림 PDF", () => {
	const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
	const out = imagePdf([{ jpeg, w: 2560, h: 1440 }, { jpeg, w: 2560, h: 1440 }], 960, 540, "발표 자료");
	const s = latin(out);

	it("xref 의 자리마다 그 번호의 객체가 있다", () => {
		const at = +/startxref\n(\d+)/.exec(s)![1];
		expect(s.slice(at, at + 4)).toBe("xref");
		const rows = s.slice(at).split("\n").slice(3).filter((l) => / n $/.test(l));
		expect(rows.length).toBe(9);
		rows.forEach((r, i) => expect(s.slice(+r.slice(0, 10)).startsWith(`${i + 1} 0 obj`)).toBe(true));
	});
	it("쪽 수 · 쪽 크기(pt) · 그림 크기", () => {
		expect(s).toContain("/Count 2");
		expect(s.match(/\/MediaBox \[0 0 960 540\]/g)?.length).toBe(2);
		expect(s).toContain("/Width 2560 /Height 1440");
		expect(s).toContain(`/Length ${jpeg.length} >>`);
	});
	it("한글 제목은 UTF-16BE", () => {
		expect(s).toContain("/Title <FEFFbc1cd45c0020c790b8cc>");
	});
});

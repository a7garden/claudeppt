// @vitest-environment happy-dom
// Decko 가 내보낸 HTML 을 다시 가져오기 (flows.ts parseDeckoHtml) — 내보낸 꼴(exportHtml.ts viewerHtml)에서 쪽 문서를 그대로 되찾는가
import { describe, expect, it } from "vitest";
import { viewerHtml, withSlideKeys } from "./exportHtml";
import { importKindOf, parseDeckoHtml } from "./flows";
import { parseSuggestion } from "./suggest";

describe("parseDeckoHtml", () => {
	const page = `<!doctype html><html><head><style>.a{background:url(__DECKOR0__)}</style></head><body><section class="slide"><h1>제목 </script> 아님</h1><img src="__DECKOR1__"></section></body></html>`;
	const html = viewerHtml("보고 <1차> & 정리", { w: 1920, h: 1080 }, [
		{ title: "표지", html: withSlideKeys(page), notes: "인사", tr: { kind: "fade", dur: 0.7 } },
		{ title: "", html: withSlideKeys("<html><body><p>둘</p></body></html>") },
	], ["data:image/png;base64,AAA", "data:image/jpeg;base64,BBB"]);

	it("쪽 · 크기 · 제목 · 노트 · 전환을 되찾고 자리표를 자원으로 되돌린다", () => {
		const r = parseDeckoHtml(html)!;
		expect(r.title).toBe("보고 <1차> & 정리");
		expect(r.size).toEqual({ w: 1920, h: 1080 });
		expect(r.slides).toHaveLength(2);
		expect(r.slides[0].title).toBe("표지");
		expect(r.slides[0].notes).toBe("인사");
		expect(r.slides[0].tr).toEqual({ kind: "fade", dur: 0.7 });
		expect(r.slides[0].html).toContain("url(data:image/png;base64,AAA)");
		expect(r.slides[0].html).toContain('src="data:image/jpeg;base64,BBB"');
		expect(r.slides[0].html).not.toContain("__DECKOR");
	});

	it("내보낼 때 단 쪽 넘김 스크립트를 뗀다", () => {
		const r = parseDeckoHtml(html)!;
		for (const s of r.slides) {
			expect(s.html).not.toContain("deckoKey");
			expect(s.html).toMatch(/<\/body>/);
		}
	});

	it("다른 HTML 은 null — 엔진이 다시 짓는 길로 간다", () => {
		expect(parseDeckoHtml("<!doctype html><html><body><section>a</section></body></html>")).toBeNull();
		expect(parseDeckoHtml('<meta name="generator" content="Decko"><p>깨진 파일</p>')).toBeNull();
	});
});

describe("importKindOf", () => {
	it("확장자로 갈래를 고른다", () => {
		expect(importKindOf("C:\\a\\b.PPTX")).toBe("pptx");
		expect(importKindOf("a.pdf")).toBe("pdf");
		expect(importKindOf("a.htm")).toBe("html");
		expect(importKindOf("a.hwpx")).toBe("doc");
		expect(importKindOf("a.decko")).toBe("decko");
		expect(importKindOf("a.deckob")).toBeNull();
		expect(importKindOf("a.xlsx")).toBeNull();
	});
});

describe("parseSuggestion", () => {
	it("이름은 한 줄로 다듬고 설명은 「- 」 줄 넷까지", () => {
		const r = parseSuggestion('말 앞 {"name":"「1차 보고용」","notes":"표지 정리\\n- 예산 표 추가\\n* 목차 순서 변경\\n- 넷\\n- 다섯"} 말 뒤');
		expect(r.name).toBe("1차 보고용");
		expect(r.notes.split("\n")).toEqual(["- 표지 정리", "- 예산 표 추가", "- 목차 순서 변경", "- 넷"]);
	});
	it("꼴이 틀리면 버린다", () => {
		expect(() => parseSuggestion("모르겠습니다")).toThrow();
		expect(() => parseSuggestion('{"name":""}')).toThrow();
	});
});

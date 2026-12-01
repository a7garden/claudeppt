// @vitest-environment happy-dom
// 슬라이드 레이아웃 — 틀 HTML · 다른 틀로 바꿀 때 개체 틀 내용 옮기기
import { describe, expect, it } from "vitest";
import { layoutHtml, LAYOUTS, relayout } from "./layouts";

const prompt = (n: string) => `안내 ${n}`;
const page = (section: string) => `<!doctype html>\n<html><head></head><body>${section}</body></html>`;
const phs = (html: string) => [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("[data-ph]")].map((e) => [e.getAttribute("data-ph"), e.innerHTML]);

describe("틀 HTML", () => {
	it("아홉 틀 · 빈 개체 틀 · 안내 글은 속성에만", () => {
		expect(LAYOUTS.map((l) => l.id)).toEqual(["title", "titleContent", "twoContent", "section", "titleOnly", "blank", "comparison", "captionContent", "captionPicture"]);
		expect(phs(layoutHtml("comparison", prompt)).map((x) => x[0])).toEqual(["title", "leftHead", "left", "rightHead", "right"]);
		expect(phs(layoutHtml("captionPicture", prompt)).map((x) => x[0])).toEqual(["title", "picture", "caption"]);
		const h = layoutHtml("twoContent", prompt);
		expect(h).toContain(`data-layout="twoContent"`);
		expect(phs(h)).toEqual([["title", ""], ["left", ""], ["right", ""]]);
		expect(h).toContain(`data-ph-text="안내 title"`);
		expect(layoutHtml("blank", prompt)).toBe(`<section class="slide" data-layout="blank">\n\n</section>`);
	});
	it("템플릿이 준 틀 HTML 이 있으면 그것", () => {
		expect(layoutHtml("title", prompt, { title: "<section class=\"slide\" data-layout=\"title\">회사 표지</section>" })).toContain("회사 표지");
	});
});

describe("다른 틀로", () => {
	it("이름이 맞는 개체 틀로 옮기고, 개체 틀이 아닌 요소는 그대로 둔다", () => {
		const src = page(layoutHtml("titleContent", prompt)
			.replace(/(data-ph="title"[^>]*>)/, "$1분기 실적").replace(/(data-ph="body"[^>]*>)/, "$1<p>매출 12% 늘었다</p>")
			.replace("</section>", `<img src="a.png" style="position:absolute">\n</section>`));
		const out = relayout(src, "twoContent", prompt)!;
		expect(out).toContain(`data-layout="twoContent"`);
		expect(phs(out)).toEqual([["title", "분기 실적"], ["left", "<p>매출 12% 늘었다</p>"], ["right", ""]]);
		expect(out).toContain(`<img src="a.png"`);
	});
	it("옮길 곳이 없으면 null (Claude 에게 맡긴다) · 틀로 만든 쪽이 아니어도 null", () => {
		const two = page(layoutHtml("twoContent", prompt).replace(/(data-ph="left"[^>]*>)/, "$1왼쪽").replace(/(data-ph="right"[^>]*>)/, "$1오른쪽"));
		expect(relayout(two, "titleOnly", prompt)).toBeNull();
		expect(relayout(page(`<section class="slide"><h1>자유 배치</h1></section>`), "titleContent", prompt)).toBeNull();
	});
	it("같은 틀로 — 다시 설정: 개체 틀의 자리 · 서식을 틀대로, 내용 · 다른 요소는 그대로", () => {
		const moved = page(layoutHtml("titleContent", prompt).replace(/(data-ph="title"[^>]*style=")[^"]*"/, '$1position:absolute;left:30%;top:40%;color:red">분기 실적<x"').replace('분기 실적<x">', "")
			.replace("</section>", `<img src="a.png">
</section>`));
		const out = relayout(moved, "titleContent", prompt)!;
		expect(out).toContain("left:6%;top:6%");
		expect(out).not.toContain("color:red");
		expect(out).toContain(`<img src="a.png">`);
	});
	it("비교 · 캡션 있는 틀로 — 비슷한 자리로 옮긴다", () => {
		const two = page(layoutHtml("twoContent", prompt).replace(/(data-ph="left"[^>]*>)/, "$1왼쪽").replace(/(data-ph="right"[^>]*>)/, "$1오른쪽"));
		expect(phs(relayout(two, "comparison", prompt)!).filter((x) => x[1])).toEqual([["left", "왼쪽"], ["right", "오른쪽"]]);
		const cap = page(layoutHtml("titleContent", prompt).replace(/(data-ph="body"[^>]*>)/, "$1본문"));
		expect(phs(relayout(cap, "captionPicture", prompt)!).filter((x) => x[1])).toEqual([["picture", "본문"]]);
	});
	it("빈 개체 틀은 옮길 것이 없으니 어느 틀로도 바뀐다", () => {
		expect(relayout(page(layoutHtml("twoContent", prompt)), "blank", prompt)).toContain(`data-layout="blank"`);
	});
});

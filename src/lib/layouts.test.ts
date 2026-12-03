// @vitest-environment happy-dom
// 슬라이드 레이아웃 — 틀 HTML · 다른 틀로 바꿀 때 개체 틀 내용 옮기기
import { describe, expect, it } from "vitest";
import { type DeckLayout, duplicateLayout, insertLayout, isBuiltIn, layoutFile, layoutHtml, type LayoutId, layoutLabel, layoutList, LAYOUTS, materialize, newPlaceholder, phsOf, relayout, removeLayout, renameLayout, sectionOf, withLayoutId } from "./layouts";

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

describe("프레젠테이션 레이아웃 (마스터 보기)", () => {
	const pg = (section: string) => `<!doctype html>\n<html><head></head><body>\n${section}\n</body></html>\n`;
	const base = layoutList({});
	const read = async (l: DeckLayout) => layoutHtml(l.id as LayoutId, prompt);
	it("목록이 없으면 기본 아홉 틀 · 이름은 고친 이름 먼저", () => {
		expect(base.map((l) => l.id)).toEqual(LAYOUTS.map((l) => l.id));
		expect(layoutLabel({ id: "title" }, (id) => `기본 ${id}`)).toBe("기본 title");
		expect(layoutLabel({ id: "title", name: "회사 표지" }, (id) => id)).toBe("회사 표지");
		expect(isBuiltIn("Labc")).toBe(false);
	});
	it("레이아웃 삽입 — 고른 틀 바로 다음 · 제목 개체 틀 하나 · 파일로", () => {
		const e = insertLayout(base, "titleContent", "사용자 지정 레이아웃", pg, prompt);
		expect(e.layouts.map((l) => l.id).slice(0, 3)).toEqual(["title", "titleContent", e.id]);
		expect(e.layouts[2]).toEqual({ id: e.id, name: "사용자 지정 레이아웃", file: layoutFile(e.id) });
		expect(e.files[0].file).toBe(`layouts/${e.id}.html`);
		expect(phs(e.files[0].text)).toEqual([["title", ""]]);
		expect(e.files[0].text).toContain(`data-layout="${e.id}"`);
	});
	it("복제 — 같은 개체 틀 · 새 id · 「1_이름」, 겹치면 「2_이름」", async () => {
		const e = await duplicateLayout(base, "twoContent", "콘텐츠 2개", read, pg);
		expect(e.layouts[3]).toMatchObject({ id: e.id, name: "1_콘텐츠 2개" });
		expect(phs(e.files[0].text).map((x) => x[0])).toEqual(["title", "left", "right"]);
		expect(e.files[0].text).toContain(`data-layout="${e.id}"`);
		expect(e.files[0].text).not.toContain(`data-layout="twoContent"`);
		const again = await duplicateLayout(e.layouts, "twoContent", "콘텐츠 2개", read, pg);
		expect(again.layouts.find((l) => l.id === again.id)?.name).toBe("2_콘텐츠 2개");
	});
	it("이름 바꾸기 · 지우기 (쓰는 쪽이 있거나 마지막 하나면 null)", () => {
		expect(renameLayout(base, "title", " 표지 ").find((l) => l.id === "title")?.name).toBe("표지");
		expect(renameLayout(base, "title", "").find((l) => l.id === "title")?.name).toBeUndefined();
		expect(removeLayout(base, "section", new Set(["title"]))?.map((l) => l.id)).not.toContain("section");
		expect(removeLayout(base, "title", new Set(["title"]))).toBeNull();
		expect(removeLayout([{ id: "title" }], "title", new Set())).toBeNull();
	});
	it("기본 틀을 파일로 떼어 낸다 — 한 번만", async () => {
		const e = await materialize(base, "titleOnly", read, pg);
		expect(e.layouts.find((l) => l.id === "titleOnly")?.file).toBe("layouts/titleOnly.html");
		expect(e.files).toHaveLength(1);
		expect((await materialize(e.layouts, "titleOnly", read, pg)).files).toHaveLength(0);
	});
	it("개체 틀 삽입 — 갈래 이름, 겹치면 번호 · 자리는 %", () => {
		const sec = layoutHtml("titleContent", prompt);
		const body = newPlaceholder(sec, "body", prompt);
		expect(body).toContain(`data-ph="body2"`);
		expect(newPlaceholder(sec, "picture", prompt)).toContain(`data-ph="picture"`);
		expect(phsOf(sec.replace("</section>", body + "</section>")).map((p) => p.name)).toEqual(["title", "body", "body2"]);
		expect(phsOf(`<section class="slide"><div data-ph="title" style="position:absolute;left:128px;top:72px;width:50%;height:10%"></div></section>`)[0]).toEqual({ name: "title", x: 10, y: 10, w: 50, h: 10 });
	});
	it("프레젠테이션 틀로 바꾸기 — 그 틀의 개체 틀(자리 · 서식)로 옮기고, 번호 붙은 개체 틀도 같은 갈래로 찾는다", () => {
		const target = `<section class="slide" data-layout="Lx"><div class="t-title" data-ph="title" data-ph-text="t" style="position:absolute;left:1%;top:2%;width:3%;height:4%"></div><div class="t-body" data-ph="body2" style="position:absolute;left:50%"></div></section>`;
		const src = page(layoutHtml("titleContent", prompt).replace(/(data-ph="title"[^>]*>)/, "$1분기 실적").replace(/(data-ph="body"[^>]*>)/, "$1<p>본문</p>"));
		const out = relayout(src, "Lx", prompt, target)!;
		expect(out).toContain(`data-layout="Lx"`);
		expect(phs(out)).toEqual([["title", "분기 실적"], ["body2", "<p>본문</p>"]]);
		expect(out).toContain("left:1%;top:2%");
		expect(sectionOf(out)).toContain(`data-layout="Lx"`);
		expect(withLayoutId(`<section class="slide" data-layout="a">`, "b")).toBe(`<section data-layout="b" class="slide">`);
	});
});

// 원본 그대로 템플릿 — 가져온 쪽을 틀로 (2026.12.03)
describe("markTextPlaceholders", () => {
	it("제목 글은 title, 나머지 글은 text · text2, 글 없는 도형 · 그림은 그대로 둔다", async () => {
		const { markTextPlaceholders } = await import("./layouts");
		const out = markTextPlaceholders(`<section class="slide"><div>회사 소개서 표지</div><div><svg></svg></div><div>부제 글</div><div><img src="a.png"></div><p>셋째 글</p></section>`, "회사 소개서 표지");
		const sec = new DOMParser().parseFromString(out, "text/html").querySelector("section")!;
		expect([...sec.children].map((c) => c.getAttribute("data-ph"))).toEqual(["title", null, "text", null, "text2"]);
	});
});

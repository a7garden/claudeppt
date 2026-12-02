// @vitest-environment happy-dom
// 개요 보기 — 쪽 HTML ↔ 개요 줄 (outline.ts)
import { describe, expect, it } from "vitest";
import { addLineAfter, appendBody, outlineOf, removeLine, setLevel, setLine, titleOnlyBody } from "./outline";

const page = (body: string) => `<!doctype html>\n<html><head></head><body><section class="slide" data-layout="titleContent">${body}</section></body></html>`;
const LAY = page(`<div data-ph="title" class="t-title">분기 실적</div><div data-ph="body" class="t-body"><ul><li>매출 12% 늘었다</li><li>비용 <b>3%</b> 줄었다</li><ul><li>인건비</li></ul></ul></div>`);

describe("개요 줄 읽기", () => {
	it("제목 · 본문 문단 · 수준 · 서식이 든 문단은 읽기만", () => {
		const l = outlineOf(LAY);
		expect(l.map((x) => [x.kind, x.text, x.editable, x.level])).toEqual([
			["title", "분기 실적", true, 0],
			["body", "매출 12% 늘었다", true, 0],
			["body", "비용 3% 줄었다", false, 0],
			["body", "인건비", true, 1],
		]);
	});
	it("자유 배치 쪽은 첫 h1 이 제목, 나머지 글은 읽기만", () => {
		const l = outlineOf(`<section class="slide"><h1>표지</h1><div class="card"><p>설명 글</p></div></section>`);
		expect(l.map((x) => [x.kind, x.text, x.editable])).toEqual([["title", "표지", true], ["text", "설명 글", false]]);
	});
	it("HTML 의 줄 바꿈은 빈칸, <br> 은 줄 바꿈", () => {
		const l = outlineOf(page(`<div data-ph="title">첫\n   줄<br>둘째 줄</div>`));
		expect(l[0].text).toBe("첫 줄\n둘째 줄");
	});
});

describe("개요 줄 쓰기", () => {
	it("글을 바꾸고 다른 곳은 그대로 · 그 사이 바뀌었으면 쓰지 않는다", () => {
		const out = setLine(LAY, 1, "매출 12% 늘었다", "매출 15% <늘었다>")!;
		expect(outlineOf(out)[1].text).toBe("매출 15% <늘었다>");
		expect(out).toContain("&lt;늘었다&gt;");
		expect(out).toContain("<b>3%</b>");
		expect(setLine(LAY, 1, "다른 글", "x")).toBeNull();
		expect(setLine(LAY, 2, "비용 3% 줄었다", "x")).toBeNull();
	});
	it("Enter — 같은 꼴(li) 빈 문단 · 빼기", () => {
		const a = addLineAfter(LAY, 1, "새 줄")!;
		expect(a.idx).toBe(2);
		expect(outlineOf(a.html).map((x) => x.text)).toEqual(["분기 실적", "매출 12% 늘었다", "새 줄", "비용 3% 줄었다", "인건비"]);
		expect(outlineOf(removeLine(a.html, 2)!).map((x) => x.text)).toEqual(outlineOf(LAY).map((x) => x.text));
	});
	it("글만 든 개체 틀에서 Enter — 문단 둘로 나눈다", () => {
		const one = page(`<div data-ph="title">t</div><div data-ph="body">한 줄</div>`);
		const a = addLineAfter(one, 1)!;
		expect(outlineOf(a.html).map((x) => x.text)).toEqual(["t", "한 줄", ""]);
		expect(a.html).toContain(`<p style="margin:0">한 줄</p><p style="margin:0"></p>`);
	});
	it("앞 쪽 본문 끝에 붙이기 — li 목록이면 li 로", () => {
		const out = appendBody(LAY, ["내린 제목", "그 본문"])!;
		expect(outlineOf(out).slice(-2).map((x) => x.text)).toEqual(["내린 제목", "그 본문"]);
		expect(out).toContain("<li>내린 제목</li>");
		expect(appendBody(page(`<div data-ph="title">t</div>`), ["x"])).toBeNull();
	});
	it("합쳐도 잃는 것이 없는 쪽만 내린다", () => {
		expect(titleOnlyBody(LAY)).toBe(true);
		expect(titleOnlyBody(page(`<div data-ph="title">t</div><img src="a.png">`))).toBe(false);
		expect(titleOnlyBody(`<section class="slide"><h1>t</h1></section>`)).toBe(false);
	});
});

describe("글머리 수준 (Tab · Shift+Tab)", () => {
	const lv = (html: string) => outlineOf(html).filter((x) => x.kind === "body").map((x) => [x.text, x.level]);
	it("목록 항목 — 내리면 하위 목록, 올리면 밖으로. 줄 차례는 그대로", () => {
		const L = page(`<div data-ph="title">t</div><div data-ph="body"><ul><li>가</li><li>나</li><li>다</li></ul></div>`);
		const a = setLevel(L, 2, "나", 1)!;
		expect(lv(a)).toEqual([["가", 0], ["나", 1], ["다", 0]]);
		expect(a).toContain("<ul><li>가</li><ul><li>나</li></ul><li>다</li></ul>");
		// 바로 앞 하위 목록에 붙는다
		const b = setLevel(a, 3, "다", 1)!;
		expect(lv(b)).toEqual([["가", 0], ["나", 1], ["다", 1]]);
		expect(b).toContain("<ul><li>나</li><li>다</li></ul>");
		// 가운데 줄을 올리면 뒤 줄은 제 수준 그대로
		const c = setLevel(b, 2, "나", -1)!;
		expect(lv(c)).toEqual([["가", 0], ["나", 0], ["다", 1]]);
		expect(setLevel(c, 1, "가", -1)).toBeNull();
		expect(setLevel(c, 1, "다른 글", 1)).toBeNull();
	});
	it("항목 안에 든 하위 목록도 올린다 · 뒤의 하위 목록은 내린 줄 아래로 합친다", () => {
		const L = page(`<div data-ph="title">t</div><div data-ph="body"><ul><li>가<ul><li>나</li></ul></li></ul></div>`);
		expect(lv(L)).toEqual([["나", 1]]);
		// 꺼내면 「가」 항목에 하위 목록이 없어져 그 글도 줄로 보인다
		const a = setLevel(L, 1, "나", -1)!;
		expect(lv(a)).toEqual([["가", 0], ["나", 0]]);
		const M = page(`<div data-ph="title">t</div><div data-ph="body"><ol><li>가</li><li>나</li><ol><li>다</li></ol></ol></div>`);
		const b = setLevel(M, 2, "나", 1)!;
		expect(lv(b)).toEqual([["가", 0], ["나", 1], ["다", 1]]);
		expect(b).toContain("<ol><li>가</li><ol><li>나</li><li>다</li></ol></ol>");
	});
	it("문단 — 왼쪽 여백 1.5em 한 단계 · 개체 틀 하나뿐인 글은 문단으로 감싼다", () => {
		const P = page(`<div data-ph="title">t</div><div data-ph="body"><p style="margin:0">가</p><p style="margin:0">나</p></div>`);
		const a = setLevel(setLevel(P, 2, "나", 1)!, 2, "나", 1)!;
		expect(lv(a)).toEqual([["가", 0], ["나", 2]]);
		expect(a).toContain(`<p style="margin: 0px 0px 0px 3em;">나</p>`);
		expect(lv(setLevel(a, 2, "나", -1)!)).toEqual([["가", 0], ["나", 1]]);
		const one = page(`<div data-ph="title">t</div><div data-ph="body">한 줄</div>`);
		const b = setLevel(one, 1, "한 줄", 1)!;
		expect(lv(b)).toEqual([["한 줄", 1]]);
		expect(b).toContain(`<div data-ph="body"><p style="margin: 0px 0px 0px 1.5em;">한 줄</p></div>`);
	});
	it("아홉째 수준 아래로는 내리지 않는다", () => {
		let h = page(`<div data-ph="title">t</div><div data-ph="body"><p>가</p></div>`);
		for (let k = 0; k < 8; k++) h = setLevel(h, 1, "가", 1)!;
		expect(lv(h)).toEqual([["가", 8]]);
		expect(setLevel(h, 1, "가", 1)).toBeNull();
	});
});

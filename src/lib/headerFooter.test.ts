// @vitest-environment happy-dom
// 머리글/바닥글 — 날짜 꼴 · 쪽마다의 값 · PowerPoint 필드로 바꾸기
import { describe, expect, it } from "vitest";
import type { Deck } from "./deck";
import { putFields } from "./exportPptx";
import { dateText, hfOf, notesHfOf } from "./headerFooter";

describe("날짜 꼴", () => {
	// 2026.12.01 이 PC 의 PowerPoint 가 lang="ko-KR" 필드 datetime1 ~ 13 을 2026-12-01(화) 12:13:22 에 그린 글
	const PPT = [
		"2026-12-01", "2026년 12월 1일 화요일", "단기 4359년 12월 1일", "2026년 12월 1일", "2026/12/1", "2026년 12월", "단기 4359년 12월",
		"26년 12월 1일 12시 13분 22초", "2026년 12월 1일 오후 12시 13분", "12:13", "12:13:22", "오후 12시 13분", "오후 12시 13분 22초",
	];
	it("한국어 꼴은 PowerPoint 가 그린 글과 같다", () => {
		const d = new Date(2026, 11, 1, 12, 13, 22);
		expect(PPT.map((_, k) => dateText(k + 1, d, "ko-KR"))).toEqual(PPT);
	});
	it("오전 · 12시", () => {
		expect(dateText(12, new Date(2026, 0, 2, 0, 5), "ko-KR")).toBe("오전 12시 5분");
		expect(dateText(12, new Date(2026, 0, 2, 9, 5), "en-US")).toBe("9:05 AM");
	});
});

const deck = (over: Partial<Deck> = {}): Deck => ({
	format: "claudeppt/1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css", created: "",
	slides: [{ id: "a", file: "a.html" }, { id: "b", file: "b.html" }, { id: "c", file: "c.html", hf: {} }],
	hf: { num: true, footer: "회사 이름", notTitle: true, date: { auto: true, fmt: 4, lang: "ko-KR" } },
	...over,
});

describe("쪽마다의 값", () => {
	const d = new Date(2026, 11, 1);
	it("번호는 쪽 차례 · 제목 슬라이드(첫 쪽)는 뺀다 · 쪽만 다르게 둔 값이 이긴다", () => {
		expect(hfOf(deck(), 0, d)).toBeNull();
		expect(hfOf(deck(), 1, d)).toEqual({ date: "2026년 12월 1일", dateField: { fmt: 4, lang: "ko-KR" }, num: "2", footer: "회사 이름" });
		expect(hfOf(deck(), 2, d)).toBeNull();
	});
	it("고정 날짜는 필드가 아니라 글", () => {
		const v = hfOf(deck({ hf: { date: { auto: false, fmt: 1, lang: "ko-KR", text: "2026년 상반기" } } }), 0, d);
		expect(v).toEqual({ date: "2026년 상반기" });
	});
});

describe("PowerPoint 필드", () => {
	const run = (t: string) => `<a:r><a:rPr lang="en-US" sz="1050" dirty="0"><a:solidFill><a:srgbClr val="888888"/></a:solidFill></a:rPr><a:t>${t}</a:t></a:r>`;
	it("표지 글 조각을 필드로 — 서식은 그대로, 언어는 필드 꼴의 언어", () => {
		const xml = `<a:p>${run("__CPPT_FLD_0__")}</a:p><a:p>${run("회사 이름")}</a:p><a:p>${run("__CPPT_FLD_1__")}</a:p>`;
		const out = putFields(xml, [{ type: "datetime4", lang: "ko-KR", text: "2026년 12월 1일" }, { type: "slidenum", lang: "ko-KR", text: "7" }], 6);
		expect(out).toContain(`type="datetime4"><a:rPr lang="ko-KR" sz="1050" dirty="0"><a:solidFill><a:srgbClr val="888888"/></a:solidFill></a:rPr><a:t>2026년 12월 1일</a:t></a:fld>`);
		expect(out).toContain(`type="slidenum"><a:rPr lang="ko-KR"`);
		expect(out).toContain(run("회사 이름"));
		expect(out).not.toContain("__CPPT_FLD_");
		// 필드 id 는 GUID 꼴이고 겹치지 않는다
		const ids = [...out.matchAll(/<a:fld id="(\{[0-9A-F-]{36}\})"/g)].map((m) => m[1]);
		expect(new Set(ids).size).toBe(2);
	});
});

describe("메모 및 유인물 (인쇄)", () => {
	it("켠 칸만 · 날짜는 꼴대로 · 번호는 장 번호", () => {
		const now = new Date(2026, 11, 1, 9, 5, 0);
		expect(notesHfOf({ header: " 사업 보고 ", num: true, footer: null, date: { auto: true, fmt: 4, lang: "ko-KR" } }, 3, now))
			.toEqual({ header: "사업 보고", date: dateText(4, now, "ko-KR"), num: "3" });
		expect(notesHfOf({ date: { auto: false, fmt: 1, lang: "ko-KR", text: "대외비" }, footer: "시선아이티" }, 1, now)).toEqual({ date: "대외비", footer: "시선아이티" });
		expect(notesHfOf({}, 2, now)).toEqual({});
	});
});

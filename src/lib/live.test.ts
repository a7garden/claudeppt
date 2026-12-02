import { beforeEach, describe, expect, it, vi } from "vitest";
import { field, hintsOf, liveDelta, liveEnd, liveFinish, liveInput, liveStart, typing, useLive } from "./live";

describe("field — 반쯤 온 도구 입력", () => {
	it("닫힌 칸만 달라면 닫는 따옴표까지 와야 한다", () => {
		const buf = '{"file_path":"C:\\\\w\\\\slides\\\\03.html","old_string":"<h1>매출';
		expect(field(buf, "file_path")).toBe("C:\\w\\slides\\03.html");
		expect(field(buf, "old_string", true)).toBeUndefined();
		expect(field(buf, "old_string")).toBe("<h1>매출");
	});
	it("끝이 잘린 탈출 문자는 떼고 읽는다", () => {
		expect(field('{"new_string":"첫 줄\\n둘째\\', "new_string")).toBe("첫 줄\n둘째");
		expect(field('{"new_string":"a\\u00', "new_string")).toBe("a");
	});
});

describe("hintsOf — 고침 조각에서 요소를 찾을 실마리", () => {
	it("태그 사이 글을 조각으로, 앞뒤가 태그 안에서 잘렸어도", () => {
		const h = hintsOf('class="kpi">2025 매출 <b>12%</b> 늘었다</p><p style="color:');
		expect(h.texts).toEqual(["2025 매출", "12%", "늘었다"]);
	});
	it("글이 없으면 class · id · CSS 규칙의 선택자", () => {
		expect(hintsOf('<div class="card wide" id="k1" style="left:10px">').sels).toEqual([".card.wide", "#k1"]);
		expect(hintsOf(".title { color: #333; }\n.sub, .card .note { font-size: 20px }").sels).toEqual([".title", ".sub", ".card .note"]);
	});
	it("부호 하나 · 엔티티", () => {
		expect(hintsOf("<span>·</span><span>R&amp;D 투자</span>").texts).toEqual(["R&D 투자"]);
	});
});

describe("typing — 말풍선에 흘릴 새 글", () => {
	it("태그 · 덜 온 태그를 빼고 끝에서 자른다", () => {
		expect(typing('<h1 class="t">분기 실적</h1><p cla')).toBe("분기 실적");
		expect(typing("<p>" + "가".repeat(80), 10)).toBe("…" + "가".repeat(10));
		expect(typing('<div style="left:3px"></div>')).toBe("");
	});
});

describe("표시의 한살이", () => {
	const rel = (p?: string) => p?.replace(/^C:\/w\//, "");
	beforeEach(() => { vi.useFakeTimers(); useLive.setState({ marks: [], fresh: [] }); });

	it("고침: 흘러오는 입력 → 끝 → 프레젠테이션에 얹히면 반영 빛", () => {
		liveStart("t1", 1, "u1", "Edit");
		liveDelta("t1", 1, '{"file_path":"C:/w/slides/03.html","old_string":"<h1>옛 제목</h1>","new_string":"<h1>새', rel);
		vi.advanceTimersByTime(130);
		let m = useLive.getState().marks[0];
		expect(m).toMatchObject({ file: "slides/03.html", verb: "edit", old: "<h1>옛 제목</h1>", neu: "<h1>새" });
		liveInput("u1", "Edit", { file_path: "C:/w/slides/03.html", old_string: "<h1>옛 제목</h1>", new_string: "<h1>새 제목</h1>" }, rel);
		liveEnd("u1", false);
		m = useLive.getState().marks[0];
		expect(m.end).toBeTypeOf("number");
		liveFinish("t1", true);
		expect(useLive.getState().marks).toEqual([]);
		expect(useLive.getState().fresh).toMatchObject([{ file: "slides/03.html", neu: ["<h1>새 제목</h1>"], whole: false }]);
		vi.advanceTimersByTime(5000);
		expect(useLive.getState().fresh).toEqual([]);
	});

	it("실패한 고침은 걷고, 얹히지 않은 턴은 빛을 세우지 않는다", () => {
		liveStart("t2", 0, "a", "Edit");
		liveEnd("a", true);
		expect(useLive.getState().marks).toEqual([]);
		liveStart("t2", 1, "b", "Write");
		liveInput("b", "Write", { file_path: "C:/w/slides/01.html", content: "<div>x</div>" }, rel);
		liveEnd("b", false);
		liveFinish("t2", false);
		expect(useLive.getState()).toMatchObject({ marks: [], fresh: [] });
	});

	it("읽기는 끝나도 잠깐 남았다가 걷힌다 · 쪽과 상관없는 도구는 세우지 않는다", () => {
		liveStart("t3", 0, "r", "Read");
		liveStart("t3", 1, "g", "Grep");
		expect(useLive.getState().marks.map((x) => x.id)).toEqual(["r"]);
		liveEnd("r", false);
		expect(useLive.getState().marks).toHaveLength(1);
		vi.advanceTimersByTime(1300);
		expect(useLive.getState().marks).toEqual([]);
	});
});

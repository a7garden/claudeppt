import { describe, expect, it } from "vitest";
import { parseInline, parseMd } from "./md";

describe("블록", () => {
	it("제목 · 문단 · 가로줄", () => {
		expect(parseMd("## 바뀐 것\n첫 줄\n둘째 줄\n\n---\n끝")).toEqual([
			{ t: "h", level: 2, text: "바뀐 것" },
			{ t: "p", text: "첫 줄\n둘째 줄" },
			{ t: "hr" },
			{ t: "p", text: "끝" },
		]);
	});
	it("#3 처럼 빈칸 없는 # 은 제목이 아니다", () => {
		expect(parseMd("#3 쪽을 고쳤다")).toEqual([{ t: "p", text: "#3 쪽을 고쳤다" }]);
	});
	it("문단 바로 뒤 목록도 목록이다", () => {
		const b = parseMd("고친 것:\n- 제목\n- 표");
		expect(b[0]).toEqual({ t: "p", text: "고친 것:" });
		expect(b[1]).toMatchObject({ t: "list", ordered: false, items: [{ c: [{ t: "p", text: "제목" }] }, { c: [{ t: "p", text: "표" }] }] });
	});
	it("중첩 목록 · 번호 목록 시작 번호 · 할 일", () => {
		const b = parseMd("3. 하나\n   - 안\n4. 둘\n\n- [x] 끝남\n- [ ] 남음");
		expect(b[0]).toMatchObject({ t: "list", ordered: true, start: 3 });
		const first = (b[0] as { items: { c: unknown[] }[] }).items[0].c;
		expect(first[1]).toMatchObject({ t: "list", ordered: false, items: [{ c: [{ t: "p", text: "안" }] }] });
		expect(b[1]).toMatchObject({ t: "list", items: [{ task: true }, { task: false }] });
	});
	it("항목 사이 빈 줄은 목록을 끊지 않는다", () => {
		const b = parseMd("- 하나\n\n- 둘");
		expect(b).toHaveLength(1);
		expect(b[0]).toMatchObject({ items: [{}, {}] });
	});
	it("코드 울타리 · 닫히지 않은 울타리는 끝까지 코드", () => {
		expect(parseMd("```js\nconst a = 1;\n\n**x**\n```\n뒤")).toEqual([
			{ t: "code", lang: "js", text: "const a = 1;\n\n**x**" },
			{ t: "p", text: "뒤" },
		]);
		expect(parseMd("```\n쓰는 중")).toEqual([{ t: "code", lang: "", text: "쓰는 중" }]);
	});
	it("인용", () => {
		expect(parseMd("> 첫\n> 둘")).toEqual([{ t: "quote", c: [{ t: "p", text: "첫\n둘" }] }]);
	});
	it("표 · 맞춤 · 코드 안의 |", () => {
		expect(parseMd("| 쪽 | 고친 것 |\n|:--|--:|\n| 3 | `a|b` |\n| 4 |")).toEqual([
			{ t: "table", align: ["left", "right"], head: ["쪽", "고친 것"], rows: [["3", "`a|b`"], ["4", ""]] },
		]);
	});
	it("구분선 없는 a | b 는 표가 아니다", () => {
		expect(parseMd("a | b\nc | d")).toEqual([{ t: "p", text: "a | b\nc | d" }]);
	});
	it("CRLF", () => {
		expect(parseMd("가\r\n- 나")).toHaveLength(2);
	});
});

describe("인라인", () => {
	it("굵게 · 기울임 · 취소선 · 코드", () => {
		expect(parseInline("**굵게** *기울임* ~~취소~~ `a*b*`")).toEqual([
			{ t: "strong", c: [{ t: "text", v: "굵게" }] },
			{ t: "text", v: " " },
			{ t: "em", c: [{ t: "text", v: "기울임" }] },
			{ t: "text", v: " " },
			{ t: "del", c: [{ t: "text", v: "취소" }] },
			{ t: "text", v: " " },
			{ t: "code", v: "a*b*" },
		]);
	});
	it("닫는 ** 뒤에 조사가 붙어도 굵게", () => {
		expect(parseInline("**결과(A)**는")).toEqual([{ t: "strong", c: [{ t: "text", v: "결과(A)" }] }, { t: "text", v: "는" }]);
	});
	it("굵게 안의 기울임", () => {
		expect(parseInline("**a *b* c**")).toEqual([{ t: "strong", c: [{ t: "text", v: "a " }, { t: "em", c: [{ t: "text", v: "b" }] }, { t: "text", v: " c" }] }]);
	});
	it("닫히지 않은 기호 · snake_case · 셈은 글자 그대로", () => {
		expect(parseInline("**쓰는 중")).toEqual([{ t: "text", v: "**쓰는 중" }]);
		expect(parseInline("deck_file_name")).toEqual([{ t: "text", v: "deck_file_name" }]);
		expect(parseInline("2*3*4")).toEqual([{ t: "text", v: "2*3*4" }]);
		expect(parseInline("a * b * c")).toEqual([{ t: "text", v: "a * b * c" }]);
	});
	it("링크 · 맨 주소 · 위험한 주소는 글자로", () => {
		expect(parseInline("[문서](https://a.com/x)")).toEqual([{ t: "link", href: "https://a.com/x", c: [{ t: "text", v: "문서" }] }]);
		expect(parseInline("https://a.com/x 참고.")).toEqual([{ t: "link", href: "https://a.com/x", c: [{ t: "text", v: "https://a.com/x" }] }, { t: "text", v: " 참고." }]);
		expect(parseInline("(https://a.com)")).toEqual([{ t: "text", v: "(" }, { t: "link", href: "https://a.com", c: [{ t: "text", v: "https://a.com" }] }, { t: "text", v: ")" }]);
		expect(parseInline("[x](javascript:alert(1))")).toEqual([{ t: "text", v: "x" }]);
	});
	it("줄바꿈 · 이스케이프", () => {
		expect(parseInline("가\n\\*나\\*")).toEqual([{ t: "text", v: "가" }, { t: "br" }, { t: "text", v: "*나*" }]);
	});
});

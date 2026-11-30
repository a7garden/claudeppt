import { describe, expect, it } from "vitest";
import { isVersionQuery, mentionTokens, versionCandidates, versionTokens } from "./mention";
import type { Commit } from "./api";

// 2026.11.30 : 지난 변경은 화면의 번호(#12)대로 「@#12」 로 가리킨다. 옛 꼴 「@v12」 도 그대로 받는다
describe("변경 멘션", () => {
	it("@#12 와 옛 꼴 @v12 를 둘 다 변경 12 로 읽는다", () => {
		expect(versionTokens("@#12 처럼 바꿔 줘").map((t) => t.n)).toEqual([12]);
		expect(versionTokens("@v12 처럼").map((t) => t.n)).toEqual([12]);
		expect(versionTokens("@#3 과 @v4").map((t) => t.n)).toEqual([3, 4]);
	});
	it("글자에 붙은 @ 는 멘션이 아니다", () => {
		expect(versionTokens("a@#12")).toEqual([]);
	});
	it("@#12 는 슬라이드 멘션으로 읽지 않는다", () => {
		expect(mentionTokens("@#12")).toEqual([]);
		expect(mentionTokens("@12").map((t) => t.from)).toEqual([12]);
	});
	it("고르기 창은 # · v 둘 다 연다", () => {
		expect(isVersionQuery("#")).toBe(true);
		expect(isVersionQuery("#12")).toBe(true);
		expect(isVersionQuery("v1")).toBe(true);
		expect(isVersionQuery("12")).toBe(false);
	});
	it("후보는 # 뒤 숫자로 거른다", () => {
		const vs = [3, 2, 1].map((n) => ({ n, hash: "h" + n, subject: "", date: "" }) as Commit);
		expect(versionCandidates(vs, "#2").map((c) => c.n)).toEqual([2]);
		expect(versionCandidates(vs, "").map((c) => c.n)).toEqual([2, 1]);
	});
});

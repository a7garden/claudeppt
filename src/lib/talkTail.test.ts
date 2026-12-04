import { describe, expect, it } from "vitest";
import { nearTalkTop, talkTail } from "./talkTail";

const t = (id: string, status?: string) => ({ id, status });

describe("대화 끝만 그리기", () => {
	it("적으면 그대로 둔다", () => {
		const turns = [t("a"), t("b")];
		expect(talkTail(turns, 24)).toEqual({ tail: turns, hidden: 0 });
	});
	it("끝에서 shown 개만 남긴다", () => {
		const turns = ["a", "b", "c", "d"].map((id) => t(id));
		expect(talkTail(turns, 2)).toEqual({ tail: [turns[2], turns[3]], hidden: 2 });
	});
	it("창 밖에서 도는 턴은 잘라 내지 않는다", () => {
		const turns = [t("a", "running"), t("b"), t("c")];
		expect(talkTail(turns, 1)).toEqual({ tail: turns, hidden: 0 });
	});
});

describe("이전 대화로 스크롤", () => {
	it("칸보다 긴 대화를 맨 위까지 올리면 더 불러온다", () => {
		expect(nearTalkTop(0, 800, 400)).toBe(true);
		expect(nearTalkTop(40, 800, 400)).toBe(true);
	});
	it("맨 아래를 보고 있거나 칸이 대화를 다 담으면 그대로 둔다", () => {
		expect(nearTalkTop(400, 800, 400)).toBe(false);
		expect(nearTalkTop(0, 400, 400)).toBe(false);
	});
});

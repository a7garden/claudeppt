import { describe, expect, it } from "vitest";
import { talkTail } from "./talkTail";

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

import { describe, expect, it } from "vitest";
import { applyGrow, turnPatch } from "./collabGrow";
import type { Turn } from "./store";
import type { Step } from "./trail";

function turn(p: Partial<Turn> = {}): Turn {
	return { id: "t1", at: 1, request: "hi", pins: [], reply: "", tools: [], status: "running", session: "s1", ...p };
}

describe("공유 답 조각", () => {
	it("뒤에 붙은 답만 올리고, 같은 내용이면 아무것도 올리지 않는다", () => {
		const prev = turn({ reply: "안녕", by: "민수" });
		expect(turnPatch(prev, { ...prev, reply: "안녕하세요" })).toEqual({
			grow: { id: "t1", session: "s1", by: "민수", replyAdd: "하세요" },
		});
		expect(turnPatch(prev, { ...prev })).toEqual({});
		expect(turnPatch(undefined, prev)).toEqual({ put: prev });
	});

	it("답이 다시 쓰이거나 도구가 늘면 턴을 통째로 올린다", () => {
		const prev = turn({ reply: "안녕" });
		const rewritten = { ...prev, reply: "다른 답" };
		expect(turnPatch(prev, rewritten)).toEqual({ put: rewritten });
		const withTool = { ...prev, tools: [...prev.tools, { name: "Edit", file: "slides/a.html" }] };
		expect(turnPatch(prev, withTool).put).toBe(withTool);
	});

	it("생각 글은 뒤에 붙은 것만, 앞 단계가 바뀌면 통째로", () => {
		const think: Step = { k: "think", at: 1, text: "생" };
		const say: Step = { k: "say", at: 2 };
		const prev = turn({ reply: "ab", trail: [say, think] });
		const grown = { ...prev, reply: "abc", trail: [say, { ...think, text: "생각", tokens: 4 }] };
		expect(turnPatch(prev, grown)).toEqual({
			grow: { id: "t1", session: "s1", replyAdd: "c", thinkAdd: "각", tokens: 4 },
		});
		const tokensOnly = { ...prev, trail: [say, { ...think, tokens: 8 }] };
		expect(turnPatch(prev, tokensOnly)).toEqual({ grow: { id: "t1", session: "s1", tokens: 8 } });
		const closed = { ...prev, trail: [say, { ...think, end: 9 }] };
		expect(turnPatch(prev, closed).grow).toEqual({ id: "t1", session: "s1", stepEnd: 9 });
		const shifted = { ...prev, trail: [{ ...say }, think] };
		expect(turnPatch(prev, shifted).put).toBe(shifted);
	});

	it("보는 사람은 조각을 답 뒤에 붙이고, 끝난 표시는 지울 수 있다", () => {
		const prev = turn({
			reply: "안녕",
			phase: "그리는 중",
			cost: 1,
			trail: [{ k: "think", at: 1, text: "생" }],
		});
		const next = applyGrow(prev, { id: "t1", replyAdd: "하세요", thinkAdd: "각", tokens: 0, stepEnd: 9, phase: null, cost: null, status: "done" });
		expect(next.reply).toBe("안녕하세요");
		expect(next.trail).toEqual([{ k: "think", at: 1, text: "생각", tokens: 0, end: 9 }]);
		expect(next.phase).toBeUndefined();
		expect(next.cost).toBeUndefined();
		expect(next.status).toBe("done");
		expect(prev.reply).toBe("안녕");
		expect(prev.trail?.[0]).toEqual({ k: "think", at: 1, text: "생" });
	});
});

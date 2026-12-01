import { describe, expect, it } from "vitest";
import { type Step, clock, closeAll, liveFiles, openStep, plain, rows, tally, toolInfo } from "./trail";

const tool = (id: string, name: string, file: string | undefined, at: number, end?: number, err?: boolean): Step => ({ k: "tool", id, name, file, at, end, err });

describe("작업 과정", () => {
	it("쪽 HTML 에서 읽는 글만 남기고, 태그만 바꾼 고침은 비운다", () => {
		expect(plain('<h1 class="t">분기 <b>매출</b> 보고</h1>')).toBe("분기 매출 보고");
		expect(plain("<style>h1{color:red}</style><div></div>")).toBeUndefined();
		expect(plain("가".repeat(80), 10)).toHaveLength(10);
	});

	it("도구 입력을 덱 기준 경로 · 찾은 말 · 고친 뒤 글로 바꾼다", () => {
		const rel = (p?: string) => p?.replace("C:/w/", "");
		expect(toolInfo("Edit", { file_path: "C:/w/slides/a.html", new_string: "<p>새 제목</p>" }, rel)).toEqual({ file: "slides/a.html", note: "새 제목" });
		expect(toolInfo("Grep", { pattern: "매출", path: "C:/w/slides" }, rel)).toEqual({ file: "slides", query: "매출" });
	});

	it("이어진 같은 일은 한 줄로 합치고, 하는 중인 단계 · 실패는 따로 세운다", () => {
		const tr: Step[] = [
			{ k: "think", at: 0, end: 3000, text: "" },
			tool("1", "Read", "slides/a.html", 3000, 3100),
			tool("2", "Read", "slides/b.html", 3100, 3200),
			tool("3", "Edit", "slides/a.html", 3200, 3300, true),
			tool("4", "Edit", "slides/a.html", 3300),
		];
		const r = rows(tr);
		expect(r.map((x) => x.k === "tool" ? `${x.verb}:${x.files.join(",")}${x.err ? "!" : ""}${x.end == null ? "…" : ""}` : x.k)).toEqual(["think", "read:slides/a.html,slides/b.html", "edit:slides/a.html!", "edit:slides/a.html…"]);
		expect(openStep(tr)).toBe(tr[4]);
		expect(tally(closeAll(tr, 4000))).toEqual({ think: 3000, read: 2, edit: 1, fail: 1 });
	});

	it("도는 턴의 하는 중인 도구만 쪽 목록에 알린다", () => {
		const turns = [
			{ status: "done", trail: [tool("1", "Edit", "slides/a.html", 0)] },
			{ status: "running", trail: [tool("2", "Read", "slides/b.html", 0, 1), tool("3", "Write", "slides/c.html", 1)] },
		];
		expect(liveFiles(turns)).toBe("slides/c.html|edit");
	});

	it("걸린 시간", () => {
		expect(clock(41_000)).toBe("0:41");
		expect(clock(3_909_000)).toBe("1:05:09");
	});
});

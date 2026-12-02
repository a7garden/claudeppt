import { describe, expect, it } from "vitest";
import { engineRun, merge } from "./settings";

describe("대화 엔진 설정", () => {
	it("옛 설정은 Claude Code 로 돈다", () => {
		const s = merge({ claude: { path: "C:/x/claude.exe", model: "opus", effort: "high", isolated: false } });
		expect(s.claude.engine).toBe("claude");
		expect(s.claude.codex).toEqual({ path: "", model: "" });
		expect(engineRun(s)).toEqual({ engine: "claude", claudePath: "C:/x/claude.exe", model: "opus" });
	});

	it("Codex · Gemini 는 제 경로 · 모델을 쓴다. Claude 의 것은 남긴다 (팀원 PC 실행이 쓴다)", () => {
		const s = merge({ claude: { path: "C:/x/claude.exe", model: "opus", engine: "codex", codex: { path: "", model: "gpt-x" } } });
		expect(engineRun(s)).toEqual({ engine: "codex", claudePath: "", model: "gpt-x" });
		expect(s.claude.path).toBe("C:/x/claude.exe");
		const g = merge({ claude: { engine: "gemini", gemini: { model: "gemini-2.5-pro" } } });
		expect(engineRun(g)).toEqual({ engine: "gemini", claudePath: "", model: "gemini-2.5-pro" });
	});

	it("모르는 엔진은 Claude Code 로", () => {
		expect(merge({ claude: { engine: "gpt" } }).claude.engine).toBe("claude");
	});
});

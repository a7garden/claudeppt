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

// 원본 그대로 들인 템플릿 (2026.12.03) — 보관한 PPTX 자리는 앱 데이터 폴더 안의 정해진 꼴만 받는다
describe("원본 그대로 템플릿", () => {
	it("templates/<id>/original.pptx 꼴만 남기고, 템플릿 파일에는 넣지 않는다", async () => {
		const { normalizeTemplate } = await import("./settings");
		const { templateJson } = await import("./templates");
		expect(normalizeTemplate({ name: "a", original: "templates/t1a2/original.pptx" }).original).toBe("templates/t1a2/original.pptx");
		expect(normalizeTemplate({ name: "a", original: "templates/t1a2/source/original.pptx" }).original).toBe("templates/t1a2/source/original.pptx");
		expect(normalizeTemplate({ name: "a", original: "../x/original.pptx" }).original).toBeUndefined();
		expect(normalizeTemplate({ name: "a", original: "C:/x.pptx" }).original).toBeUndefined();
		const t = normalizeTemplate({ name: "a", original: "templates/t1a2/original.pptx" });
		expect(JSON.parse(templateJson({ ...t, id: "t1" })).template.original).toBeUndefined();
		expect(merge({ templates: [{ ...t, id: "t1" }] }).templates[0].original).toBe("templates/t1a2/original.pptx");
	});
});

describe("처음 설정 · 만들 방향 기본값 (2026.12.04)", () => {
	it("설정 파일이 없는 처음 설치만 처음 설정을 띄운다", () => {
		expect(merge(null).onboarded).toBe(false);
		expect(merge({ lang: "ko" }).onboarded).toBe(true);
		expect(merge({ onboarded: false }).onboarded).toBe(false);
		expect(merge({ onboarded: true }).onboarded).toBe(true);
	});

	it("덱 화면 따라 하기도 처음 설치에서만 저절로 돈다", () => {
		expect(merge(null).toured).toBe(false);
		expect(merge({ lang: "ko" }).toured).toBe(true);
		expect(merge({ toured: false }).toured).toBe(false);
	});

	it("만들 방향은 web 이 아니면 PowerPoint 편집 우선", () => {
		expect(merge(null).target).toBe("pptx");
		expect(merge({ target: "web" }).target).toBe("web");
		expect(merge({ target: "gl" }).target).toBe("pptx");
	});
});

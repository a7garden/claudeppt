import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FontFace } from "./api";
import type { Deck } from "./deck";

// Claude 의 답 → 받아 깔기 → 남은 글꼴마다 「바꾸기」 단추에 쓸 이름을 고르는 흐름 (askClaude).
// 앱 쪽(Rust 명령 · Claude 실행)은 흉내 낸다 — 깔린 글꼴 목록이 받을 때마다 늘어난다
const state = vi.hoisted(() => ({
	faces: [] as FontFace[],
	installs: [] as string[][],
	answer: "",
	onLine: null as null | ((e: { payload: { turn: string; line: string } }) => void),
}));
const face = (family: string[], file: string): FontFace => ({ file, family, full: family, local: family[0], bold: false, italic: false, weight: 400, metrics: [0, 0, 0, 0, 0], typo: false });

vi.mock("@tauri-apps/api/event", () => ({
	listen: async (_: string, cb: (e: { payload: { turn: string; line: string } }) => void) => { state.onLine = cb; return () => {}; },
}));
vi.mock("./settings", () => ({ useSettings: { getState: () => ({ s: { claude: { path: "", model: "", effort: "" } } }) }, engineRun: () => ({ engine: "claude", claudePath: "", model: "" }) }));
vi.mock("./api", () => ({
	api: {
		fontIndex: async () => [...state.faces],
		claudeRun: async (spec: { turn: string }) => {
			state.onLine?.({ payload: { turn: spec.turn, line: JSON.stringify({ type: "result", result: state.answer }) } });
			return { code: 0, stderr: "" };
		},
		fontInstall: async (urls: string[]) => {
			state.installs.push(urls);
			return urls.map((url) => {
				const got = ({
					"https://www.seoul.go.kr/seoul/font.do": face(["SeoulNamsan M", "서울남산체 M"], "SeoulNamsanM.ttf"),
					"https://example.org/noto.zip": face(["Noto Serif KR"], "NotoSerifKR.otf"),
				} as Record<string, FontFace>)[url];
				if (!got) return { url, files: [], error: "받기 실패: 404 Not Found" };
				state.faces.push(got);
				return { url, files: [got.file], error: null };
			});
		},
		absCopyIn: async () => {},
		exists: async () => false,
		readText: async (_: string, file: string) => (file === "s1.html" ? `<p style="font-family: &quot;08서울남산체 M&quot;">a</p><p style="font-family: 'Rix모던고딕 B'">b</p><p style="font-family: 나눔명조 X">c</p>` : ""),
		writeText: async () => {},
	},
}));

const { askClaude } = await import("./fonts");
const deck = { slides: [{ id: "a", file: "s1.html" }] } as unknown as Deck;

describe("askClaude", () => {
	beforeEach(() => {
		state.faces = [face(["Pretendard", "Pretendard Bold"], "Pretendard-Bold.ttf")];
		state.installs = [];
		state.answer = JSON.stringify({
			fonts: [
				{ name: "08서울남산체 M", url: "https://www.seoul.go.kr/seoul/font.do", family: "서울남산체 M", fallback: { family: "Pretendard Medium", url: "https://example.org/pretendard.zip" } },
				{ name: "나눔명조 X", url: "https://example.org/missing.zip", fallback: { family: "Noto Serif KR", url: "https://example.org/noto.zip" } },
			],
			unavailable: [{ name: "Rix모던고딕 B", reason: "유료 글꼴입니다", substitute: { family: "Pretendard Bold", url: "https://example.org/pretendard.zip" } }],
		});
	});

	it("새 이름으로 깔린 글꼴 · 유료 · 못 받은 무료 글꼴마다 바꿀 이름을 준다", async () => {
		const r = await askClaude("d", deck, ["08서울남산체 M", "Rix모던고딕 B", "나눔명조 X"], () => {});
		const by = Object.fromEntries(r.gaps.map((g) => [g.name, g]));
		expect(by["08서울남산체 M"]).toMatchObject({ substitute: "서울남산체 M", reason: "새 이름 서울남산체 M 로 설치했습니다" });
		expect(by["Rix모던고딕 B"]).toMatchObject({ substitute: "Pretendard Bold" });
		expect(by["나눔명조 X"].substitute).toBe("Noto Serif KR");
		expect(by["나눔명조 X"].reason).toMatch(/^자동으로 받지 못했습니다 · 비슷한 Noto Serif KR/);
	});

	it("이미 깔린 대체 글꼴 · 받은 글꼴의 대체 글꼴은 받지 않는다", async () => {
		await askClaude("d", deck, ["08서울남산체 M", "Rix모던고딕 B", "나눔명조 X"], () => {});
		const all = state.installs.flat();
		expect(all).not.toContain("https://example.org/pretendard.zip");
		expect(all).toContain("https://example.org/noto.zip");
	});
});

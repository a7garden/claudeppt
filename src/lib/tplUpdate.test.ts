// 템플릿 업데이트 검토 — 프레젠테이션의 템플릿 구획과 지금 템플릿을 변수로 견준다 (npm test)
import { describe, expect, it } from "vitest";
import { themeCss } from "./deck";
import { BASIC } from "./settings";
import { fontName, templateChanges, updateKey } from "./tplUpdate";

describe("templateChanges", () => {
	const css = themeCss(BASIC);

	it("같은 템플릿이면 바뀐 것이 없고, 이름 · 줄 바꿈만 달라도 업데이트가 아니다", () => {
		expect(templateChanges(css, BASIC)).toEqual([]);
		expect(templateChanges(css.replace(/\n/g, "\r\n"), { ...BASIC, name: "새 이름" })).toEqual([]);
	});

	it("색 · 글꼴 · 글자 크기를 바꾸면 그 변수를 짚는다", () => {
		const next = { ...BASIC, accent: "#2D6BE5", headFont: "Noto Serif KR", scale: { ...BASIC.scale, title: { size: 44, weight: 700 } } };
		const d = templateChanges(css, next)!.map((c) => c.v);
		expect(d).toEqual(expect.arrayContaining(["--accent", "--font-head", "--fs-title"]));
	});

	it("보조 색이 늘거나 줄어도 짚는다", () => {
		expect(templateChanges(css, { ...BASIC, palette: [...BASIC.palette, "#111111"] })!.map((c) => c.v)).toEqual(["--c4"]);
	});

	it("구획이 없는 옛 theme.css 는 견주지 않는다", () => {
		expect(templateChanges(":root { --ink: #000; }", BASIC)).toBeNull();
	});

	it("검토 판의 바뀐 값 — 색 · 글꼴 · 크기를 전후로, 지은 색(--muted …)은 빼고 사람이 먼저 보는 차례로", () => {
		const ch = templateChanges(css, { ...BASIC, ink: "#000000", headFont: "Noto Serif KR", scale: { ...BASIC.scale, title: { size: 44, weight: 700 } } })!;
		expect(ch.map((c) => c.v)).toEqual(["--ink", "--font-head", "--fs-title", "--fw-title"].filter((v) => ch.some((c) => c.v === v)));
		expect(ch[0]).toMatchObject({ kind: "color", after: "#000000" });
		expect(ch.some((c) => c.v === "--muted")).toBe(false);
		expect(fontName(ch.find((c) => c.v === "--font-head")!.after)).toBe("Noto Serif KR");
		expect(fontName("var(--font)")).toBeNull();
	});

	it("업데이트 열쇠는 템플릿 값이 바뀌면 달라진다", () => {
		expect(updateKey("d", BASIC)).toBe(updateKey("d", { ...BASIC }));
		expect(updateKey("d", BASIC)).not.toBe(updateKey("d", { ...BASIC, accent: "#000000" }));
	});
});

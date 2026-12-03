// 템플릿 업데이트 검토 — 프레젠테이션의 템플릿 구획과 지금 템플릿을 변수로 견준다 (npm test)
import { describe, expect, it } from "vitest";
import { themeCss } from "./deck";
import { BASIC } from "./settings";
import { changeKinds, templateDiff, updateKey } from "./tplUpdate";

describe("templateDiff", () => {
	const css = themeCss(BASIC);

	it("같은 템플릿이면 바뀐 것이 없고, 이름 · 줄 바꿈만 달라도 업데이트가 아니다", () => {
		expect(templateDiff(css, BASIC)).toEqual([]);
		expect(templateDiff(css.replace(/\n/g, "\r\n"), { ...BASIC, name: "새 이름" })).toEqual([]);
	});

	it("색 · 글꼴 · 글자 크기를 바꾸면 그 변수를 짚는다", () => {
		const next = { ...BASIC, accent: "#2D6BE5", headFont: "Noto Serif KR", scale: { ...BASIC.scale, title: { size: 44, weight: 700 } } };
		const d = templateDiff(css, next)!;
		expect(d).toEqual(expect.arrayContaining(["--accent", "--font-head", "--fs-title"]));
		expect(changeKinds(d)).toEqual(["accent", "headFont", "scale"]);
	});

	it("보조 색이 늘거나 줄어도 짚는다", () => {
		expect(changeKinds(templateDiff(css, { ...BASIC, palette: [...BASIC.palette, "#111111"] })!)).toEqual(["palette"]);
	});

	it("구획이 없는 옛 theme.css 는 견주지 않는다", () => {
		expect(templateDiff(":root { --ink: #000; }", BASIC)).toBeNull();
	});

	it("업데이트 열쇠는 템플릿 값이 바뀌면 달라진다", () => {
		expect(updateKey("d", BASIC)).toBe(updateKey("d", { ...BASIC }));
		expect(updateKey("d", BASIC)).not.toBe(updateKey("d", { ...BASIC, accent: "#000000" }));
	});
});

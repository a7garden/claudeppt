// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({ api: { clipText: () => Promise.resolve("") } }));
import type { MenuItem } from "../components/ContextMenu";
import type { Key } from "./i18n";
import { fmtHotkey, nextSize, textMenuItems, type TextMenuInfo, varColor } from "./textMenu";

const t = ((k: Key) => k) as (k: Key) => string;

const info: TextMenuInfo = {
	size: 24, ls: 0, bold: false, italic: true, underline: false, strike: false, font: "Arial", tt: "none",
	script: null, tshadow: false, color: "000000", align: "left", lh: 1.15, valign: "flex-start", list: null, flex: true, ranged: true,
};

function item(items: MenuItem[], label: string) {
	const it = items.find((x) => x !== "-" && x.label === label);
	if (!it || it === "-") throw new Error(label);
	return it;
}

describe("글자 크기 · 자간 단축키", () => {
	const ev = (p: Partial<{ key: string; code: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean }>) => ({ key: "", code: "", shiftKey: false, ctrlKey: true, altKey: false, ...p });
	it("한글 입력 중에도 물리 키로 글자를 키우고 자간을 줄인다", () => {
		expect(fmtHotkey(ev({ key: "ㅐ", code: "BracketRight" }))).toEqual({ cmd: "sizeStep", dir: 1 });
		expect(fmtHotkey(ev({ key: "ㅔ", code: "BracketLeft" }))).toEqual({ cmd: "sizeStep", dir: -1 });
		expect(fmtHotkey(ev({ key: ">", code: "Period", shiftKey: true }))).toEqual({ cmd: "sizeStep", dir: 1 });
		expect(fmtHotkey(ev({ key: "<", code: "Comma", shiftKey: true }))).toEqual({ cmd: "sizeStep", dir: -1 });
		expect(fmtHotkey(ev({ key: "{", code: "BracketLeft", shiftKey: true }))).toEqual({ cmd: "spaceStep", dir: -1 });
		expect(fmtHotkey(ev({ key: "}", code: "BracketRight", shiftKey: true }))).toEqual({ cmd: "spaceStep", dir: 1 });
		expect(fmtHotkey(ev({ key: "]", code: "BracketRight", ctrlKey: false }))).toBeNull();
		expect(nextSize(18, 1)).toBe(20);
		expect(nextSize(8, -1)).toBe(7);
	});
});

describe("글자 우클릭 메뉴", () => {
	it("크기 · 자간 · 굵게 · 단락을 그 명령으로 보낸다", () => {
		const sent: [string, unknown][] = [];
		const items = textMenuItems(t, info, (c, v) => sent.push([c, v ?? null]), { "--ink": "#111" }, ["Arial"], () => {});
		const size = item(items, "rbFontSize");
		item(size.sub || [], "18").run?.();
		const gap = item(items, "rbSpacing");
		item(gap.sub || [], "rbSpVTight (-3pt)").run?.();
		item(gap.sub || [], "rbSpTighter").run?.();
		const fx = item(items, "rbTextFx").sub || [];
		item(fx, "rbBold").run?.();
		item(fx, "rbItalic").run?.();
		const para = item(items, "rbParagraph");
		item(para.sub || [], "rbLineHeight 1.5").run?.();
		item(para.sub || [], "rbBullets").run?.();
		expect(sent).toEqual([
			["size", 18],
			["spacing", -3],
			["spacing", -0.5],
			["toggle", "bold"],
			["toggle", "italic"],
			["lineHeight", 1.5],
			["list", "bu"],
		]);
		expect(item(fx, "rbItalic").checked).toBe(true);
		expect(item(size.sub || [], "18").checked).toBe(true);
	});

	it("고른 글자가 없으면 잘라내기 · 복사를 끈다", () => {
		const items = textMenuItems(t, { ...info, ranged: false }, () => {}, {}, [], () => {});
		expect(item(items, "rbCut").disabled).toBe(true);
		expect(item(items, "rbCopy").disabled).toBe(true);
		expect(item(items, "rbPaste").disabled).toBeUndefined();
	});

	it("글꼴 색은 색 칸이다 — 테마 색은 변수를 따라가 실제 색으로 칠하고, 지금 색에 표시한다", () => {
		const sent: [string, unknown][] = [];
		const items = textMenuItems(t, { ...info, color: "C00000" }, (c, v) => sent.push([c, v ?? null]), { "--ink": "var(--base)", "--base": "#111111" }, [], () => {});
		const sub = item(items, "rbFontColor").sub || [];
		const ink = item(sub, "rbInk");
		expect(ink.swatch).toBe("#111111");
		ink.run?.();
		expect(sent).toEqual([["color", "var(--ink)"]]);
		expect(item(sub, "#C00000").checked).toBe(true);
		expect(item(sub, "rbStd").head).toBe(true);
		expect(sub.filter((x) => x !== "-" && x.swatch).length).toBe(13);
	});

	it("테마 변수 안의 var() 를 모두 풀어 실제 색으로 쓴다", () => {
		const vars = { "--ink": "#1D2433", "--paper": "#FFFFFF", "--muted": "color-mix(in srgb, var(--ink) 60%, var(--paper))", "--x": "var(--nope)" };
		expect(varColor(vars, "--muted")).toBe("color-mix(in srgb, #1D2433 60%, #FFFFFF)");
		expect(varColor(vars, "--x")).toBe("transparent");
	});

	it("윗단은 열두 줄 안쪽이다 — 굵게 · 기울임 같은 것은 「글자 효과」 안에 있다", () => {
		const items = textMenuItems(t, info, () => {}, { "--ink": "#111" }, ["Arial"], () => {});
		expect(items.filter((x) => x !== "-").length).toBeLessThanOrEqual(12);
		expect(items.some((x) => x !== "-" && x.label === "rbBold")).toBe(false);
	});
});

describe("nextSize — 글자 크기 칸 ↑ · ↓ · 크게 · 작게", () => {
	it("크기 목록의 다음 · 앞 크기로 간다", () => {
		expect(nextSize(18, 1)).toBe(20);
		expect(nextSize(18, -1)).toBe(16);
		expect(nextSize(10, 1)).toBe(10.5);
	});
	it("목록 사이 값은 가까운 쪽 목록 값으로 붙는다", () => {
		expect(nextSize(17, 1)).toBe(18);
		expect(nextSize(17, -1)).toBe(16);
	});
	it("목록 밖은 8pt 위로 · 1pt 아래로, 1pt 아래로는 내려가지 않는다", () => {
		expect(nextSize(96, 1)).toBe(104);
		expect(nextSize(8, -1)).toBe(7);
		expect(nextSize(1, -1)).toBe(1);
	});
});

// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({ api: { clipText: () => Promise.resolve("") } }));
import type { MenuItem } from "../components/ContextMenu";
import type { Key } from "./i18n";
import { textMenuItems, type TextMenuInfo } from "./textMenu";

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

describe("글자 우클릭 메뉴", () => {
	it("크기 · 자간 · 굵게 · 단락을 그 명령으로 보낸다", () => {
		const sent: [string, unknown][] = [];
		const items = textMenuItems(t, info, (c, v) => sent.push([c, v ?? null]), { "--ink": "#111" }, ["Arial"], () => {});
		const size = item(items, "rbFontSize");
		item(size.sub || [], "18").run?.();
		const gap = item(items, "rbSpacing");
		item(gap.sub || [], "rbSpVTight (-3pt)").run?.();
		item(gap.sub || [], "rbSpTighter").run?.();
		item(items, "rbBold").run?.();
		item(items, "rbItalic").run?.();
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
		expect(item(items, "rbItalic").checked).toBe(true);
		expect(item(size.sub || [], "18").checked).toBe(true);
	});

	it("고른 글자가 없으면 잘라내기 · 복사를 끈다", () => {
		const items = textMenuItems(t, { ...info, ranged: false }, () => {}, {}, [], () => {});
		expect(item(items, "rbCut").disabled).toBe(true);
		expect(item(items, "rbCopy").disabled).toBe(true);
		expect(item(items, "selectAll").disabled).toBeUndefined();
	});
});

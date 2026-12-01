// @vitest-environment happy-dom
// 선택 창 — 숨기기(data-hide) · 이름(data-name)을 원본 HTML 에 되쓴다 (edits.ts attr)
import { describe, expect, it } from "vitest";
import { applyOpText, isRibbonAttr } from "./edits";

const SRC = `<!doctype html><html><body><section class="slide"><div style="position:absolute">가</div></section></body></html>`;

describe("선택 창 되쓰기", () => {
	it("숨기기 · 이름을 쓰고 지운다", () => {
		const hid = applyOpText(SRC, [0], { t: "attr", attrs: { "data-hide": "", "data-name": "빨간 원" } })!;
		expect(hid).toContain(`data-hide=""`);
		expect(hid).toContain(`data-name="빨간 원"`);
		const back = applyOpText(hid, [0], { t: "attr", attrs: { "data-hide": null, "data-name": null } })!;
		expect(back).not.toContain("data-hide");
		expect(back).not.toContain("data-name");
	});
	it("선택 창 밖 속성은 받지 않는다", () => {
		expect(isRibbonAttr("data-hide") && isRibbonAttr("data-name")).toBe(true);
		expect(isRibbonAttr("data-hidden")).toBe(false);
		expect(applyOpText(SRC, [0], { t: "attr", attrs: { onclick: "x()" } })).toBeNull();
	});
});

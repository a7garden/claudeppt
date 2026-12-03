// @vitest-environment happy-dom
// 계층 고르기 · 자동 레이아웃 메뉴 (2026.12.03) — 개체 이름 짓기와 「자동 레이아웃」 메뉴가 고른 틀의 값대로 서는지
import { describe, expect, it } from "vitest";
import type { MenuItem } from "./ContextMenu";
import { layoutItems, type SelInfo } from "./Ribbon";
import { objLabel } from "./SelPane";

const t = ((k: string) => k) as unknown as Parameters<typeof objLabel>[1];
const info = (over: Partial<SelInfo>) => ({ tag: "div", editing: false, box: true, abs: true, count: 1, groupable: false, grouped: false, ...over }) as SelInfo;
const items = (list: MenuItem[]) => list.filter((x): x is Exclude<MenuItem, "-"> => x !== "-");

describe("objLabel", () => {
	it("붙인 이름 · 글은 그대로, 여러 개체를 품은 상자는 짜임 · 첫 글, 없으면 종류 + 번호", () => {
		expect(objLabel("제목", t)).toBe("제목");
		expect(objLabel({ kind: "grid", i: 2, of: "첫째 카드" }, t)).toBe("obj_grid · 첫째 카드");
		expect(objLabel({ kind: "shape", i: 3 }, t)).toBe("obj_shape 3");
	});
});

describe("layoutItems", () => {
	it("우클릭은 쓸 수 있는 것만 — 묶을 수 없고 틀도 아니면 비어 있다", () => {
		expect(layoutItems(t, info({}), () => {})).toEqual([]);
	});
	it("정렬 메뉴는 못 쓰는 것도 흐리게 둔다", () => {
		const list = items(layoutItems(t, info({}), () => {}, true));
		expect(list.map((x) => [x.label, x.disabled])).toEqual([["rbFrameWrap", true], ["rbAutoLayout", true]]);
	});
	it("묶기는 방향을 실어 보낸다", () => {
		const sent: unknown[] = [];
		const [wrap] = items(layoutItems(t, info({ framable: true, count: 2 }), (c, v) => sent.push([c, v])));
		for (const x of items(wrap.sub!)) x.run!();
		expect(sent).toEqual([["frame", "auto"], ["frame", "row"], ["frame", "col"], ["frame", "grid"]]);
	});
	it("고른 틀의 방향 · 맞춤 · 간격에 표시가 서고, 지금 간격이 기본 목록에 없으면 끼운다", () => {
		const sent: unknown[] = [];
		const [lay] = items(layoutItems(t, info({ layout: { dir: "col", gap: 20, align: "center", cols: 0 } }), (c, v) => sent.push([c, v])));
		const sub = items(lay.sub!);
		expect(sub.filter((x) => x.checked).map((x) => x.label)).toEqual(["rbLayCol", "rbLayMiddle", "rbLayGap"]);
		expect(sub.map((x) => x.label)).toContain("rbLayLeft");
		expect(sub.filter((x) => x.label === "rbLayGap")).toHaveLength(7);
		sub.find((x) => x.label === "rbLayStretch")!.run!();
		expect(sent).toEqual([["frameSet", { align: "stretch" }]]);
	});
	it("격자면 열 수를 고른다", () => {
		const [lay] = items(layoutItems(t, info({ layout: { dir: "grid", gap: 16, align: "stretch", cols: 3 } }), () => {}));
		const cols = items(lay.sub!).filter((x) => x.label === "rbLayCols");
		expect(cols).toHaveLength(6);
		expect(cols.findIndex((x) => x.checked)).toBe(2);
	});
});

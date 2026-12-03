// @vitest-environment happy-dom
// 쪽 목록 여러 개 고르기 (railSel.ts) · 옮기기 · 지우기가 화면에 먼저 들어가고 파일은 뒤에서 쓰인다 (store putDeck) (npm test)
import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, string>();
let failWrite = false;
vi.mock("./api", () => ({
	api: new Proxy({
		readText: async (_d: string, f: string) => { if (!files.has(f)) throw new Error("none"); return files.get(f)!; },
		writeText: async (_d: string, f: string, t: string) => { if (failWrite) throw new Error("쓰기 실패"); files.set(f, t); },
	} as Record<string, unknown>, { get: (o, k) => o[k as string] ?? (async () => null) }),
	deckUrl: () => "",
}));

import { useDeck } from "./store";
import { pickedIds, pickSlides, useRailSel } from "./railSel";

const order = ["a", "b", "c", "d", "e"];

describe("pickSlides", () => {
	it("그냥 누르면 그 쪽 하나 · 기준이 된다", () => {
		expect(pickSlides(order, { ids: ["a", "b"], anchor: "a" }, "d", "one")).toEqual({ ids: ["d"], anchor: "d", current: "d" });
	});
	it("Ctrl 은 넣고 빼고, 고른 것은 목차 차례로 둔다", () => {
		const r = pickSlides(order, { ids: ["d"], anchor: "d" }, "b", "toggle");
		expect(r).toEqual({ ids: ["b", "d"], anchor: "b", current: "b" });
		// 뺀 쪽에서 가장 가까운 고른 쪽이 지금 쪽
		expect(pickSlides(order, { ids: ["a", "c", "e"], anchor: "a" }, "c", "toggle")).toMatchObject({ ids: ["a", "e"], current: "a" });
		// 마지막 하나는 빼지 않는다
		expect(pickSlides(order, { ids: ["c"], anchor: "c" }, "c", "toggle").ids).toEqual(["c"]);
	});
	it("Shift 는 기준부터 누른 쪽까지 (위로도)", () => {
		expect(pickSlides(order, { ids: ["b"], anchor: "b" }, "d", "range")).toEqual({ ids: ["b", "c", "d"], anchor: "b", current: "d" });
		expect(pickSlides(order, { ids: ["b", "c", "d"], anchor: "d" }, "a", "range").ids).toEqual(["a", "b", "c", "d"]);
		// 기준이 지워졌으면 그 쪽 하나
		expect(pickSlides(order, { ids: [], anchor: "z" }, "c", "range").ids).toEqual(["c"]);
	});
});

const deckOf = (ids: string[]) => ({ format: "claudeppt/1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css", created: "", slides: ids.map((id) => ({ id, file: `slides/${id}.html` })) });
const now = () => useDeck.getState().deck!.slides.map((s) => s.id);
const onDisk = () => (JSON.parse(files.get("deck.json")!) as { slides: { id: string }[] }).slides.map((s) => s.id);
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("옮기기 · 지우기", () => {
	beforeEach(() => {
		failWrite = false;
		files.clear();
		const d = deckOf(order);
		files.set("deck.json", JSON.stringify(d));
		useDeck.setState({ dir: "d", deck: d as never, current: 0 });
		useRailSel.setState({ ids: [], anchor: null });
	});

	it("차례와 지금 쪽이 부른 자리에서 한 번에 바뀌고, 파일은 뒤따른다", async () => {
		useDeck.getState().moveSlides(["c"], 5);
		// 파일을 쓰기 전에 화면은 이미 새 차례 — 지금 쪽은 옮긴 쪽
		expect(now()).toEqual(["a", "b", "d", "e", "c"]);
		expect(useDeck.getState().current).toBe(4);
		expect(onDisk()).toEqual(order);
		await vi.waitFor(() => expect(onDisk()).toEqual(["a", "b", "d", "e", "c"]));
	});

	it("고른 여러 쪽을 목차 차례대로 함께 옮긴다", async () => {
		useDeck.getState().moveSlides(["b", "d"], 0);
		expect(now()).toEqual(["b", "d", "a", "c", "e"]);
		await vi.waitFor(() => expect(onDisk()).toEqual(["b", "d", "a", "c", "e"]));
	});

	it("쓰기가 실패하면 파일 그대로 되돌린다", async () => {
		const notify = vi.fn();
		useDeck.setState({ notify } as never);
		failWrite = true;
		useDeck.getState().moveSlides(["a"], 3);
		expect(now()).toEqual(["b", "c", "a", "d", "e"]);
		await vi.waitFor(() => expect(now()).toEqual(order));
		expect(useDeck.getState().current).toBe(0);
		expect(notify).toHaveBeenCalled();
	});

	it("pickedIds 는 지금 쪽이 고른 것 밖이면 지금 쪽 하나", async () => {
		useRailSel.setState({ ids: ["b", "d"], anchor: "b" });
		useDeck.setState({ current: 3 });
		expect(pickedIds()).toEqual(["b", "d"]);
		useDeck.setState({ current: 0 });
		expect(pickedIds()).toEqual(["a"]);
		useDeck.setState({ current: 1 });
		useDeck.getState().removeSlides(pickedIds());
		expect(now()).toEqual(["a", "c", "e"]);
		await settle();
	});
});

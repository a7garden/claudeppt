// @vitest-environment happy-dom
// 핀 되돌리기 — 핀 꽂기 · 지우기 · 메모 · 해결이 쪽 고치기와 한 줄로 Ctrl+Z · Ctrl+Y 된다 (npm test)
import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, string>();
vi.mock("./api", () => ({
	api: new Proxy({
		readText: async (_d: string, f: string) => { if (!files.has(f)) throw new Error("none"); return files.get(f)!; },
		writeText: async (_d: string, f: string, t: string) => void files.set(f, t),
	} as Record<string, unknown>, { get: (o, k) => o[k as string] ?? (async () => null) }),
	deckUrl: () => "",
}));

import { useDeck } from "./store";

const page = (body: string) => `<!doctype html><html><head></head><body><section class="slide">${body}</section></body></html>`;
const st = () => useDeck.getState();
const ids = () => st().pins.map((p) => p.id);

describe("핀 되돌리기", () => {
	beforeEach(async () => {
		files.clear();
		files.set("s/1.html", page(`<h1>Alpha</h1>`));
		useDeck.setState({ dir: "D", pins: [], preview: null, deck: { format: "1", title: "t", size: { w: 1280, h: 720 }, theme: "theme.css", created: "", updated: "", slides: [{ id: "a", file: "s/1.html" }] } as never });
		// 앞 시험의 걸음을 비운다 — 되돌릴 것이 없을 때까지
		for (let i = 0; i < 50 && (st().hist.u || st().hist.r); i++) await (st().hist.u ? st().undo() : st().redo());
		useDeck.setState({ pins: [] });
	});

	it("꽂은 핀을 Ctrl+Z 로 걷고 Ctrl+Y 로 다시 꽂는다", async () => {
		const id = st().addPin({ slide: "a", x: 10, y: 10, text: "" });
		expect(ids()).toEqual([id]);
		await st().undo();
		expect(ids()).toEqual([]);
		await st().redo();
		expect(ids()).toEqual([id]);
	});

	it("지운 핀은 제 차례로 돌아오고, 메모 · 해결도 한 걸음씩 되돌린다", async () => {
		const a = st().addPin({ slide: "a", x: 1, y: 1, text: "" });
		const b = st().addPin({ slide: "a", x: 2, y: 2, text: "" });
		st().updatePin(a, "크게");
		st().resolvePin(b, true);
		st().removePin(a);
		expect(ids()).toEqual([b]);
		await st().undo();
		expect(ids()).toEqual([a, b]);
		expect(st().pins[0].text).toBe("크게");
		await st().undo();
		expect(st().pins[1].done).toBeUndefined();
		await st().undo();
		expect(st().pins[0].text).toBe("");
	});

	it("여러 요소를 한 번에 지운 것은 Ctrl+Z 한 번에 돌아오고 Ctrl+Y 로 다시 지워진다", async () => {
		files.set("s/1.html", page(`<h1>Alpha</h1><p>Beta</p>`));
		const before = files.get("s/1.html");
		// 앞의 것을 지운 뒤의 길 — 런타임 removeSel 이 하나씩 지우며 다시 재는 길과 같다
		await st().applyDirect("a", [], { t: "batch", ops: [{ path: [0], op: { t: "remove" } }, { path: [0], op: { t: "remove" } }] });
		expect(files.get("s/1.html")).not.toContain("Alpha");
		expect(files.get("s/1.html")).not.toContain("Beta");
		expect(st().hist.u).toBe(1);
		await st().undo();
		expect(files.get("s/1.html")).toBe(before);
		await st().redo();
		expect(files.get("s/1.html")).not.toContain("Alpha");
		expect(files.get("s/1.html")).not.toContain("Beta");
	});

	it("쪽 고치기와 핀이 한 일 차례대로 되돌려진다", async () => {
		const before = files.get("s/1.html");
		await st().applyDirect("a", [0], { t: "edit", html: "Beta" });
		const id = st().addPin({ slide: "a", x: 1, y: 1, text: "" });
		await st().undo();
		expect(ids()).toEqual([]);
		expect(files.get("s/1.html")).not.toBe(before);
		await st().undo();
		expect(files.get("s/1.html")).toBe(before);
		expect(id).toBeTruthy();
	});

	it("그 사이 보낸(사라진) 핀의 걸음은 건너뛰고 그 앞 걸음을 되돌린다 · CLI 가 걷은 핀은 걸음이 아니다", async () => {
		const a = st().addPin({ slide: "a", x: 1, y: 1, text: "" });
		const b = st().addPin({ slide: "a", x: 2, y: 2, text: "" });
		// Claude 에게 보내면 핀 목록에서 바로 빠진다 (send)
		useDeck.setState({ pins: st().pins.filter((p) => p.id !== b) });
		await st().undo();
		expect(ids()).toEqual([]);
		const c = st().addPin({ slide: "a", x: 3, y: 3, text: "" });
		const u = st().hist.u;
		st().removePin(c, undefined, true);
		expect(st().hist.u).toBe(u);
		expect(a).not.toBe(c);
	});
});

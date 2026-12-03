// @vitest-environment happy-dom
// 보는 사람 화면 맞추기 — 발표자 보기(Show.tsx)가 보내는 사건 · 보는 사람 화면(Audience.tsx)이 그리는 것 (npm test).
// 실제 두 번째 창(audience.rs)은 띄우지 않는다: Tauri 사건을 흉내 낸 한 통로로 두 쪽을 잇는다
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const bus = vi.hoisted(() => {
	(globalThis as any).__TAURI_INTERNALS__ = {}; // transport.remote = false — 앱 창처럼
	const handlers = new Map<string, ((e: { payload: unknown }) => void)[]>();
	const sent: { to: string; name: string; payload: any }[] = [];
	return {
		handlers, sent,
		fire: (name: string, payload?: unknown) => (handlers.get(name) || []).forEach((h) => h({ payload })),
	};
});
vi.mock("@tauri-apps/api/event", () => ({
	listen: async (name: string, h: (e: { payload: unknown }) => void) => {
		bus.handlers.set(name, [...(bus.handlers.get(name) || []), h]);
		return () => bus.handlers.set(name, (bus.handlers.get(name) || []).filter((x) => x !== h));
	},
	emit: async (name: string, payload?: unknown) => { bus.sent.push({ to: "*", name, payload }); },
	emitTo: async (to: string, name: string, payload?: unknown) => { bus.sent.push({ to, name, payload }); },
}));
const opened = vi.hoisted(() => ({ open: 0, close: 0 }));
vi.mock("../lib/api", () => ({ api: { audienceOpen: async () => { opened.open++; return true; }, audienceClose: async () => { opened.close++; } } }));
const frames = vi.hoisted(() => [] as { file: string; onPlay?: (w: Window) => void }[]);
vi.mock("./Workspace", () => ({ SlideFrame: (p: { file: string; onPlay?: (w: Window) => void }) => { frames.push(p); return null; } }));
vi.mock("../lib/store", async () => {
	const { create } = await import("zustand");
	const useDeck = create<any>()((set, get) => ({
		id: "d1",
		deck: { size: { w: 1280, h: 720 }, slides: [{ id: "a", file: "a.html" }, { id: "b", file: "b.html", transition: { kind: "fade", dur: 0.7 } }] },
		current: 0, rev: {}, frames: new Set(),
		setCurrent: (i: number) => set({ current: Math.max(0, Math.min(i, get().deck.slides.length - 1)) }),
	}));
	return { useDeck };
});
vi.mock("../lib/i18n", () => ({ useT: () => (k: string) => k }));

import { useDeck } from "../lib/store";
import Audience from "./Audience";
import { SlideShow, startShow, useView } from "./Show";
import { useShowTools } from "./ShowTools";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const toAud = () => bus.sent.filter((m) => m.to === "audience").map((m) => m.payload);

afterEach(() => { bus.sent.length = 0; frames.length = 0; });

describe("발표자 보기 → 보는 사람 화면", () => {
	it("창을 열고, 뜨면 지금 쪽을 보내고, 넘기면 전환과 함께 다음 쪽 · 끝 화면 · 닫으면 창을 닫는다", async () => {
		const host = document.createElement("div");
		const root = createRoot(host);
		useDeck.getState().setCurrent(0);
		startShow(0, true);
		await act(async () => root.render(<SlideShow />));
		await tick();
		expect(opened.open).toBe(1);
		bus.fire("audience-ready");
		expect(toAud().at(-1)).toMatchObject({ t: "ended", on: false });
		expect(toAud().find((m) => m.t === "slide")).toMatchObject({ t: "slide", id: "d1", slide: { id: "a" }, from: null, dir: 1 });
		// 보는 사람 화면에서 누른 → 는 발표자 보기에서 누른 것과 같다
		await act(async () => bus.fire("audience-key", { d: 1 }));
		expect(useDeck.getState().current).toBe(1);
		expect(toAud().filter((m) => m.t === "slide").at(-1)).toMatchObject({ slide: { id: "b" }, from: { id: "a" }, dir: 1 });
		await act(async () => bus.fire("audience-key", { d: 1 }));
		expect(toAud().at(-1)).toMatchObject({ t: "ended", on: true });
		await act(async () => bus.fire("audience-key", { esc: true }));
		expect(useView.getState().show).toBe(false);
		act(() => root.unmount());
		await tick();
		expect(opened.close).toBe(1);
	});
});

describe("보는 사람 화면", () => {
	it("뜨자마자 알리고, 받은 쪽을 그리며, 애니메이션 묶음을 그 쪽 창에 넘긴다 · 키는 돌려보낸다", async () => {
		const host = document.createElement("div");
		const root = createRoot(host);
		await act(async () => root.render(<Audience />));
		await tick();
		expect(bus.sent.some((m) => m.name === "audience-ready")).toBe(true);
		await act(async () => bus.fire("audience", { t: "slide", id: "d1", size: { w: 1280, h: 720 }, slide: { id: "b", file: "b.html" }, rev: 0, from: null, fromRev: 0, dir: 1 }));
		const f = frames.filter((x) => x.file === "b.html").at(-1)!;
		expect(f).toBeTruthy();
		const posted: any[] = [];
		const win = { postMessage: (m: unknown) => posted.push(m) } as unknown as Window;
		f.onPlay!(win);
		const anims = () => posted.filter((m) => m.t === "anim");
		expect(anims().at(-1)).toMatchObject({ t: "anim", shown: 0, play: false });
		// 다 그려졌다는 답(settle)이 올 때까지 새 쪽 층은 투명하다 — 흰 바탕이 번쩍이지 않게
		expect(posted.at(-1)).toMatchObject({ t: "settle" });
		expect(host.querySelector(".show-layer")!.className).toContain("show-wait");
		await act(async () => bus.fire("audience", { t: "anim", shown: 1, play: true }));
		expect(anims().at(-1)).toMatchObject({ t: "anim", shown: 1, play: true });
		await act(async () => { dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" })); });
		expect(bus.sent.filter((m) => m.name === "audience-key").at(-1)!.payload).toEqual({ d: -1 });
		act(() => root.unmount());
	});
});

describe("쇼 중 도구 → 보는 사람 화면", () => {
	it("발표자 보기의 잉크 · 검은 화면을 보내고, 보는 사람 화면은 그 잉크 · 레이저 · 화면을 그린다", async () => {
		const host = document.createElement("div");
		const root = createRoot(host);
		useDeck.getState().setCurrent(0);
		startShow(0, true);
		await act(async () => root.render(<SlideShow />));
		await tick();
		bus.fire("audience-ready");
		expect(toAud().filter((m) => m.t === "tools").at(-1)).toMatchObject({ strokes: [], screen: null });
		await act(async () => useShowTools.getState().setInk("a", [{ tool: "pen", color: "#e81123", w: 3, pts: [[1, 1], [9, 9]] }]));
		await act(async () => useShowTools.getState().set({ screen: "black" }));
		const last = toAud().filter((m) => m.t === "tools").at(-1);
		expect(last.strokes.length).toBe(1);
		expect(last.screen).toBe("black");
		act(() => root.unmount());
		await tick();
		useShowTools.getState().set({ keepAsk: null });

		// 보는 사람 화면
		const h2 = document.createElement("div");
		const r2 = createRoot(h2);
		await act(async () => r2.render(<Audience />));
		await tick();
		await act(async () => bus.fire("audience", { t: "slide", id: "d1", size: { w: 1280, h: 720 }, slide: { id: "a", file: "a.html" }, rev: 0, from: null, fromRev: 0, dir: 1 }));
		await act(async () => bus.fire("audience", last));
		const painted = frames.length;
		await act(async () => bus.fire("audience", { t: "laser", p: [100, 100] }));
		expect(frames.length).toBe(painted);
		expect(h2.querySelectorAll(".show-ink-svg path").length).toBe(1);
		expect(h2.querySelector(".show-laser")).not.toBeNull();
		expect(h2.querySelector(".show-screen.black")).not.toBeNull();
		act(() => r2.unmount());
	});
});

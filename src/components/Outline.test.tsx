// @vitest-environment happy-dom
// 개요 보기 — 줄 고치기 · Enter · 올리기(Shift+Tab) · 내리기(Tab) · 빈 줄 지우기가 쪽 HTML · deck.json 에 쓰이는지 (파일은 메모리)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

const page = (body: string) => `<!doctype html>\n<html><head></head><body><section class="slide" data-layout="titleContent">${body}</section></body></html>`;
const files: Record<string, string> = {};
const reset = () => {
	for (const k of Object.keys(files)) delete files[k];
	files["slides/a.html"] = page(`<div data-ph="title">첫 쪽</div><div data-ph="body"><ul><li>하나</li><li>둘</li></ul></div>`);
	files["slides/b.html"] = page(`<div data-ph="title">둘째 쪽</div><div data-ph="body"><p>본문</p></div>`);
};
reset();

vi.mock("../lib/api", () => ({
	api: {
		readText: async (_d: string, f: string) => { if (!(f in files)) throw new Error("none"); return files[f]; },
		writeText: async (_d: string, f: string, t: string) => { files[f] = t; },
	},
}));
vi.mock("../lib/transport", () => ({ remote: false }));
vi.mock("../lib/i18n", () => ({ useT: () => (k: string) => k, tNow: (k: string) => k }));
vi.mock("../lib/settings", () => ({ useSettings: { getState: () => ({ s: { lang: "ko" } }) }, templateOf: () => ({}) }));
vi.mock("../lib/store", async () => {
	const { create } = await import("zustand");
	const useDeck = create<any>()((set, get) => ({
		dir: "d", rev: {}, current: 0, preview: null, frames: new Set(),
		deck: { size: { w: 1280, h: 720 }, slides: [{ id: "a", file: "slides/a.html", layout: "titleContent" }, { id: "b", file: "slides/b.html", layout: "titleContent" }] },
		setCurrent: (i: number) => set({ current: i }),
		notify: vi.fn(),
		writeFiles: async (fs: { file: string; text: string }[]) => {
			for (const f of fs) files[f.file] = f.text;
			if (fs.some((f) => f.file === "deck.json")) set({ deck: JSON.parse(files["deck.json"]) });
			// 감시가 쪽을 다시 읽는 것과 같게 rev 를 올린다
			set({ rev: Object.fromEntries(get().deck.slides.map((s: any) => [s.id, (get().rev[s.id] || 0) + 1])) });
			return fs.length;
		},
		addSlide: vi.fn(),
	}));
	return { useDeck };
});

import { useDeck } from "../lib/store";
import { Outline } from "./Outline";

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); });
async function mount() {
	const host = document.createElement("div");
	document.body.append(host);
	const root = createRoot(host);
	await act(async () => root.render(<Outline />));
	await flush();
	return { host, root, line: (k: string) => host.querySelector<HTMLElement>(`[data-k="${k}"]`)! };
}
const key = (el: HTMLElement, k: string, shift = false) => act(async () => { el.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey: shift, bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });

describe("개요 보기", () => {
	it("줄을 읽어 보이고, 고친 글을 칸을 떠날 때 쓴다", async () => {
		reset();
		const { line, root } = await mount();
		expect(line("a:0").textContent).toBe("첫 쪽");
		expect(line("a:2").textContent).toBe("둘");
		line("a:0").textContent = "바꾼 제목";
		await act(async () => { line("a:0").dispatchEvent(new FocusEvent("focusout", { bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });
		expect(files["slides/a.html"]).toContain(">바꾼 제목</div>");
		act(() => root.unmount());
	});
	it("본문에서 Enter — 다음 줄 · 빈 줄 Backspace — 지운다", async () => {
		reset();
		const { line, root } = await mount();
		await key(line("a:1"), "Enter");
		await flush();
		expect(files["slides/a.html"]).toContain("<li>하나</li><li></li><li>둘</li>");
		await key(line("a:2"), "Backspace");
		await flush();
		expect(files["slides/a.html"]).toContain("<li>하나</li><li>둘</li>");
		act(() => root.unmount());
	});
	it("Tab · Shift+Tab — 본문 줄의 글머리 수준을 내리고 올린다", async () => {
		reset();
		const { line, root } = await mount();
		await key(line("a:2"), "Tab");
		await flush();
		expect(files["slides/a.html"]).toContain("<ul><li>하나</li><ul><li>둘</li></ul></ul>");
		await key(line("a:2"), "Tab", true);
		await flush();
		expect(files["slides/a.html"]).toContain("<ul><li>하나</li><li>둘</li></ul>");
		// 첫 수준에서 Shift+Tab 은 새 슬라이드 (아래 시험) — 수준 바꾸기로 새 쪽이 생기지 않았다
		expect((useDeck.getState().deck as any).slides).toHaveLength(2);
		act(() => root.unmount());
	});
	it("Shift+Tab — 본문 줄을 다음 새 슬라이드 제목으로", async () => {
		reset();
		const { line, root } = await mount();
		await key(line("a:2"), "Tab", true);
		await flush();
		const d = useDeck.getState().deck as any;
		expect(d.slides.map((s: any) => s.id)[0]).toBe("a");
		expect(d.slides).toHaveLength(3);
		expect(files["slides/a.html"]).not.toContain("<li>둘</li>");
		expect(files[d.slides[1].file]).toContain("둘");
		act(() => root.unmount());
	});
	it("Tab — 제목을 앞 쪽 본문으로 내리고 그 쪽을 뺀다", async () => {
		reset();
		useDeck.setState({ deck: { size: { w: 1280, h: 720 }, slides: [{ id: "a", file: "slides/a.html" }, { id: "b", file: "slides/b.html" }] } as any, rev: {} });
		const { line, root } = await mount();
		await key(line("b:0"), "Tab");
		await flush();
		expect((useDeck.getState().deck as any).slides.map((s: any) => s.id)).toEqual(["a"]);
		expect(files["slides/a.html"]).toContain("<li>둘째 쪽</li><li>본문</li>");
		act(() => root.unmount());
	});
});

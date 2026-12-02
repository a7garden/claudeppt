// @vitest-environment happy-dom
// 만들 방향 바꾸기 (2026.12.02) — 바꾸면 지금 슬라이드는 그대로라고 알리고, 「기존 슬라이드도 바꾸기」를 누를 때만 그 방향의 변환 요청을 보낸다
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));
vi.mock("../lib/api", () => ({ api: {}, join: (...p: string[]) => p.join("\\") }));
vi.mock("../lib/transport", () => ({ remote: false }));
vi.mock("../lib/i18n", () => ({ useT: () => (k: string) => k, tNow: (k: string) => k }));
vi.mock("../lib/store", async () => {
	const { create } = await import("zustand");
	const useDeck = create<any>()((set) => ({
		dir: "d", busy: null, running: null,
		deck: { title: "t", size: { w: 1280, h: 720 }, slides: [{ id: "a", file: "slides/a.html" }] },
		saveDeck: vi.fn(async (d: any) => set({ deck: d })),
		notify: vi.fn(),
		send: vi.fn(async () => {}),
	}));
	return { useDeck, me: () => "나", verOf: () => null };
});

import { useDeck } from "../lib/store";
import { DeckMenu } from "./DeckActions";

async function pick(label: string) {
	const host = document.createElement("div");
	document.body.append(host);
	const root = createRoot(host);
	await act(async () => root.render(<DeckMenu titleRef={createRef()} />));
	await act(async () => host.querySelector<HTMLButtonElement>(".deck-menu > button")!.click());
	const item = [...host.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')].find((b) => b.textContent!.startsWith(label))!;
	await act(async () => item.click());
	act(() => root.unmount());
}

describe("만들 방향 바꾸기", () => {
	it("웹 우선으로 바꾸면 지금 슬라이드는 그대로라고 알리고, 단추를 눌러야 변환 요청을 보낸다", async () => {
		const st = useDeck.getState() as any;
		await pick("targetWeb");
		expect(st.saveDeck).toHaveBeenCalledWith(expect.objectContaining({ target: "web" }));
		expect(st.send).not.toHaveBeenCalled();
		const [text, kind, opt] = st.notify.mock.calls.at(-1);
		expect([text, kind]).toEqual(["targetWebDone", "ok"]);
		expect(opt.action.label).toBe("targetConvert");
		opt.action.run();
		expect(st.send).toHaveBeenCalledWith("targetConvertWeb");
	});

	it("PowerPoint 편집 우선으로 되돌리면 target 을 지우고 PowerPoint 쪽 변환 요청을 단다", async () => {
		const st = useDeck.getState() as any;
		st.send.mockClear();
		await pick("targetPptx");
		expect("target" in (useDeck.getState() as any).deck).toBe(false);
		const [text, , opt] = st.notify.mock.calls.at(-1);
		expect(text).toBe("targetPptxDone");
		opt.action.run();
		expect(st.send).toHaveBeenCalledWith("targetConvertPptx");
	});
});

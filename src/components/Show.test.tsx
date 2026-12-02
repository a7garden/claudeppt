// @vitest-environment happy-dom
// 확대 걸음 · 슬라이드 쇼 키 (npm test). 슬라이드 창은 그리지 않는다
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./Workspace", () => ({
	SlideFrame: () => {
		const g = globalThis as { __slidePaints?: number };
		g.__slidePaints = (g.__slidePaints || 0) + 1;
		return null;
	},
}));
vi.mock("../lib/store", async () => {
	const { create } = await import("zustand");
	const useDeck = create<{ deck: unknown; current: number; rev: Record<string, number>; setCurrent: (i: number) => void }>()((set, get) => ({
		deck: { size: { w: 1280, h: 720 }, slides: [{ id: "a", file: "a.html" }, { id: "b", file: "b.html" }, { id: "c", file: "c.html" }] },
		current: 0,
		rev: {},
		setCurrent: (i) => set({ current: Math.max(0, Math.min(i, (get().deck as { slides: unknown[] }).slides.length - 1)) }),
	}));
	return { useDeck };
});
vi.mock("../lib/i18n", () => ({ useT: () => (k: string) => k }));

import { useDeck } from "../lib/store";
import { nextZoom, SlideShow, stageAt, startShow, useLiveZoom, useView, wheelZoom, zoomStep } from "./Show";
import { useShowTools } from "./ShowTools";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("확대 걸음 (nextZoom · wheelZoom · zoomStep)", () => {
	afterEach(() => { vi.useRealTimers(); useView.getState().setZoom(null); });

	it("맞춤에서 한 걸음씩 오르내린다", () => {
		expect(nextZoom(1, 0.6, 0.6)).toBe(0.66);
		expect(nextZoom(1, 0.66, 0.6)).toBe(0.75);
	});

	it("맞춤 배율을 지나가면 맞춤에서 한 번 멈춘다", () => {
		expect(nextZoom(-1, 0.66, 0.6)).toBeNull();
		expect(wheelZoom(0.62, 0.6, 100)).toBeNull();
		// 맞춤에서 다시 굴리면 그대로 지나간다
		expect(wheelZoom(0.6, 0.6, 100)).toBeLessThan(0.6);
	});

	it("Ctrl+휠은 굴린 양만큼 잘게 옮긴다 — 터치패드의 작은 양은 한 걸음씩 뛰지 않는다", () => {
		const small = wheelZoom(1, 0.6, -4)!;
		expect(small).toBeGreaterThan(1);
		expect(small).toBeLessThan(1.01);
		expect(wheelZoom(1, 0.6, -100)).toBeCloseTo(Math.exp(0.18), 5);
		expect(wheelZoom(4, 0.6, -100)).toBe(4);
	});

	it("움직이는 동안은 보이는 배율만 바뀌고, 멈춘 뒤 한 번만 실제 배율로 정한다", () => {
		vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] });
		const seen: (number | null)[] = [];
		const off = useView.subscribe((s) => seen.push(s.zoom));
		zoomStep(1, 0.6);
		vi.advanceTimersByTime(16);
		const mid = useLiveZoom.getState().k!;
		expect(mid).toBeGreaterThan(0.6);
		expect(mid).toBeLessThan(0.66);
		expect(useView.getState().zoom).toBeNull();
		vi.advanceTimersByTime(1000);
		expect(useView.getState().zoom).toBe(0.66);
		expect(useLiveZoom.getState().k).toBeNull();
		// 실제 배율은 가운데 값 없이 한 번만 바뀌었다 — 슬라이드 창이 프레임마다 다시 그리지 않는다
		expect(seen).toEqual([0.66]);
		off();
		// 맞춤으로 돌아가면 끝은 「맞춤」(null)이다
		zoomStep(-1, 0.6);
		vi.advanceTimersByTime(1000);
		expect(useView.getState().zoom).toBeNull();
	});

	it("움직이는 중에 바로 정한 배율이 이긴다", () => {
		vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] });
		zoomStep(1, 0.6);
		vi.advanceTimersByTime(16);
		useView.getState().setZoom(2);
		vi.advanceTimersByTime(1000);
		expect(useView.getState().zoom).toBe(2);
		expect(useLiveZoom.getState().k).toBeNull();
	});
});

describe("무대 자리 (stageAt)", () => {
	// 무대 800 × 500, 쪽 1280 × 720, 여백 36 · 아래 60
	const at = (k: number, a: Parameters<typeof stageAt>[7]) => stageAt(k, 800, 500, 1280, 720, 36, 60, a);

	it("쪽이 무대보다 작으면 가운데에 두고 굴리지 않는다", () => {
		const p = at(0.5, { sx: 100, sy: 100, cx: 10, cy: 10 });
		expect([p.sx, p.sy, p.sl, p.st]).toEqual([false, false, 0, 0]);
		expect(p.left).toBe((800 - 640) / 2);
	});

	it("크면 기준점이 무대 화면의 같은 자리에 오게 굴린다", () => {
		const p = at(2, { sx: 640, sy: 360, cx: 400, cy: 250 });
		// 쪽 (640, 360) 의 화면 자리 = left + 640·2 − sl
		expect(p.left + 640 * 2 - p.sl).toBe(400);
		expect(p.top + 360 * 2 - p.st).toBe(250);
	});

	it("굴릴 수 있는 끝을 넘지 않는다", () => {
		const p = at(2, { sx: 0, sy: 0, cx: 700, cy: 450 });
		expect([p.sl, p.st]).toEqual([0, 0]);
		const q = at(2, { sx: 1280, sy: 720, cx: 0, cy: 0 });
		expect(q.sl).toBe(1280 * 2 + 72 - 800);
		expect(q.st).toBe(720 * 2 + 36 + 60 - 500);
	});
});

describe("슬라이드 쇼", () => {
	const key = (k: string) => act(() => { dispatchEvent(new KeyboardEvent("keydown", { key: k })); });

	it("→ 다음 · ← 이전 · 끝 화면 다음에 닫힌다 · 숫자+Enter 로 그 쪽", async () => {
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		startShow(0);
		expect(useView.getState().show).toBe(true);
		await act(async () => root.render(<SlideShow />));
		await key("ArrowRight");
		expect(useDeck.getState().current).toBe(1);
		await key("ArrowLeft");
		expect(useDeck.getState().current).toBe(0);
		await key("3");
		await key("Enter");
		expect(useDeck.getState().current).toBe(2);
		await key(" ");
		expect(host.querySelector(".show-end")).not.toBeNull();
		await key(" ");
		expect(useView.getState().show).toBe(false);
		act(() => root.unmount());
	});

	it("다음 시간 후가 지나면 다음 쪽으로 넘어가고, 그 전에는 그대로다", async () => {
		vi.useFakeTimers();
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		const saved = useDeck.getState().deck as { slides: unknown[] };
		useDeck.setState({
			deck: { size: { w: 1280, h: 720 }, slides: [{ id: "a", file: "a.html", transition: { kind: "fade", dur: 0.5, after: 1 } }, { id: "b", file: "b.html" }] },
			current: 0,
		} as never);
		startShow(0, false);
		try {
			await act(async () => root.render(<SlideShow />));
			await act(async () => { vi.advanceTimersByTime(1499); });
			expect(useDeck.getState().current).toBe(0);
			await act(async () => { vi.advanceTimersByTime(1); });
			expect(useDeck.getState().current).toBe(1);
		} finally {
			act(() => root.unmount());
			host.remove();
			useDeck.setState({ deck: saved, current: 0 } as never);
			useView.getState().setShow(false);
			vi.useRealTimers();
		}
	});

	it("Esc 로 닫는다", async () => {
		const host = document.createElement("div");
		const root = createRoot(host);
		startShow();
		await act(async () => root.render(<SlideShow />));
		await key("Escape");
		expect(useView.getState().show).toBe(false);
		act(() => root.unmount());
	});
});

describe("발표자 보기", () => {
	it("메모 · 다음 슬라이드(숨긴 것 건너뜀) · 경과 시간 · 쇼 마침", async () => {
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		const saved = useDeck.getState().deck as any;
		useDeck.setState({ deck: { ...saved, slides: [{ id: "a", file: "a.html", notes: "인사하고 목차" }, { id: "b", file: "b.html", skip: true }, { id: "c", file: "c.html" }] } as any });
		useDeck.getState().setCurrent(0);
		startShow(undefined, true);
		expect(useView.getState().presenter).toBe(true);
		await act(async () => root.render(<SlideShow />));
		expect(host.querySelector(".pv-notes")?.textContent).toBe("인사하고 목차");
		expect(host.querySelector(".pv-time")?.textContent).toMatch(/^00:00:0\d$/);
		await act(async () => { dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" })); });
		// b 는 숨긴 슬라이드라 c 로 간다 · c 는 메모가 없다
		expect(useDeck.getState().current).toBe(2);
		expect(host.querySelector(".pv-notes")?.textContent).toBe("pvNoNotes");
		await act(async () => (host.querySelector(".pv-end") as HTMLButtonElement).click());
		expect(useView.getState().show).toBe(false);
		act(() => root.unmount());
		useDeck.setState({ deck: saved });
	});
	it("「발표자 보기 사용」을 켜 두면 보통 시작도 발표자 보기", () => {
		useView.getState().setUsePresenter(true);
		startShow(0);
		expect(useView.getState().presenter).toBe(true);
		useView.getState().setUsePresenter(false);
		startShow(0);
		expect(useView.getState().presenter).toBe(false);
		useView.getState().setShow(false);
	});
});

describe("쇼 중 도구", () => {
	const key = (k: string, ctrl = false) => act(() => { dispatchEvent(new KeyboardEvent("keydown", { key: k, ctrlKey: ctrl })); });
	it("펜이면 누르기로 넘기지 않고 Esc 는 펜부터 내려놓는다 · B 검은 화면 · G 모든 슬라이드 · 잉크가 남으면 마칠 때 묻는다", async () => {
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		useDeck.getState().setCurrent(0);
		startShow(0, false);
		await act(async () => root.render(<SlideShow />));
		await key("p", true);
		expect(useShowTools.getState().tool).toBe("pen");
		await act(async () => (host.querySelector(".show") as HTMLElement).click());
		expect(useDeck.getState().current).toBe(0);
		await key("Escape");
		expect(useShowTools.getState().tool).toBe("arrow");
		expect(useView.getState().show).toBe(true);
		await key("b");
		expect(host.querySelector(".show-screen.black")).not.toBeNull();
		// 다른 키 — 쪽으로 돌아오고 그 키를 마저 한다
		await key("ArrowRight");
		expect(host.querySelector(".show-screen")).toBeNull();
		expect(useDeck.getState().current).toBe(1);
		await key("g");
		const items = host.querySelectorAll(".sg-item");
		expect(items.length).toBe(3);
		await act(async () => (items[2] as HTMLElement).click());
		expect(useDeck.getState().current).toBe(2);
		expect(host.querySelector(".show-grid")).toBeNull();
		act(() => useShowTools.getState().setInk("c", [{ tool: "pen", color: "#e81123", w: 3, pts: [[10, 10], [50, 50]] }]));
		await key("Escape");
		expect(useView.getState().show).toBe(false);
		act(() => root.unmount());
		expect(Object.keys(useShowTools.getState().keepAsk || {})).toEqual(["c"]);
		useShowTools.getState().set({ keepAsk: null });
	});

	it("레이저를 움직여도 슬라이드 창을 다시 그리지 않고, 확대는 다시 그린다", async () => {
		const g = globalThis as { __slidePaints?: number };
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		useDeck.getState().setCurrent(0);
		startShow(0, false);
		await act(async () => root.render(<SlideShow />));
		const painted = g.__slidePaints ?? 0;
		expect(painted).toBeGreaterThan(0);
		await act(async () => { useShowTools.getState().set({ laser: [12, 34] }); });
		expect(g.__slidePaints).toBe(painted);
		await act(async () => { useShowTools.getState().set({ zoom: [12, 34] }); });
		expect(g.__slidePaints).toBeGreaterThan(painted);
		act(() => root.unmount());
		useShowTools.getState().set({ laser: null, zoom: null });
		useView.getState().setShow(false);
	});
});

describe("슬라이드 쇼 설정", () => {
	const key = (k: string) => act(() => { dispatchEvent(new KeyboardEvent("keydown", { key: k })); });
	const open = async (show: object) => {
		const saved = useDeck.getState().deck as any;
		useDeck.setState({ deck: { ...saved, show } as any });
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		startShow(0, false);
		await act(async () => root.render(<SlideShow />));
		return { host, done: () => { act(() => root.unmount()); useDeck.setState({ deck: saved }); useView.getState().setShow(false); } };
	};
	it("반복 — 마지막 쪽 다음은 첫 쪽", async () => {
		const s = await open({ loop: true });
		await key("End");
		await key("ArrowRight");
		expect(useDeck.getState().current).toBe(0);
		expect(s.host.querySelector(".show-end")).toBeNull();
		s.done();
	});
	it("범위 — 2~3 쪽만 돌고 끝 화면", async () => {
		const s = await open({ range: { from: 2, to: 3 } });
		expect(useDeck.getState().current).toBe(1);
		await key("ArrowRight");
		expect(useDeck.getState().current).toBe(2);
		await key("ArrowRight");
		expect(s.host.querySelector(".show-end")).not.toBeNull();
		s.done();
	});
	it("키오스크 — 키 · 누르기로 넘기지 않고 Esc 로만 끝난다", async () => {
		const s = await open({ type: "kiosk" });
		await key("ArrowRight");
		await act(async () => (s.host.querySelector(".show") as HTMLElement).click());
		expect(useDeck.getState().current).toBe(0);
		expect(s.host.querySelector(".show-tools")).toBeNull();
		await key("Escape");
		expect(useView.getState().show).toBe(false);
		s.done();
	});
});

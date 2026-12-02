// @vitest-environment happy-dom
// 접고 펴는 칸의 미끄러짐 · 무대 작업 영역 고정 (npm test)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { GLIDE_MS, useGlide } from "./glide";
import { steadyBleed } from "../components/Workspace";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("useGlide", () => {
	it("처음 그릴 때는 끄고, 값이 바뀐 그림부터 잠깐 켠다", () => {
		vi.useFakeTimers();
		const seen: boolean[] = [];
		function Probe({ k }: { k: string }) {
			seen.push(useGlide(k));
			return null;
		}
		const root = createRoot(document.createElement("div"));
		act(() => root.render(<Probe k="a" />));
		expect(seen.at(-1)).toBe(false);
		act(() => root.render(<Probe k="b" />));
		// 바뀐 값과 켬이 한 커밋에 들어간다 — 커밋된 마지막 그림이 켬이다
		expect(seen.at(-1)).toBe(true);
		act(() => vi.advanceTimersByTime(GLIDE_MS + 60));
		expect(seen.at(-1)).toBe(false);
		act(() => root.unmount());
		vi.useRealTimers();
	});
});

describe("steadyBleed", () => {
	const none = { l: 0, t: 0, r: 0, b: 0 };
	it("모자라면 넉넉히 새로 정한다", () => {
		const b = steadyBleed(none, { l: 58, t: 40, r: 58, b: 100 }, 0.62);
		expect(b.l).toBeGreaterThan(58);
		expect(b.t).toBeGreaterThan(40);
		expect([b.r, b.b]).toEqual([58, 100]);
	});
	it("칸을 접고 펴는 만큼의 변화에는 왼 · 위를 그대로 둔다 — 오른 · 아래만 따라간다", () => {
		const a = steadyBleed(none, { l: 58, t: 40, r: 58, b: 100 }, 0.62);
		const b = steadyBleed(a, { l: 332, t: 12, r: 332, b: 70 }, 0.62);
		expect([b.l, b.t]).toEqual([a.l, a.t]);
		expect([b.r, b.b]).toEqual([332, 70]);
	});
	it("너무 남으면(크게 줄였다가 되돌리면) 다시 줄인다", () => {
		const far = steadyBleed(none, { l: 3700, t: 2000, r: 3700, b: 2000 }, 0.1);
		const back = steadyBleed(far, { l: 36, t: 36, r: 36, b: 36 }, 0.62);
		expect(back.l).toBeLessThan(far.l);
		expect(back.l).toBeGreaterThanOrEqual(36);
	});
	it("크게 확대하면 여유도 화면 픽셀만큼만 — 화면 밖 창을 수천 px 로 키우지 않는다", () => {
		const fit = steadyBleed(none, { l: 58, t: 40, r: 58, b: 100 }, 0.62);
		const big = steadyBleed(fit, { l: 9, t: 9, r: 0, b: 0 }, 4);
		expect(big.l * 4).toBeLessThanOrEqual(1100);
		expect(big.l).toBeGreaterThanOrEqual(9);
	});
});

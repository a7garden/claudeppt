// @vitest-environment happy-dom
// 라이브 요소 그림 기억. 버린 뒤 늦게 온 답은 옛 모습이라 기억하지 않는다 (thumbs.ts liveAsk · npm test)
import { afterEach, describe, expect, it, vi } from "vitest";
import { dropLiveShots, dropShots, keepLive, liveAsk, pauseBakes, quietBakes, releaseBakes, takeSlot } from "./thumbs";

describe("라이브 요소 그림 기억", () => {
	it("굽기 답에 실려 온 그림을 모으고, 다음 굽기에 싣는다", () => {
		dropLiveShots();
		const a = liveAsk();
		keepLive({ "u|400x300|0.5": "data:image/png;base64,A" }, a.gen);
		keepLive({ "v|200x100|0.5": "data:image/png;base64,B" }, liveAsk().gen);
		expect(Object.keys(liveAsk().known).sort()).toEqual(["u|400x300|0.5", "v|200x100|0.5"]);
	});

	it("요청한 뒤 버렸으면(라이브 문서 · 그림이 바뀜) 그 답은 버린다", () => {
		const a = liveAsk();
		dropLiveShots();
		keepLive({ "u|400x300|0.5": "data:image/png;base64,OLD" }, a.gen);
		expect(liveAsk().known).toEqual({});
	});

	it("덱을 닫으면 함께 버린다", () => {
		keepLive({ "u|400x300|0.5": "data:image/png;base64,A" }, liveAsk().gen);
		dropShots();
		expect(liveAsk().known).toEqual({});
	});
});

describe("쪽 그림 굽기 대기", () => {
	afterEach(() => {
		releaseBakes();
		vi.useRealTimers();
	});
	it("무대가 그려지면 남은 대기를 풀고, 신호가 없으면 상한까지 기다린다", () => {
		vi.useFakeTimers();
		pauseBakes(1200);
		let n = 0;
		const stop = takeSlot((release) => { n++; release(); });
		expect(n).toBe(0);
		vi.advanceTimersByTime(500);
		expect(n).toBe(0);
		releaseBakes();
		expect(n).toBe(1);
		stop();
		pauseBakes(1200);
		let m = 0;
		const stop2 = takeSlot((release) => { m++; release(); });
		vi.advanceTimersByTime(1199);
		expect(m).toBe(0);
		vi.advanceTimersByTime(1);
		expect(m).toBe(1);
		stop2();
	});

	it("자리가 나면 줄에 선 차례가 아니라 보이는 쪽(prio 가 작은 것)부터 굽는다", () => {
		const held: (() => void)[] = [];
		const stops = [0, 1, 2].map(() => takeSlot((release) => held.push(release)));
		expect(held.length).toBe(3);
		const order: string[] = [];
		const far = takeSlot((release) => { order.push("far"); release(); }, () => 900);
		const seen = takeSlot((release) => { order.push("seen"); release(); }, () => 0);
		const mid = takeSlot((release) => { order.push("mid"); release(); }, () => 200);
		held[0]();
		expect(order).toEqual(["seen", "mid", "far"]);
		for (const s of [...stops, far, seen, mid]) s();
	});

	it("굴리는 동안(quietBakes)은 새로 굽지 않고, 무대가 그려져도(releaseBakes) 풀리지 않는다", () => {
		vi.useFakeTimers();
		quietBakes(250);
		let n = 0;
		const stop = takeSlot((release) => { n++; release(); });
		releaseBakes();
		vi.advanceTimersByTime(200);
		expect(n).toBe(0);
		quietBakes(250);
		vi.advanceTimersByTime(200);
		expect(n).toBe(0);
		vi.advanceTimersByTime(50);
		expect(n).toBe(1);
		stop();
	});
});

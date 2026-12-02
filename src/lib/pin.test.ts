// @vitest-environment happy-dom
// 핀이 가리킨 요소 찾기 (2026.11.27) — 보낼 때 원본에서 그 요소를 찾아 CSS 경로 · HTML 조각을 붙인다 (npm test)
import { describe, expect, it, vi } from "vitest";

// edits.ts 가 부르는 앱 명령은 여기서 쓰지 않는다
vi.mock("./api", () => ({ api: {} }));
import { locate } from "./edits";
import { pinLine } from "./prompt";
import { aimAt, badgeAt, pinCountKey } from "./markup";

const SLIDE = `<!doctype html><html><head></head><body><section class="slide">
<h1>분기 <b>실적</b> 보고</h1>
<div class="card"><p>매출 120억</p><img src="a.png" alt="매출 그래프"></div>
<div class="card"><p>매출 120억</p></div>
</section></body></html>`;

describe("핀이 가리킨 요소", () => {
	it("같은 글이 두 곳에 있어도 꽂은 그 요소를 가리킨다", () => {
		const a = locate(SLIDE, [1, 0], "매출 120억")!;
		const b = locate(SLIDE, [2, 0], "매출 120억")!;
		expect(a.css).toBe("section.slide > div:nth-child(2) > p:nth-child(1)");
		expect(b.css).toBe("section.slide > div:nth-child(3) > p:nth-child(1)");
		expect(a.html).toBe("<p>매출 120억</p>");
	});

	it("글 없는 요소(그림)는 alt 로 맞춰 본다", () => {
		expect(locate(SLIDE, [1, 1], "매출 그래프")?.css).toBe("section.slide > div:nth-child(2) > img:nth-child(2)");
	});

	it("낱말 하나에 꽂혀도 그 제목을 가리킨다", () => {
		const r = locate(SLIDE, [0, 0], "실적")!;
		expect(r.css).toBe("section.slide > h1:nth-child(1)");
		expect(r.html).toContain("분기 <b>실적</b> 보고");
	});

	it("그 뒤 쪽이 바뀌어 같은 길이 다른 요소면 쓰지 않는다 · 없는 길 · 쪽 뿌리도", () => {
		expect(locate(SLIDE, [1, 0], "전혀 다른 글")).toBeNull();
		expect(locate(SLIDE, [9], "")).toBeNull();
		expect(locate(SLIDE, [], "")).toBeNull();
		expect(locate(SLIDE, null, "")).toBeNull();
	});

	it("찾았으면 Claude 에게 그 요소만 고치라 이른다 · 못 찾았으면 전처럼", () => {
		const at = locate(SLIDE, [1, 0], "매출 120억")!;
		const base = { n: 1, slide: "s1", slideNo: 3, x: 10, y: 20, text: "굵게", file: "slides/s1.html" };
		const line = pinLine({ ...base, target: { tag: "p", text: "매출 120억", path: [1, 0], ...at } });
		expect(line).toContain("on the element `section.slide > div:nth-child(2) > p:nth-child(1)`");
		expect(line).toContain("That element now: <p>매출 120억</p>");
		expect(line).toContain("change it (and what is inside it) only");
		expect(pinLine({ ...base, target: { tag: "p", text: "매출 120억", path: [1, 0] } })).toContain('on <p> "매출 120억"');
	});
});

describe("표시 번호 자리 · 가리킨 자리 (2026.12.01)", () => {
	it("화살표 번호는 몸통 가운데 옆(위 · 세로면 오른쪽)에 놓여 두 끝을 덮지 않고, 가리킨 요소는 화살촉에서 잡는다", () => {
		const arrow = { kind: "arrow" as const, pts: [100, 100, 300, 100] };
		expect(badgeAt(arrow, 15)).toEqual({ x: 200, y: 85 });
		expect(badgeAt({ kind: "arrow", pts: [300, 100, 100, 100] }, 15)).toEqual({ x: 200, y: 85 });
		const down = badgeAt({ kind: "arrow", pts: [100, 100, 100, 300] }, 15);
		expect(down.x).toBeCloseTo(115);
		expect(down.y).toBeCloseTo(200);
		expect(aimAt(arrow)).toEqual({ x: 300, y: 100 });
	});

	it("화살표는 꼬리 요소를 함께 말하고, 머리 요소는 「head is on」으로 가른다", async () => {
		const { pinLine } = await import("./prompt");
		const line = pinLine({ n: 4, slide: "s1", slideNo: 1, x: 700, y: 424, text: "", target: { tag: "div", text: "원", path: [2] }, shape: { kind: "arrow", pts: [939, 612, 700, 424], from: { tag: "p", text: "나타내기" } } });
		expect(line).toContain('its tail is on <p> "나타내기"');
		expect(line).toContain('its head is on <div> "원"');
	});

	it("펜 번호는 그은 범위의 오른쪽 위 바깥 — 밑줄 · 동그라미 위에 얹히지 않는다", () => {
		const pen = { kind: "pen" as const, pts: [100, 200, 150, 210, 200, 205] };
		const b = badgeAt(pen, 16);
		expect(b.x).toBeGreaterThan(200);
		expect(b.y).toBeLessThan(200);
		expect(aimAt(pen)).toEqual({ x: 150, y: 205 });
	});
});

describe("쪽별 핀 수", () => {
	it("의견 글만 바뀌면 같고, 핀을 더하거나 해결하면 바뀐다", () => {
		const row = (slide: string, text: string, done?: boolean) => ({ slide, text, done });
		const a = [row("s", "처음"), row("s", ""), row("t", "끝", true)];
		const b = [row("s", "고친 의견"), row("s", "메모"), row("t", "끝", true)];
		expect(pinCountKey(a)).toBe(pinCountKey(b));
		expect(pinCountKey(a)).toBe("s\t2\t2\nt\t1\t0\n");
		expect(pinCountKey([...a, row("u", "새")])).not.toBe(pinCountKey(a));
		expect(pinCountKey([row("s", "해결", true)])).toBe("s\t1\t0\n");
	});
});

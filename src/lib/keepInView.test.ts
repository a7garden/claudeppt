// @vitest-environment happy-dom
// 띄운 칸을 창 안으로 당기기 (npm test). happy-dom 은 자리를 재지 않아 getBoundingClientRect 를 대신 준다
import { describe, expect, it } from "vitest";
import { nudge } from "./keepInView";

function pop(left: number, top: number, w: number, h: number) {
	const el = document.createElement("div");
	el.className = "scope-menu";
	document.body.append(el);
	el.getBoundingClientRect = () => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top, toJSON() {} }) as DOMRect;
	return el;
}

describe("띄운 칸 당기기 (nudge)", () => {
	it("창 오른쪽을 넘으면 넘친 만큼 왼쪽으로 당긴다", () => {
		const el = pop(innerWidth - 100, 50, 240, 120);
		nudge(el);
		expect(el.style.translate).toBe("calc(0px + -148px) calc(0px + 0px)");
	});

	it("창 안에 있으면 건드리지 않는다", () => {
		const el = pop(20, 50, 240, 120);
		nudge(el);
		expect(el.style.translate).toBe("");
	});

	it("칸이 창보다 넓으면 왼쪽 머리가 보이게 둔다", () => {
		const el = pop(-30, 50, innerWidth + 200, 120);
		nudge(el);
		expect(el.style.translate).toBe("calc(0px + 38px) calc(0px + 0px)");
	});
});

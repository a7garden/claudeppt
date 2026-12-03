// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/api", () => ({ api: { clipText: () => Promise.resolve("") } }));

import { ContextMenu, openMenu, type MenuItem } from "./ContextMenu";

function click(el: Element) {
	el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}
function enter(el: Element) {
	el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
	el.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
}

describe("ContextMenu", () => {
	it("하위 항목을 눌러 메뉴가 닫혀도 없는 줄의 sub 를 읽지 않는다", async () => {
		const host = document.createElement("div");
		document.body.appendChild(host);
		const root = createRoot(host);
		await act(async () => { root.render(<ContextMenu />); });
		let ran = 0;
		const items: MenuItem[] = [{
			label: "문자 간격",
			sub: [
				{ label: "0.5pt 더 좁게", run: () => { ran += 1; } },
				"-",
				{ label: "좁게", run: () => { ran += 1; } },
			],
		}];
		await act(async () => {
			openMenu({ defaultPrevented: false, preventDefault() {}, clientX: 20, clientY: 20 } as MouseEvent, items);
		});
		const parent = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("문자 간격"));
		expect(parent).toBeTruthy();
		await act(async () => { enter(parent!); });
		const tighter = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("0.5pt 더 좁게"));
		expect(tighter).toBeTruthy();
		await act(async () => { click(tighter!); });
		expect(ran).toBe(1);
		expect(host.querySelector(".ctxmenu")).toBeNull();
		root.unmount();
		host.remove();
	});

	it("슬라이드 창이 넘긴 휠 메시지에도 닫힌다 — 창 위의 휠은 앱 창에 wheel 이 오지 않는다", async () => {
		const host = document.createElement("div");
		document.body.appendChild(host);
		const root = createRoot(host);
		await act(async () => { root.render(<ContextMenu />); });
		await act(async () => {
			openMenu({ defaultPrevented: false, preventDefault() {}, clientX: 20, clientY: 20 } as MouseEvent, [{ label: "복사", run: () => {} }]);
		});
		expect(host.querySelector(".ctxmenu")).toBeTruthy();
		// 다른 메시지는 메뉴를 닫지 않는다
		await act(async () => { dispatchEvent(new MessageEvent("message", { data: { __deck: 1, t: "sel" } })); });
		expect(host.querySelector(".ctxmenu")).toBeTruthy();
		await act(async () => { dispatchEvent(new MessageEvent("message", { data: { __deck: 1, t: "wheel", dy: 100 } })); });
		expect(host.querySelector(".ctxmenu")).toBeNull();
		root.unmount();
		host.remove();
	});

	it("색 칸 항목은 격자로 그리고, 제목 줄은 누를 수 없다", async () => {
		const host = document.createElement("div");
		document.body.appendChild(host);
		const root = createRoot(host);
		await act(async () => { root.render(<ContextMenu />); });
		const got: string[] = [];
		const items: MenuItem[] = [
			{ label: "표준 색", head: true },
			{ label: "#FF0000", swatch: "#FF0000", run: () => got.push("red") },
			{ label: "#0000FF", swatch: "#0000FF", checked: true, run: () => got.push("blue") },
			"-",
			{ label: "다른 색", run: () => got.push("more") },
		];
		await act(async () => {
			openMenu({ defaultPrevented: false, preventDefault() {}, clientX: 20, clientY: 20 } as MouseEvent, items);
		});
		const cells = host.querySelectorAll(".sw-grid button.sw");
		expect(cells.length).toBe(2);
		expect((cells[1] as HTMLElement).className).toContain("picked");
		expect(host.querySelector(".head")?.textContent).toBe("표준 색");
		expect(host.querySelector(".head")?.tagName).toBe("DIV");
		await act(async () => { click(cells[0]); });
		expect(got).toEqual(["red"]);
		root.unmount();
		host.remove();
	});
});

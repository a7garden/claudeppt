// @vitest-environment happy-dom
// 추가 기능: manifest 검사 · 바깥 출처 · 격리 문서의 CSP · 선택자로 고치기 · 작업자 글 (npm test)
import { describe, expect, it } from "vitest";
import { checkManifest, cspFor, EXT_FORMAT, grantsOf, idFrom, missingGrants, validId, validOrigin } from "./extensions";
import { applyChanges, sandboxDoc, workerSource } from "./extHost";

const base = { format: EXT_FORMAT, id: "slide-numbers", name: "슬라이드 번호", version: "1.0.0" };

describe("manifest 검사 (checkManifest)", () => {
	it("빈 칸은 기본값으로 채운다", () => {
		const { m, problems } = checkManifest(base);
		expect(problems).toEqual([]);
		expect(m).toMatchObject({ id: "slide-numbers", permissions: [], network: [], commands: [] });
	});
	it("format · id · 이름이 틀리면 쓰지 않는다", () => {
		expect(checkManifest({ ...base, format: "x" }).m).toBeNull();
		expect(checkManifest({ ...base, id: "../evil" }).m).toBeNull();
		expect(checkManifest({ ...base, id: "Upper" }).m).toBeNull();
		expect(checkManifest({ ...base, name: " " }).m).toBeNull();
		expect(checkManifest(null).m).toBeNull();
	});
	it("모르는 권한 · 막힌 출처는 빼고 알린다", () => {
		const { m, problems } = checkManifest({ ...base, permissions: ["deck.read", "fs.write", "deck.read"], network: ["https://api.example.com/", "http://x.com", "https://ipc.localhost"] });
		expect(m!.permissions).toEqual(["deck.read"]);
		expect(m!.network).toEqual(["https://api.example.com"]);
		expect(problems).toHaveLength(3);
	});
	it("Claude 요청 명령은 claude 권한이 있어야 선다", () => {
		const cmd = { id: "sum", title: "요약", prompt: "요약해 주세요" };
		expect(checkManifest({ ...base, commands: [cmd] }).m!.commands).toEqual([]);
		expect(checkManifest({ ...base, permissions: ["claude"], commands: [cmd] }).m!.commands[0].prompt).toBe("요약해 주세요");
	});
	it("겹치는 명령 id · 이상한 그림 경로는 받지 않는다", () => {
		const { m } = checkManifest({ ...base, commands: [{ id: "a", title: "A", icon: "M0 0L5 5" }, { id: "a", title: "B" }, { id: "b", title: "C", icon: "<script>" }] });
		expect(m!.commands.map((c) => c.id)).toEqual(["a", "b"]);
		expect(m!.commands[0].icon).toBe("M0 0L5 5");
		expect(m!.commands[1].icon).toBeUndefined();
	});
});

describe("바깥 출처 (validOrigin)", () => {
	it("https 출처만 받는다", () => {
		expect(validOrigin("https://api.openai.com")).toBe("https://api.openai.com");
		expect(validOrigin("https://api.openai.com:8443/")).toBe("https://api.openai.com:8443");
	});
	it("앱 명령 통로 · 이 PC · 경로 붙은 주소는 받지 않는다", () => {
		for (const s of ["http://api.example.com", "https://ipc.localhost", "https://localhost", "https://127.0.0.1", "https://[::1]", "https://a.com/v1", "https://u:p@a.com", "https://intranet", "*", "https://*.example.com"]) {
			expect(validOrigin(s), s).toBeNull();
		}
	});
});

describe("권한 승인", () => {
	it("판이 올라 늘어난 것만 다시 묻는다", () => {
		const { m } = checkManifest({ ...base, permissions: ["deck.read", "claude"], network: ["https://a.example.com"] });
		expect(grantsOf(m!)).toEqual(["deck.read", "claude", "net:https://a.example.com"]);
		expect(missingGrants(m!, ["deck.read"])).toEqual(["claude", "net:https://a.example.com"]);
		expect(missingGrants(m!, grantsOf(m!))).toEqual([]);
	});
	it("격리 문서는 승인한 출처에만 연결한다", () => {
		const none = checkManifest(base).m!;
		expect(cspFor(none)).toContain("connect-src 'none'");
		expect(cspFor(none)).toContain("img-src 'none'");
		const net = checkManifest({ ...base, network: ["https://a.example.com"] }).m!;
		expect(cspFor(net)).toContain("connect-src https://a.example.com;");
		expect(sandboxDoc(net)).toContain('http-equiv="Content-Security-Policy"');
	});
});

describe("id 짓기", () => {
	it("영문 이름은 그대로, 한국어 이름은 무작위 꼬리, 겹치면 번호", () => {
		expect(idFrom("Slide Numbers!", [])).toBe("slide-numbers");
		expect(idFrom("Slide Numbers", ["slide-numbers"])).toBe("slide-numbers-2");
		const ko = idFrom("슬라이드 번호", []);
		expect(validId(ko)).toBe(true);
		expect(ko.startsWith("ext-")).toBe(true);
	});
});

describe("선택자로 고치기 (applyChanges)", () => {
	const doc = () => new DOMParser().parseFromString(`<!doctype html><html><body><section class="slide"><h1>제목</h1><p class="n">1</p><p class="n">2</p></section></body></html>`, "text/html");
	it("첫째만 · 모두", () => {
		const d = doc();
		expect(applyChanges(d, [{ selector: ".n", text: "x" }])).toBe(1);
		expect([...d.querySelectorAll(".n")].map((e) => e.textContent)).toEqual(["x", "2"]);
		expect(applyChanges(d, [{ selector: ".n", all: true, remove: true }])).toBe(2);
		expect(d.querySelectorAll(".n").length).toBe(0);
	});
	it("속성 · 서식 · 넣기", () => {
		const d = doc();
		applyChanges(d, [
			{ selector: "h1", attrs: { "data-k": "1", "on click": "x" }, style: { color: "var(--accent)" } },
			{ selector: ".slide", append: `<div class="x-no">3</div>` },
		]);
		const h = d.querySelector("h1")!;
		expect(h.getAttribute("data-k")).toBe("1");
		expect(h.getAttribute("style")).toContain("color");
		expect(d.querySelector(".slide > .x-no")?.textContent).toBe("3");
	});
	it("틀린 꼴은 오류", () => {
		expect(() => applyChanges(doc(), "x")).toThrow();
		expect(() => applyChanges(doc(), [{ selector: 3 }])).toThrow();
	});
});

describe("작업자 글 (workerSource)", () => {
	it("추가 기능 코드를 async 함수 안에 두고, 끝 줄 주석이 닫는 괄호를 먹지 않는다", () => {
		const src = workerSource("decko.command('a', async () => {});\n// 끝");
		expect(src).toContain("const decko =");
		expect(src).toMatch(/\/\/ 끝\n\}\)\(\)\.then/);
		// 문법이 맞는 글인가: 함수로 만들어 본다 (돌리지는 않는다)
		expect(() => new Function(src)).not.toThrow();
	});
});

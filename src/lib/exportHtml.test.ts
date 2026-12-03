// @vitest-environment happy-dom
// HTML 내보내기 — 한 파일에 담기 · 보기 화면 · PPTX 에서 달라지는 것 세기 (2026.12.02)
import { describe, expect, it } from "vitest";
import { liveSource, Packer, viewerHtml, webOnlyIn, webOnlyOf, withSlideKeys } from "./exportHtml";

const BASE = "http://deck.localhost/p1/slides/s1.html";
const files: Record<string, string> = {
	"http://deck.localhost/p1/theme.css": `@font-face{font-family:P;src:url(assets/fonts/p.woff2)}.slide{background:url("assets/bg.png")}`,
	"http://deck.localhost/p1/live/globe.html": `<!doctype html><html><head><script data-decko-live>/*rt*/</script><title>g</title></head><body><img src="../assets/bg.png"><canvas></canvas><script>draw()</script></body></html>`,
};
const fetcher = () => {
	const asked: string[] = [];
	return {
		asked,
		f: {
			data: async (u: string) => { asked.push(u); if (u.includes("missing")) throw new Error("404"); return `data:x;base64,${btoa(u.split("/").pop()!)}`; },
			text: async (u: string) => { if (!(u in files)) throw new Error("404"); return files[u]; },
		},
	};
};

describe("한 파일에 담기", () => {
	it("서식 · 그림 · 글꼴을 자원 표에 한 번만 담는다", async () => {
		const { f, asked } = fetcher();
		const p = new Packer(f);
		const out = await p.doc(`<!doctype html><html><head><link rel="stylesheet" href="../theme.css"></head><body><section class="slide"><img src="../assets/bg.png" srcset="../assets/bg@2x.png 2x"><div style="background:url('../assets/bg.png')"></div><img src="https://example.com/a.png"></section></body></html>`, BASE);
		expect(out).not.toContain("<link");
		expect(out).toContain("font-family:P");
		// theme.css 의 상대 주소는 theme.css 자리 기준 · 쪽의 상대 주소는 쪽 자리 기준 — 같은 파일이면 한 번만 읽는다
		expect(asked.filter((u) => u.endsWith("/assets/bg.png"))).toHaveLength(1);
		expect(p.res).toHaveLength(2);
		expect(out).not.toContain("srcset");
		expect(out).toContain("https://example.com/a.png");
		expect(out.match(/__DECKOR\d+__/g)!.length).toBeGreaterThanOrEqual(3);
	});
	it("읽지 못한 그림은 원래 주소로 둔다", async () => {
		const p = new Packer(fetcher().f);
		const out = await p.doc(`<img src="../assets/missing.png">`, BASE);
		expect(out).toContain(`src="../assets/missing.png"`);
		expect(p.res).toHaveLength(0);
	});
	it("라이브 요소는 문서째 srcdoc 으로 넣고 앱의 라이브 런타임은 뗀다", async () => {
		const p = new Packer(fetcher().f);
		const out = await p.doc(`<section class="slide"><div class="live"><iframe src="../live/globe.html" data-poster="../assets/p.png"></iframe></div></section>`, BASE);
		expect(p.live).toBe(1);
		const d = new DOMParser().parseFromString(out, "text/html");
		const f = d.querySelector("iframe")!;
		expect(f.hasAttribute("src")).toBe(false);
		expect(f.hasAttribute("data-poster")).toBe(false);
		const inner = f.getAttribute("srcdoc")!;
		expect(inner).not.toContain("/*rt*/");
		expect(inner).toContain("draw()");
		expect(inner).toContain("deckoKey");
		expect(inner).toMatch(/__DECKOR\d+__/);
	});
	it("라이브 문서의 스크립트 파일 · importmap · 인라인 모듈 import 도 담는다", async () => {
		const p = new Packer(fetcher().f);
		const LIVE = "http://deck.localhost/p1/live/g.html";
		const out = await p.doc(`<head><script type="importmap">{"imports":{"three":"../_lib/three.js","three/addons":"../_lib/three-addons.js"}}</script><script src="../_lib/d3.js"></script></head><body><script type="module">import * as THREE from "three";\nimport { k } from "./k.js";\nconst m = await import('../assets/m.js');</script></body>`, LIVE, 1);
		const d = new DOMParser().parseFromString(out, "text/html");
		const map = JSON.parse(d.querySelector("script[type=importmap]")!.textContent!);
		expect(map.imports.three).toMatch(/^__DECKOR\d+__$/);
		expect(map.imports["three/addons"]).toMatch(/^__DECKOR\d+__$/);
		expect(d.querySelector("script[src]")!.getAttribute("src")).toMatch(/^__DECKOR\d+__$/);
		const mod = d.querySelector("script[type=module]")!.textContent!;
		expect(mod).toContain(`from "three"`);
		expect(mod).toMatch(/from "__DECKOR\d+__"/);
		expect(mod).toMatch(/import\('__DECKOR\d+__'\)/);
		expect(p.res).toHaveLength(5);
	});
	it("liveSource 는 붙인 런타임 하나만 뗀다", () => {
		expect(liveSource(`<head><script data-decko-live>a</script><script>b</script>`)).toBe(`<head><script>b</script>`);
	});
	it("쪽 문서에 키 넘기기를 단다", () => {
		expect(withSlideKeys("<html><body><p>x</p></body></html>")).toMatch(/<script>[\s\S]*deckoKey[\s\S]*<\/script><\/body>/);
	});
	it("앞으로 넘어 들어온 쪽은 등장 움직임을 처음부터 다시 튼다 — 미리 읽어 둔 쪽에서 이미 끝나 있지 않게", () => {
		expect(withSlideKeys("<html><body><p>x</p></body></html>")).toContain("deckoEnter");
		expect(viewerHtml("t", { w: 1280, h: 720 }, [{ title: "a", html: "<p>a</p>" }], [])).toContain("postMessage({deckoEnter:1}");
	});
});

describe("보기 화면", () => {
	it("자료를 JSON 으로 담고 </script 로 끊기지 않는다", () => {
		const html = viewerHtml(`분기 <보고>`, { w: 1280, h: 720 }, [{ title: "표지", html: `<p>a</p><script>x</script>` }], ["data:x;base64,AA=="]);
		expect(html).toContain("<title>분기 &lt;보고&gt;</title>");
		const json = html.match(/<script type="application\/json" id="decko-slides">([\s\S]*?)<\/script>/)![1];
		expect(JSON.parse(json)[0].html).toBe(`<p>a</p><script>x</script>`);
		expect(html).toContain(`sandbox","allow-scripts`);
		expect(html).toContain("var W=1280,H=720");
	});
	it("발표자 노트 · 전환을 담고, 보기 화면 스크립트가 문법 오류 없이 돈다", () => {
		const html = viewerHtml("t", { w: 1280, h: 720 }, [{ title: "a", html: "<p>a</p>" }, { title: "b", html: "<p>b</p>", notes: "말할 것", tr: { kind: "push", dur: 1, dir: "u", after: 3 } }], []);
		const json = JSON.parse(html.match(/<script type="application\/json" id="decko-slides">([\s\S]*?)<\/script>/)![1]);
		expect(json[1]).toMatchObject({ notes: "말할 것", tr: { kind: "push", dir: "u", after: 3 } });
		const code = html.match(/<script>\n([\s\S]*?)<\/script>/)![1];
		expect(() => new Function(code)).not.toThrow();
		expect(html).toContain(`id="notes"`);
		expect(html).toContain(`id="side"`);
	});
	it("좁은 화면 · 세로 화면이면 읽기 보기로 — 쪽을 세로로 이어 놓고 제목 · 노트를 글로 단다 (R 로 바꾼다)", () => {
		const html = viewerHtml("t", { w: 1280, h: 720 }, [{ title: "a", html: "<p>a</p>", notes: "말할 것" }], []);
		expect(html).toContain(`id="read"`);
		expect(html).toContain(`id="mode"`);
		expect(html).toContain(`matchMedia("(max-width: 760px), (orientation: portrait) and (max-width: 1100px)")`);
		expect(html).toContain(`if(narrow.matches){cur=first;setMode(true)}`);
	});
	it("읽기 보기 머리에 제목 · 쪽 수를 달되, 제목이 스크립트를 끊지 못한다", () => {
		const html = viewerHtml(`보고</script><b>`, { w: 1280, h: 720 }, [{ title: "a", html: "<p>a</p>" }], []);
		const code = html.match(/<script>\n([\s\S]*?)<\/script>/)![1];
		expect(code).toContain("createElement(\"header\")");
		expect(code).not.toContain("</script><b>");
		expect(() => new Function(code)).not.toThrow();
	});
});

describe("PPTX · PDF 에서 달라지는 것", () => {
	it("라이브 요소와 CSS 움직임을 센다", () => {
		expect(webOnlyIn(`<div><iframe src="../live/a.html"></iframe><iframe src="../live/b.html"></iframe></div>`)).toEqual({ live: 2, motion: false });
		expect(webOnlyIn(`<style>@keyframes spin{to{transform:rotate(1turn)}}</style>`).motion).toBe(true);
		expect(webOnlyIn(`<div style="animation: spin 2s infinite"></div>`).motion).toBe(true);
		expect(webOnlyIn(`<div data-anim="fade" style="color:red"></div>`)).toEqual({ live: 0, motion: false });
	});
	it("쪽 번호 차례로, 걸린 쪽만", async () => {
		const deck = { title: "t", size: { w: 1280, h: 720 }, slides: [{ id: "a", file: "slides/a.html" }, { id: "b", file: "slides/b.html", title: "지구" }, { id: "c", file: "slides/c.html" }] } as any;
		const html: Record<string, string> = { "slides/a.html": "<p>x</p>", "slides/b.html": `<iframe src="../live/g.html"></iframe>`, "slides/c.html": "<style>.x{animation:a 1s}</style>" };
		expect(await webOnlyOf(deck, async (f) => html[f])).toEqual([{ no: 2, title: "지구", live: 1, motion: false }, { no: 3, title: "", live: 0, motion: true }]);
	});
});

// @vitest-environment happy-dom
// 되돌리기를 무대 창에 바로 그려 넣는 고침 — 고침을 앞 HTML 에 적용하면 뒤 HTML 과 같아야 한다 (npm test)
import { describe, expect, it } from "vitest";
import { type Morph, morphOps } from "./morph";

const page = (body: string) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="../theme.css"></head><body><section class="slide">${body}</section></body></html>`;

/** rt.js morph 와 같은 차례 — 모든 길을 먼저 찾고 고친다 */
function apply(html: string, ops: Morph[]): string {
	const doc = new DOMParser().parseFromString(html, "text/html");
	const root = doc.querySelector(".slide")!;
	const at = (p: number[]) => p.reduce<Element | null>((e, i) => (e ? e.children[i] ?? null : null), root);
	const found = ops.map((o) => ({ o, el: at(o.path), ref: "insert" in o && o.before >= 0 ? at([...o.path, o.before]) : null }));
	for (const { o, el, ref } of found) {
		if (!el) throw new Error("길 " + o.path.join("."));
		if ("attrs" in o) for (const [k, v] of Object.entries(o.attrs)) v == null ? el.removeAttribute(k) : el.setAttribute(k, v);
		else if ("html" in o) el.innerHTML = o.html;
		else if ("outer" in o) el.outerHTML = o.outer;
		else if ("insert" in o) ref ? ref.insertAdjacentHTML("beforebegin", o.insert) : el.insertAdjacentHTML("beforeend", o.insert);
		else el.remove();
	}
	return root.outerHTML;
}
const slideOf = (html: string) => new DOMParser().parseFromString(html, "text/html").querySelector(".slide")!.outerHTML;
const check = (a: string, b: string) => {
	const ops = morphOps(page(a), page(b));
	expect(ops).not.toBeNull();
	expect(apply(page(a), ops!)).toBe(slideOf(page(b)));
	return ops!;
};

describe("morphOps", () => {
	it("같으면 고칠 것이 없다", () => expect(morphOps(page("<p>a</p>"), page("<p>a</p>"))).toEqual([]));
	it("옮기기 · 크기 되돌리기는 style 속성 하나", () => {
		const ops = check(`<div style="left:10px;top:5px">a</div><p>b</p>`, `<div style="left:40px;top:5px">a</div><p>b</p>`);
		expect(ops).toEqual([{ path: [0], attrs: { style: "left:40px;top:5px" } }]);
	});
	it("속성을 지우고 더한다", () => check(`<img src="a.png" data-hide="">`, `<img src="a.png" alt="그림">`));
	it("글 고치기 되돌리기는 그 요소의 안", () => {
		const ops = check(`<div><p>안녕 <b>세상</b></p></div>`, `<div><p>안녕하세요 <b>세상</b></p></div>`);
		expect(ops).toEqual([{ path: [0, 0], html: "안녕하세요 <b>세상</b>" }]);
	});
	it("지운 요소를 되살린다 (가운데 · 맨 뒤)", () => {
		check(`<h1>t</h1><p>b</p>`, `<h1>t</h1><div style="left:1px">새</div><p>b</p>`);
		check(`<h1>t</h1>`, `<h1>t</h1><div>끝</div>`);
	});
	it("넣은 요소를 지운다", () => check(`<h1>t</h1><div>x</div><p>b</p>`, `<h1>t</h1><p>b</p>`));
	it("지우기와 다른 요소의 서식 바꾸기가 함께", () => check(`<h1>t</h1><div>x</div><p style="color:red">b</p>`, `<h1>t</h1><p style="color:blue">b</p>`));
	it("태그가 바뀌면 그 요소를 통째로", () => {
		const ops = check(`<div><p>a</p></div>`, `<div><ul><li>a</li></ul></div>`);
		expect(ops).toEqual([{ path: [0, 0], outer: "<ul><li>a</li></ul>" }]);
	});
	it("차트는 안을 고치지 않고 통째로 — 런타임이 그린 SVG 를 지우지 않게", () => {
		const ops = check(`<div data-chart='{"a":1}'></div>`, `<div data-chart='{"a":2}'></div>`);
		expect(ops).toEqual([{ path: [0], attrs: { "data-chart": '{"a":2}' } }]);
	});
	it("쪽 뿌리 속성(바탕)도 바꾼다", () => {
		const a = page("<p>a</p>").replace('class="slide"', 'class="slide" style="background:red"');
		expect(morphOps(a, page("<p>a</p>"))).toEqual([{ path: [], attrs: { style: null } }]);
	});
	it("쪽 밖 · 요소 사이 공백만 다른 것은 같다 — 손 편집이 되쓴 파일은 쪽 뒤에 빈 줄이 붙는다", () => {
		const a = page(`<div style="left:1px">a</div>\n\t<p>b</p>`);
		const b = page(`<div style="left:9px">a</div><p>b</p>`).replace("</section>", "</section>\n\n");
		expect(morphOps(b, a)).toEqual([{ path: [0], attrs: { style: "left:1px" } }]);
	});
	it("<head> 가 바뀌면 새로 읽는다", () => expect(morphOps(page("<p>a</p>"), page("<p>a</p>").replace("theme.css", "other.css"))).toBeNull());
	it("스크립트 · 라이브 요소가 드는 조각은 새로 읽는다", () => {
		expect(morphOps(page("<p>a</p>"), page("<p>a</p><iframe src='../live/x.html'></iframe>"))).toBeNull();
		expect(morphOps(page("<p>a</p>"), page("<p>a<script>1</script></p>"))).toBeNull();
	});
	it("쪽 뿌리의 글이 바뀌면 새로 읽는다 — 층(#deck-layer)을 지우지 않게", () => expect(morphOps(page("a<p>b</p>"), page("c<p>b</p>"))).toBeNull());
	it("자식이 여럿 늘고 줄면 새로 읽는다", () => expect(morphOps(page("<p>a</p>"), page("<p>a</p><p>b</p><p>c</p>"))).toBeNull());
});

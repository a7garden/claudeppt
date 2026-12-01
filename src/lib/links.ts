// 링크 주소 — 리본 「링크」 · 「동작」이 쓰고, 슬라이드 쇼가 따라가고, PPTX 내보내기가 PowerPoint 링크로 바꾼다 (2026.12.01)
//   웹 페이지      https://…                    PowerPoint 하이퍼링크
//   전자 메일      mailto:주소?subject=…         PowerPoint 하이퍼링크
//   이 문서의 슬라이드  #slide:<쪽 id>          ppaction://hlinksldjump — 쪽 번호가 아니라 id 라 쪽을 옮겨도 같은 쪽을 가리킨다
//   첫째 · 마지막 · 다음 · 이전 슬라이드  #jump:first|last|next|prev   ppaction://hlinkshowjump?jump=…
// 그 밖의 주소(javascript: · file: …)는 받지 않는다 — 쪽 HTML 은 남이 쓴 것일 수 있고, 쇼에서 누르면 앱이 연다
import type { SlideRef } from "./deck";

export type Jump = "first" | "last" | "next" | "prev";
export type LinkTarget = { kind: "url"; url: string } | { kind: "slide"; id: string } | { kind: "jump"; to: Jump };

const OK = /^(https?:\/\/|mailto:|#slide:[\w-]+$|#jump:(first|last|next|prev)$)/i;
/** 받을 수 있는 링크 주소인가 (rt.js LINK_OK 와 같다) */
export const isLinkHref = (href: string) => OK.test(href);

export function parseLink(href: string | null | undefined): LinkTarget | null {
	if (!href || !OK.test(href)) return null;
	const s = /^#slide:([\w-]+)$/.exec(href);
	if (s) return { kind: "slide", id: s[1] };
	const j = /^#jump:(first|last|next|prev)$/i.exec(href);
	if (j) return { kind: "jump", to: j[1].toLowerCase() as Jump };
	return { kind: "url", url: href };
}

/** PowerPoint 쇼 이동 이름 */
export const PPT_JUMP: Record<Jump, string> = { first: "firstslide", last: "lastslide", next: "nextslide", prev: "previousslide" };

/** 쇼에서 링크를 따라갈 쪽 — 숨긴 슬라이드는 첫째 · 마지막 · 다음 · 이전에서 건너뛰고, 이름으로 고른 쪽은 숨겼어도 간다 (PowerPoint 와 같다). 못 찾으면 -1 */
export function linkIndex(t: LinkTarget, current: number, slides: SlideRef[]): number {
	const shown = (i: number) => i >= 0 && i < slides.length && !slides[i].skip;
	if (t.kind === "slide") return slides.findIndex((s) => s.id === t.id);
	if (t.kind !== "jump") return -1;
	const walk = (from: number, d: 1 | -1) => { for (let i = from; i >= 0 && i < slides.length; i += d) if (shown(i)) return i; return -1; };
	if (t.to === "first") return walk(0, 1);
	if (t.to === "last") return walk(slides.length - 1, -1);
	return walk(current + (t.to === "next" ? 1 : -1), t.to === "next" ? 1 : -1);
}

/** 내보내기 — 글 조각 링크의 pptxgenjs 값. 이동(#jump)은 pptxgenjs 가 못 쓰므로 표지 주소로 넣고 다 쓴 뒤 바꾼다 (putJumps) */
export const JUMP_MARK = "https://jump.claudeppt.invalid/";
export function pptxLink(href: string | null | undefined, slides: SlideRef[]): { url: string } | { slide: number } | undefined {
	const t = parseLink(href);
	if (!t) return undefined;
	if (t.kind === "url") return { url: t.url };
	if (t.kind === "slide") { const i = slides.findIndex((s) => s.id === t.id); return i < 0 ? undefined : { slide: i + 1 }; }
	return { url: JUMP_MARK + PPT_JUMP[t.to] };
}

/** 슬라이드 XML · 관계 파일에서 표지 주소 링크를 PowerPoint 쇼 이동으로 바꾼다. 바꾼 것이 없으면 그대로 */
export function putJumps(xml: string, rels: string): { xml: string; rels: string } {
	const marks = [...rels.matchAll(/<Relationship\b[^>]*\/>/g)].map((m) => m[0]).filter((r) => r.includes(JUMP_MARK));
	for (const r of marks) {
		const id = /\bId="([^"]+)"/.exec(r)?.[1];
		const to = new RegExp(JUMP_MARK.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "(\\w+)").exec(r)?.[1];
		if (!id || !to) continue;
		// 태그를 통째로 다시 쓴다 — pptxgenjs 는 빈 action="" 을 이미 적어, 덧붙이면 속성이 둘이 되어 PowerPoint 가 파일을 열지 못한다
		xml = xml.replace(/<a:(hlinkClick|hlinkHover)\b([^>]*?)\s*(\/?)>/g, (tag, name: string, attrs: string, end: string) => {
			if (!attrs.includes(`r:id="${id}"`)) return tag;
			const rest = attrs.replace(/\s*\b(r:id|action)="[^"]*"/g, "");
			return `<a:${name} r:id="" action="ppaction://hlinkshowjump?jump=${to}"${rest}${end ? "/" : ""}>`;
		});
		rels = rels.replace(r, "");
	}
	return { xml, rels };
}

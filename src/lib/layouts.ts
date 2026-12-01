// 슬라이드 레이아웃 — PowerPoint 「홈 › 슬라이드 › 새 슬라이드 · 레이아웃」의 쪽 틀 (2026.12.01).
//
// 목차
//   LAYOUTS        틀 아홉: 제목 슬라이드 · 제목 및 내용 · 콘텐츠 2개 · 구역 머리글 · 제목만 · 빈 화면 · 비교 · 캡션 있는 콘텐츠 · 캡션 있는 그림.
//                  자리는 쪽 크기의 % (그림 · HTML 이 같은 수를 쓴다). 2026.12.01 : 비교 · 캡션 있는 콘텐츠 · 캡션 있는 그림을 더했다 (PowerPoint Office 테마의 자리)
//   layoutHtml     틀 → 쪽 HTML(<section class="slide" data-layout>). 개체 틀은 비어 있는 data-ph 요소다
//   relayout       지금 쪽을 다른 틀로 — 개체 틀(data-ph)의 내용을 이름이 맞는 새 개체 틀로 옮긴다. 옮길 곳이 없는 내용이 있으면 null (Claude 에게 맡긴다).
//                  같은 틀로 부르면 「다시 설정」이다: 개체 틀의 자리 · 크기 · 서식을 틀대로 되돌리고 내용 · 개체 틀 밖 요소는 그대로 둔다
//
// 개체 틀은 빈 요소다 — 비워 두면 쇼 · PPTX 에 아무것도 나가지 않는다. 「제목을 입력하세요」 같은 안내 글은 편집 화면에서만 rt.js 가 ::before 로 보인다.
// 글자 크기 · 색 · 글꼴은 테마 클래스(.t-display · .t-title · .t-subtitle · .t-body)와 변수만 쓴다 — 템플릿을 바꾸면 따라 바뀐다.
// 템플릿이 layouts 에 같은 id 로 HTML 을 주면 그것을 쓴다 (회사 양식의 표지처럼 틀이 정해진 경우)

export type LayoutId = "title" | "titleContent" | "twoContent" | "section" | "titleOnly" | "blank" | "comparison" | "captionContent" | "captionPicture";
export type PhName = "title" | "subtitle" | "body" | "left" | "right" | "leftHead" | "rightHead" | "caption" | "picture";
/** 개체 틀 하나 — 자리(쪽 %) · 글자 위계 클래스 · 세로 맞춤 */
export interface Ph { name: PhName; x: number; y: number; w: number; h: number; cls: string; v?: "top" | "middle" | "bottom"; muted?: boolean }
export interface Layout { id: LayoutId; phs: Ph[] }

const TITLE: Ph = { name: "title", x: 6, y: 6, w: 88, h: 15, cls: "t-title", v: "middle" };
export const LAYOUTS: Layout[] = [
	{ id: "title", phs: [{ name: "title", x: 8, y: 26, w: 84, h: 26, cls: "t-display", v: "bottom" }, { name: "subtitle", x: 8, y: 56, w: 84, h: 14, cls: "t-subtitle", muted: true }] },
	{ id: "titleContent", phs: [TITLE, { name: "body", x: 6, y: 25, w: 88, h: 67, cls: "t-body" }] },
	{ id: "twoContent", phs: [TITLE, { name: "left", x: 6, y: 25, w: 42.5, h: 67, cls: "t-body" }, { name: "right", x: 51.5, y: 25, w: 42.5, h: 67, cls: "t-body" }] },
	{ id: "section", phs: [{ name: "title", x: 8, y: 34, w: 84, h: 22, cls: "t-display", v: "bottom" }, { name: "subtitle", x: 8, y: 59, w: 84, h: 12, cls: "t-body", muted: true }] },
	{ id: "titleOnly", phs: [TITLE] },
	{ id: "blank", phs: [] },
	// 비교 — 두 칸 위에 칸 머리 (PowerPoint 「비교」)
	{ id: "comparison", phs: [{ ...TITLE, y: 5 },
		{ name: "leftHead", x: 6, y: 22, w: 43, h: 8, cls: "t-subtitle", v: "bottom" }, { name: "left", x: 6, y: 31, w: 43, h: 61, cls: "t-body" },
		{ name: "rightHead", x: 51, y: 22, w: 43, h: 8, cls: "t-subtitle", v: "bottom" }, { name: "right", x: 51, y: 31, w: 43, h: 61, cls: "t-body" }] },
	// 캡션 있는 콘텐츠 · 그림 — 왼쪽 좁은 칸에 제목 · 설명, 오른쪽 넓은 칸에 내용 · 그림
	{ id: "captionContent", phs: [{ name: "title", x: 6, y: 7, w: 33, h: 18, cls: "t-subtitle", v: "bottom" }, { name: "body", x: 42, y: 7, w: 52, h: 82, cls: "t-body" }, { name: "caption", x: 6, y: 27, w: 33, h: 62, cls: "t-caption" }] },
	{ id: "captionPicture", phs: [{ name: "title", x: 6, y: 7, w: 33, h: 18, cls: "t-subtitle", v: "bottom" }, { name: "picture", x: 42, y: 7, w: 52, h: 82, cls: "t-body" }, { name: "caption", x: 6, y: 27, w: 33, h: 62, cls: "t-caption" }] },
];
export const layoutOf = (id: string | undefined) => LAYOUTS.find((l) => l.id === id);

/** 개체 틀의 안내 글 키 (i18n) — PowerPoint 와 같은 말 */
export const PH_PROMPT: Record<PhName, string> = { title: "phTitle", subtitle: "phSubtitle", body: "phBody", left: "phBody", right: "phBody", leftHead: "phBody", rightHead: "phBody", caption: "phBody", picture: "phPicture" };

/** 개체 틀 하나의 HTML — 비어 있는 요소. 내용(inner)을 주면 채운다 */
function phHtml(p: Ph, prompt: string, inner = "") {
	const pos = `position:absolute;left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%`;
	// 제목은 세로 맞춤을 flex 로 — 글이 한 덩이라 flex 줄 나눔 문제가 없다. 본문은 문단이 여럿이라 보통 블록
	const v = p.v === "middle" ? ";display:flex;flex-direction:column;justify-content:center" : p.v === "bottom" ? ";display:flex;flex-direction:column;justify-content:flex-end" : "";
	const muted = p.muted ? ";color:var(--muted)" : "";
	return `<div class="${p.cls}" data-ph="${p.name}" data-ph-text="${prompt.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" style="${pos}${v}${muted}">${inner}</div>`;
}

/** 틀 → 쪽 HTML 의 <section>. prompt 는 개체 틀 이름 → 안내 글. tpl 이 같은 id 의 HTML 을 주면 그것 */
export function layoutHtml(id: LayoutId, prompt: (n: PhName) => string, tpl?: Partial<Record<LayoutId, string>>) {
	if (tpl?.[id]) return tpl[id]!;
	const l = layoutOf(id)!;
	return `<section class="slide" data-layout="${id}">\n${l.phs.map((p) => "\t" + phHtml(p, prompt(p.name))).join("\n")}\n</section>`;
}

/** 옛 개체 틀 → 새 개체 틀 이름. 같은 이름이 없으면 비슷한 자리로 (본문 ↔ 왼쪽, 부제목 → 본문) */
const MOVE: Record<PhName, PhName[]> = {
	title: ["title"], subtitle: ["subtitle", "caption", "body", "left"], body: ["body", "left", "picture"], left: ["left", "body"], right: ["right", "body", "picture"],
	leftHead: ["leftHead", "subtitle", "body", "left"], rightHead: ["rightHead", "body", "right"], caption: ["caption", "subtitle", "body", "left"], picture: ["picture", "body", "right"],
};

/**
 * 지금 쪽의 HTML 을 다른 틀로 — PowerPoint 처럼 개체 틀의 내용을 같은 갈래의 새 개체 틀로 옮기고, 개체 틀이 아닌 요소(그림 · 도형 …)는 그대로 둔다.
 * 틀로 만든 쪽이 아니거나(data-layout 이 없다) 옮길 곳이 없는 내용이 남으면 null — 그때는 Claude 에게 배치를 맡긴다
 */
export function relayout(src: string, id: LayoutId, prompt: (n: PhName) => string): string | null {
	const doc = new DOMParser().parseFromString(src, "text/html");
	const sec = doc.querySelector("section.slide");
	if (!sec || !sec.hasAttribute("data-layout")) return null;
	const target = layoutOf(id)!;
	const filled = new Map<PhName, string>();
	for (const el of [...sec.querySelectorAll(":scope > [data-ph]")]) {
		const name = el.getAttribute("data-ph") as PhName;
		const inner = el.innerHTML.trim();
		el.remove();
		if (!inner) continue;
		const to = (MOVE[name] ?? []).find((n) => target.phs.some((p) => p.name === n) && !filled.has(n));
		if (!to) return null;
		filled.set(to, inner);
	}
	const rest = [...sec.children].map((c) => "\t" + c.outerHTML);
	sec.setAttribute("data-layout", id);
	sec.innerHTML = "\n" + [...target.phs.map((p) => "\t" + phHtml(p, prompt(p.name), filled.get(p.name) ?? "")), ...rest].join("\n") + "\n";
	const doctype = /^\s*<!doctype[^>]*>/i.exec(src)?.[0] ?? "<!doctype html>";
	return doctype + "\n" + doc.documentElement.outerHTML + "\n";
}

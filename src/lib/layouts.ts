// 슬라이드 레이아웃 — PowerPoint 「홈 › 슬라이드 › 새 슬라이드 · 레이아웃」의 쪽 틀 (2026.12.01).
//
// 목차
//   LAYOUTS        틀 아홉: 제목 슬라이드 · 제목 및 내용 · 콘텐츠 2개 · 구역 머리글 · 제목만 · 빈 화면 · 비교 · 캡션 있는 콘텐츠 · 캡션 있는 그림.
//                  자리는 쪽 크기의 % (그림 · HTML 이 같은 수를 쓴다). 2026.12.01 : 비교 · 캡션 있는 콘텐츠 · 캡션 있는 그림을 더했다 (PowerPoint Office 테마의 자리)
//   layoutHtml     틀 → 쪽 HTML(<section class="slide" data-layout>). 개체 틀은 비어 있는 data-ph 요소다
//   relayout       지금 쪽을 다른 틀로 — 개체 틀(data-ph)의 내용을 이름이 맞는 새 개체 틀로 옮긴다. 옮길 곳이 없는 내용이 있으면 null (Claude 에게 맡긴다).
//                  같은 틀로 부르면 「다시 설정」이다: 개체 틀의 자리 · 크기 · 서식을 틀대로 되돌리고 내용 · 개체 틀 밖 요소는 그대로 둔다
//   프레젠테이션 레이아웃    DeckLayout · layoutList · layoutLabel — 프레젠테이션마다 레이아웃을 새로 만들고 · 이름 바꾸고 · 지우고 · 복제한다 (deck.json layouts · 「보기 › 슬라이드 마스터」 · 2026.12.02).
//                  고친 틀은 layouts/<id>.html 한 파일 — 쪽 파일과 같은 꼴이라 Claude 가 읽고 고치고, 마스터 보기가 쪽 편집기(rt.js)로 연다
//   sectionOf · phsOf · newPlaceholder   파일에서 틀 꺼내기 · 개체 틀 자리(갤러리 그림) · 개체 틀 넣기(제목 · 내용 · 텍스트 · 그림)
//   레이아웃 손보기  insertLayout · duplicateLayout · renameLayout · removeLayout · materialize — 다음 deck.json 과 쓸 파일을 셈한다 (store.editLayouts 가 한 걸음으로 쓴다)
//
// 개체 틀은 빈 요소다 — 비워 두면 쇼 · PPTX 에 아무것도 나가지 않는다. 「제목을 입력하세요」 같은 안내 글은 편집 화면에서만 rt.js 가 ::before 로 보인다.
// 글자 크기 · 색 · 글꼴은 테마 클래스(.t-display · .t-title · .t-subtitle · .t-body)와 변수만 쓴다 — 템플릿을 바꾸면 따라 바뀐다.
// 템플릿이 layouts 에 같은 id 로 HTML 을 주면 그것을 쓴다 (회사 양식의 표지처럼 틀이 정해진 경우)

export type LayoutId = "title" | "titleContent" | "twoContent" | "section" | "titleOnly" | "blank" | "comparison" | "captionContent" | "captionPicture";
/** 개체 틀 이름. 프레젠테이션에서 넣은 개체 틀은 같은 갈래가 둘째부터 번호가 붙는다(body2) — 옮길 곳을 찾을 때는 번호를 떼고 본다 (baseName) */
export type PhName = "title" | "subtitle" | "body" | "left" | "right" | "leftHead" | "rightHead" | "caption" | "picture" | "text";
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
export const PH_PROMPT: Record<PhName, string> = { title: "phTitle", subtitle: "phSubtitle", body: "phBody", left: "phBody", right: "phBody", leftHead: "phBody", rightHead: "phBody", caption: "phBody", picture: "phPicture", text: "phBody" };
/** 번호를 뗀 개체 틀 이름 — body2 → body */
export const baseName = (n: string) => n.replace(/\d+$/, "") as PhName;

/** 개체 틀 하나의 HTML — 비어 있는 요소. 내용(inner)을 주면 채운다 */
function phHtml(p: Ph, prompt: string, inner = "") {
	const pos = `position:absolute;left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%`;
	// 제목은 세로 맞춤을 flex 로 — 글이 한 덩이라 flex 줄 나눔 문제가 없다. 본문은 문단이 여럿이라 보통 블록
	const v = p.v === "middle" ? ";display:flex;flex-direction:column;justify-content:center" : p.v === "bottom" ? ";display:flex;flex-direction:column;justify-content:flex-end" : "";
	const muted = p.muted ? ";color:var(--muted)" : "";
	return `<div class="${p.cls}" data-ph="${p.name}" data-ph-text="${prompt.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" style="${pos}${v}${muted}">${inner}</div>`;
}

/** 틀 → 쪽 HTML 의 <section>. prompt 는 개체 틀 이름 → 안내 글. tpl 이 같은 id 의 HTML 을 주면 그것 */
export function layoutHtml(id: LayoutId, prompt: (n: PhName) => string, tpl?: Partial<Record<string, string>>) {
	if (tpl?.[id]) return tpl[id]!;
	const l = layoutOf(id)!;
	return `<section class="slide" data-layout="${id}">\n${l.phs.map((p) => "\t" + phHtml(p, prompt(p.name))).join("\n")}\n</section>`;
}

/** 옛 개체 틀 → 새 개체 틀 이름. 같은 이름이 없으면 비슷한 자리로 (본문 ↔ 왼쪽, 부제목 → 본문) */
const MOVE: Record<PhName, PhName[]> = {
	title: ["title"], subtitle: ["subtitle", "caption", "body", "text", "left"], body: ["body", "left", "text", "picture"], left: ["left", "body", "text"], right: ["right", "body", "text", "picture"],
	leftHead: ["leftHead", "subtitle", "body", "text", "left"], rightHead: ["rightHead", "body", "text", "right"], caption: ["caption", "subtitle", "text", "body", "left"], picture: ["picture", "body", "right"],
	text: ["text", "body", "caption", "subtitle", "left"],
};

/**
 * 지금 쪽의 HTML 을 다른 틀로 — PowerPoint 처럼 개체 틀의 내용을 같은 갈래의 새 개체 틀로 옮기고, 개체 틀이 아닌 요소(그림 · 도형 …)는 그대로 둔다.
 * 틀로 만든 쪽이 아니거나(data-layout 이 없다) 옮길 곳이 없는 내용이 남으면 null — 그때는 Claude 에게 배치를 맡긴다.
 * target 은 프레젠테이션 · 템플릿이 준 틀 HTML(<section>) — 주면 그 개체 틀을 그대로 쓰고, 없으면 기본 틀 (2026.12.02).
 * 틀의 개체 틀이 아닌 요소(프레젠테이션에서 그려 넣은 도형)는 옮겨 오지 않는다 — 새 슬라이드에만 따라 들어간다
 */
export function relayout(src: string, id: string, prompt: (n: PhName) => string, target?: string): string | null {
	const doc = new DOMParser().parseFromString(src, "text/html");
	const sec = doc.querySelector("section.slide");
	if (!sec || !sec.hasAttribute("data-layout")) return null;
	// 새 틀의 개체 틀 — 이름과, 내용을 받아 HTML 을 만드는 것
	let dest: { name: string; make: (inner: string) => string }[];
	if (target) {
		const t = new DOMParser().parseFromString(target, "text/html").querySelector("section.slide");
		if (!t) return null;
		dest = [...t.querySelectorAll(":scope > [data-ph]")].map((el) => ({
			name: el.getAttribute("data-ph") || "body",
			make: (inner: string) => { const c = el.cloneNode(false) as Element; c.innerHTML = inner; return c.outerHTML; },
		}));
	} else {
		const l = layoutOf(id);
		if (!l) return null;
		dest = l.phs.map((p) => ({ name: p.name, make: (inner: string) => phHtml(p, prompt(p.name), inner) }));
	}
	const filled = new Map<number, string>();
	for (const el of [...sec.querySelectorAll(":scope > [data-ph]")]) {
		const name = el.getAttribute("data-ph") || "";
		const inner = el.innerHTML.trim();
		el.remove();
		if (!inner) continue;
		// 같은 이름(번호까지) → 같은 갈래 → 비슷한 자리 차례로, 아직 빈 개체 틀에
		const cands = [name, ...(MOVE[baseName(name)] ?? [])];
		let to = -1;
		for (const n of cands) {
			to = dest.findIndex((d, k) => !filled.has(k) && (d.name === n || baseName(d.name) === n));
			if (to >= 0) break;
		}
		if (to < 0) return null;
		filled.set(to, inner);
	}
	const rest = [...sec.children].map((c) => "\t" + c.outerHTML);
	sec.setAttribute("data-layout", id);
	sec.innerHTML = "\n" + [...dest.map((d, k) => "\t" + d.make(filled.get(k) ?? "")), ...rest].join("\n") + "\n";
	const doctype = /^\s*<!doctype[^>]*>/i.exec(src)?.[0] ?? "<!doctype html>";
	return doctype + "\n" + doc.documentElement.outerHTML + "\n";
}

// ── 프레젠테이션 레이아웃 (2026.12.02) ──────────────────────────────────────────────
// deck.json layouts 가 없으면 기본 아홉 틀 그대로다. 마스터 보기에서 레이아웃을 손보면 그때 목록 전체를 deck.json 에 적는다
// (차례 · 이름 · 지운 것을 남기려고). 기본 틀은 file 없이 id 만 — 템플릿이 그 id 의 HTML 을 주면 그것, 아니면 layoutHtml 의 기본 자리다.
// 고친 틀 · 새 틀은 layouts/<id>.html 에 쪽 파일과 같은 꼴(<link ../theme.css> · <section class="slide" data-layout>)로 둔다.

/** 프레젠테이션의 레이아웃 하나 — id 는 기본 틀이면 LayoutId, 새로 만든 것이면 "L" 로 시작한다. name 이 없으면 기본 틀 이름 */
/** whole — 원본 그대로 들인 PPTX 의 쪽에서 만든 틀 (2026.12.03): 새 쪽이 틀 전체(도형 · 그림 · 글)를 그대로 복사하고, 틀 그림을 층으로 깔지 않는다 */
export interface DeckLayout { id: string; name?: string; file?: string; whole?: boolean }

export const isBuiltIn = (id: string | undefined): id is LayoutId => !!layoutOf(id);
/** 프레젠테이션이 쓰는 레이아웃 목록 (차례대로) */
export const layoutList = (deck: { layouts?: DeckLayout[] }): DeckLayout[] => (deck.layouts?.length ? deck.layouts : LAYOUTS.map((l) => ({ id: l.id })));
/** 레이아웃 이름 — 고친 이름, 기본 틀이면 i18n 이름(builtIn), 아니면 id */
export const layoutLabel = (l: DeckLayout, builtIn: (id: LayoutId) => string) => l.name?.trim() || (isBuiltIn(l.id) ? builtIn(l.id) : l.id);

/** 쪽 · 틀 파일에서 <section class="slide"> 를 꺼낸다 */
/** 가져온 쪽 → 레이아웃 틀 (원본 그대로 들인 PPTX 템플릿 · 2026.12.03). 글이 든 맨 위 요소를 개체 틀로 — 제목 글은 title, 나머지는 text · text2 ….
 *  이 틀은 whole 이라 새 쪽이 통째로 복사한다. 개체 틀 표시는 다른 틀로 바꿀 때(relayout) 글을 옮길 자리를 알려 준다 */
export function markTextPlaceholders(section: string, title: string): string {
	const sec = new DOMParser().parseFromString(section, "text/html").querySelector("section");
	if (!sec) return section;
	const t = title.replace(/\s+/g, " ").trim();
	let n = 0, titled = false;
	for (const el of [...sec.children]) {
		const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
		if (!txt || el.hasAttribute("data-ph") || el.querySelector("img")) continue;
		if (!titled && t && txt.startsWith(t.slice(0, 20))) { el.setAttribute("data-ph", "title"); titled = true; continue; }
		n++;
		el.setAttribute("data-ph", n > 1 ? `text${n}` : "text");
	}
	return sec.outerHTML;
}

export function sectionOf(html: string): string | null {
	return new DOMParser().parseFromString(html, "text/html").querySelector("section.slide")?.outerHTML ?? null;
}

const pct = (v: string, full: number) => (/%$/.test(v) ? parseFloat(v) : /px$/.test(v) ? (parseFloat(v) / full) * 100 : NaN);
/** 틀 HTML 의 개체 틀 자리 (쪽 %) — 레이아웃 갤러리 그림이 칠한다. 자리를 모르는 개체 틀은 뺀다 */
export function phsOf(section: string, size = { w: 1280, h: 720 }): { name: string; x: number; y: number; w: number; h: number }[] {
	const sec = new DOMParser().parseFromString(section, "text/html").querySelector("section.slide");
	if (!sec) return [];
	return [...sec.querySelectorAll<HTMLElement>(":scope > [data-ph]")].map((el) => ({
		name: el.getAttribute("data-ph") || "",
		x: pct(el.style.left, size.w), y: pct(el.style.top, size.h), w: pct(el.style.width, size.w), h: pct(el.style.height, size.h),
	})).filter((p) => [p.x, p.y, p.w, p.h].every(Number.isFinite));
}

/** 「개체 틀 삽입」 갈래 — PowerPoint 의 콘텐츠 · 텍스트 · 그림과 제목 */
export type PhKind = "title" | "body" | "text" | "picture";
/** 넣을 개체 틀 HTML — 이름은 갈래 이름, 이미 있으면 번호를 붙인다(body2). 자리는 쪽 가운데쯤(PowerPoint 는 끌어 그린 자리) */
export function newPlaceholder(section: string, kind: PhKind, prompt: (n: PhName) => string): string {
	const used = new Set([...section.matchAll(/data-ph="([\w-]+)"/g)].map((m) => m[1]));
	let name: string = kind, k = 2;
	while (used.has(name)) name = `${kind}${k++}`;
	const at: Record<PhKind, Ph> = {
		title: { ...TITLE, name: "title" },
		body: { name: "body", x: 20, y: 30, w: 60, h: 50, cls: "t-body" },
		text: { name: "text", x: 25, y: 40, w: 50, h: 20, cls: "t-body" },
		picture: { name: "picture", x: 30, y: 28, w: 40, h: 50, cls: "t-body" },
	};
	return phHtml({ ...at[kind], name: name as PhName }, prompt(kind));
}

// ── 레이아웃 손보기 — 다음 목록과 쓸 파일을 셈한다 (store.editLayouts 가 deck.json 과 함께 한 걸음으로 쓴다) ──
export interface LayoutEdit { layouts: DeckLayout[]; files: { file: string; text: string }[] }
/** 틀의 지금 HTML(<section>) — 파일이 있으면 그 파일에서, 없으면 템플릿 · 기본 틀 */
export type LayoutSource = (l: DeckLayout) => Promise<string>;
const newLayoutId = () => "L" + Math.random().toString(36).slice(2, 8);
export const layoutFile = (id: string) => `layouts/${id}.html`;
/** 틀 HTML 의 data-layout 을 바꾼다 */
export const withLayoutId = (section: string, id: string) => section.replace(/(<section\b[^>]*?)\s+data-layout="[^"]*"/, "$1").replace(/<section\b/, `<section data-layout="${id}"`);

/** 새 레이아웃 — PowerPoint 「레이아웃 삽입」처럼 제목 개체 틀 하나. after 바로 다음 자리에(없으면 끝에) */
export function insertLayout(list: DeckLayout[], after: string | null, name: string, page: (section: string) => string, prompt: (n: PhName) => string): LayoutEdit & { id: string } {
	const id = newLayoutId();
	const section = `<section class="slide" data-layout="${id}">\n\t${newPlaceholder("", "title", prompt)}\n</section>`;
	const i = after ? list.findIndex((l) => l.id === after) : -1;
	const at = i >= 0 ? i + 1 : list.length;
	return { id, layouts: [...list.slice(0, at), { id, name, file: layoutFile(id) }, ...list.slice(at)], files: [{ file: layoutFile(id), text: page(section) }] };
}

/** 복제 — 같은 틀을 새 id 로 바로 다음에. 이름은 PowerPoint 처럼 앞에 번호(「1_제목 및 내용」) */
export async function duplicateLayout(list: DeckLayout[], id: string, label: string, read: LayoutSource, page: (section: string) => string): Promise<LayoutEdit & { id: string }> {
	const src = list.find((l) => l.id === id);
	if (!src) return { id, layouts: list, files: [] };
	const nid = newLayoutId();
	const section = withLayoutId((await read(src)) || `<section class="slide"></section>`, nid);
	const names = new Set(list.map((l) => l.name));
	let k = 1;
	while (names.has(`${k}_${label}`)) k++;
	const at = list.indexOf(src) + 1;
	return { id: nid, layouts: [...list.slice(0, at), { id: nid, name: `${k}_${label}`, file: layoutFile(nid), ...(src.whole ? { whole: true } : {}) }, ...list.slice(at)], files: [{ file: layoutFile(nid), text: page(section) }] };
}

export const renameLayout = (list: DeckLayout[], id: string, name: string): DeckLayout[] => list.map((l) => (l.id === id ? { ...l, name: name.trim() || undefined } : l));
/** 지우기 — 쓰는 쪽이 있는 틀 · 마지막 하나는 지우지 않는다 (PowerPoint 도 막는다). 파일은 남긴다(지난 판 · 되돌리기가 읽는다) */
export const removeLayout = (list: DeckLayout[], id: string, used: Set<string>): DeckLayout[] | null => (used.has(id) || list.length <= 1 ? null : list.filter((l) => l.id !== id));

/** 기본 틀을 파일로 — 마스터 보기에서 그 틀을 처음 고칠 때. 이미 파일이면 그대로 */
export async function materialize(list: DeckLayout[], id: string, read: LayoutSource, page: (section: string) => string): Promise<LayoutEdit> {
	const l = list.find((x) => x.id === id);
	if (!l || l.file) return { layouts: list, files: [] };
	const section = await read(l);
	return { layouts: list.map((x) => (x.id === id ? { ...x, file: layoutFile(id) } : x)), files: [{ file: layoutFile(id), text: page(section) }] };
}

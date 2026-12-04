// 표시 — 무대에 그은 펜 · 화살표. 핀과 같은 것으로 다룬다(번호 · 의견 · 요청칸 위 쌓기 · 보내기 한 번에 함께 감).
// 핀은 「이것」 한 점, 펜은 「이 범위 · 이 줄」(동그라미 · 밑줄), 화살표는 「이쪽으로 · 저것을」(옮기기 · 가리키기) — 말로 풀기 어려운 위치 지시를 손으로 그리게 한다.
//
// 목차
//   Tool · Shape · shapePath   도구와 표시 모양 → SVG 경로 (무대 그리기 · 그림 굽기가 같은 경로를 쓴다)
//   badgeAt · aimAt            번호 표식 자리(선 밖) · 가리킨 요소를 물을 자리(화살촉)
//   describe                   Claude 에게 보낼 말 — 좌표로 푼다
//   markedPictures             보낼 때 표시를 그 쪽 그림 위에 그려 첨부로 남긴다 (Claude 가 Read 로 본다)
import { api } from "./api";
import { type Deck, slideSize } from "./deck";
import { ask, offscreen } from "./frames";
import { type Key, tNow } from "./i18n";
import type { PinNote } from "./prompt";

/** 의견 도구 — 핀 · 펜 · 화살표.
 *  2026.12.01 : 핀 도구를 따로 두고 상자를 뺐다. 전에는 「긋는 도구에서 누르기만 하면 핀」이라 핀을 꽂을 도구가 눈에 보이지 않았고,
 *  상자는 펜으로 동그라미를 치는 것과 뜻이 같았다. 긋는 도구에서 누르기만 하면 핀이 되는 것은 그대로 둔다 (도구를 바꾸지 않고 섞어 쓴다) */
/** memo — 나만 보는 메모 핀 (피그마 댓글처럼 · 2026.12.03). Claude 에게 보내지 않고 남는다. 「Claude 에게 보내기」로 요청이 된다 */
export type Tool = "pin" | "pen" | "arrow" | "memo";
/** 그은 표시 모양. box 는 도구에서 뺐지만, 이미 꽂아 둔 상자 표시(pins.json · 지난 턴 되살리기)는 그대로 그리고 보낸다 */
export type MarkKind = "pen" | "arrow" | "box";
/** pts 는 슬라이드 1:1 픽셀의 [x0, y0, x1, y1, …]. 화살표 · 상자는 시작점과 끝점 두 점.
 *  from — 화살표 꼬리 자리의 요소. 핀의 target 은 화살촉 자리의 요소다 — 「이것을 저기로」는 두 끝이 다른 요소라 하나만 주면 어느 쪽이 옮길 것인지 Claude 가 모른다 */
export interface Shape { kind: MarkKind; pts: number[]; from?: { tag: string; text: string } }

/** 표시 색 — 그림에 구워 넣을 때도 같은 색. 슬라이드 위에서 눈에 띄도록 테마와 무관하게 고정한다 */
export const MARK = "#e8553a";
/** 표시 종류를 글자 한 자로 — 대화 칸 핀 목록 · 핀 메모 머리에 (핀은 비워 둔다) */
export const MARK_GLYPH = { pen: "〰", arrow: "→", box: "▭" } as const;

export function shapePath(s: Shape): string {
	const p = s.pts;
	if (s.kind === "box") {
		const [x0, y0, x1, y1] = p;
		return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
	}
	if (s.kind === "arrow") {
		const [x0, y0, x1, y1] = p;
		const a = Math.atan2(y1 - y0, x1 - x0), h = 18;
		const l = [x1 - h * Math.cos(a - 0.45), y1 - h * Math.sin(a - 0.45)], r = [x1 - h * Math.cos(a + 0.45), y1 - h * Math.sin(a + 0.45)];
		return `M${x0} ${y0}L${x1} ${y1}M${l[0]} ${l[1]}L${x1} ${y1}L${r[0]} ${r[1]}`;
	}
	// 펜 — 점 사이 가운데를 잇는 2차 곡선으로 매끈하게. 손떨림 각이 그대로 보이면 지저분하다
	if (p.length < 4) return `M${p[0]} ${p[1]}l0.01 0`;
	let d = `M${p[0]} ${p[1]}`;
	for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
	return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
}

export function bbox(s: Shape) {
	const xs = s.pts.filter((_, i) => i % 2 === 0), ys = s.pts.filter((_, i) => i % 2 === 1);
	return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** 너무 작게 그은 것(실수로 누른 것)은 표시로 치지 않는다 */
export const tiny = (s: Shape) => { const b = bbox(s); return Math.max(b.x1 - b.x0, b.y1 - b.y0) < 6; };

const R = Math.round;
export function describe(s: Shape): string {
	const b = bbox(s);
	if (s.kind === "arrow") return `an arrow from (${R(s.pts[0])}, ${R(s.pts[1])})${s.from ? ` (its tail is on <${s.from.tag}>${s.from.text ? ` "${s.from.text}"` : ""})` : ""} pointing to (${R(s.pts[2])}, ${R(s.pts[3])})`;
	if (s.kind === "box") return `a box around (${R(b.x0)}, ${R(b.y0)})–(${R(b.x1)}, ${R(b.y1)})`;
	return `a freehand mark over (${R(b.x0)}, ${R(b.y0)})–(${R(b.x1)}, ${R(b.y1)})`;
}

/** 글이 없는 요소를 사람이 읽는 말로 — 태그 이름(<section> · <div>)은 무엇을 가리켰는지 알려 주지 못했다 (2026.12.01).
 *  화면 표기에만 쓴다. Claude 에게 가는 말(prompt.ts · describe)은 태그를 그대로 싣는다 */
const TAG_WORD: [RegExp, Key][] = [
	[/^(img|picture|figure|svg|canvas)$/, "tagPicture"],
	[/^(table|thead|tbody|tr|td|th|caption)$/, "tagTable"],
	[/^h[1-6]$/, "tagHeading"],
	[/^(ul|ol|li|dl|dt|dd)$/, "tagList"],
	[/^(video|audio)$/, "tagMedia"],
	[/^(a|button)$/, "tagLink"],
	[/^(p|span|b|i|em|strong|small|label|blockquote|pre|code)$/, "tagText"],
	// 쪽 뿌리(section) · 배치용 칸 — 빈 자리를 찍으면 여기에 닿는다
	[/^(section|body|main|article|html)$/, "tagSlide"],
];
export const tagWord = (tag: string) => tNow(TAG_WORD.find(([r]) => r.test(tag.toLowerCase()))?.[1] ?? "tagShape");

/** 쪽별 핀 수(전체 · 안 끝난 것). 의견 글만 바뀌면 같은 문자열이라, 이 문자열만 구독하는 쪽 목록 · 이어 보기는 다시 그려지지 않는다 */
export function pinCountKey(pins: { slide: string; done?: boolean }[]): string {
	const all = new Map<string, number>();
	const open = new Map<string, number>();
	for (const p of pins) {
		all.set(p.slide, (all.get(p.slide) ?? 0) + 1);
		if (!p.done) open.set(p.slide, (open.get(p.slide) ?? 0) + 1);
	}
	let s = "";
	for (const [id, n] of all) s += `${id}\t${n}\t${open.get(id) ?? 0}\n`;
	return s;
}

/** 핀이 가리킨 것을 한 줄로 — 핀 메모 머리 · 핀 목록. 화살표에 꼬리 요소가 있으면 「꼬리 → 머리」 */
export function pointed(target?: { tag: string; text: string }, shape?: Shape) {
	const el = (t?: { tag: string; text: string }) => (t ? t.text || tagWord(t.tag) : "");
	if (shape?.kind === "arrow" && shape.from) return `${el(shape.from)} → ${el(target) || "…"}`;
	return el(target);
}

/** 번호 표식 자리 — 선 밖에 둔다. gap 은 표식 반지름 + 틈(슬라이드 px).
 *  화살표는 몸통 가운데의 옆(위쪽, 세로 화살표면 오른쪽) — 머리에 두면 가리키는 곳을, 꼬리에 두면 옮길 것을 덮는다.
 *  펜 · 상자는 감싼 네모의 오른쪽 위 바깥(안의 글 · 동그라미를 가리지 않게).
 *  2026.12.01 : 전에는 꼬리 · 끝점 바로 위에 놓아 선이 번호를 꿰뚫고 지나갔다. 꼬리 뒤로 빼 보니 「이것을 저기로」의 「이것」(꼬리 자리 글)을 덮어 가운데 옆으로 옮겼다 */
export function badgeAt(s: Shape, gap: number) {
	if (s.kind === "arrow") {
		const [x0, y0, x1, y1] = s.pts;
		const len = Math.hypot(x1 - x0, y1 - y0) || 1;
		// 몸통에 수직인 방향 — 위쪽을 고르고, 수평 성분만 있으면(세로 화살표) 오른쪽
		let nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
		if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
		return { x: (x0 + x1) / 2 + nx * gap, y: (y0 + y1) / 2 + ny * gap };
	}
	const b = bbox(s), d = gap * 0.75;
	return { x: b.x1 + d, y: b.y0 - d };
}

/** 가리킨 요소를 물을 자리 — 화살표는 머리(가리키는 곳), 펜 · 상자는 가운데. 화살표 꼬리의 요소는 따로 묻는다 (Workspace placePin · Shape.from) */
export function aimAt(s: Shape) {
	if (s.kind === "arrow") return { x: s.pts[2], y: s.pts[3] };
	const b = bbox(s);
	return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
}

/** 가운데에 아무것도 없을 때 다시 물을 자리 — 펜으로 그은 밑줄은 글자 아래 빈자리를 지나간다. 선 바로 위(14px)를 묻는다 */
export function aimAbove(s: Shape) {
	const b = bbox(s);
	return { x: (b.x0 + b.x1) / 2, y: b.y0 - 14 };
}

/** 핀 · 표시가 있는 쪽마다 지금 모양을 굽고 그 위에 표시와 번호를 그려 .decko/attach 에 둔다.
 *  좌표 글만으로는 Claude 가 「어디를 가리키는지」를 자주 잘못 짚는다 — 그림을 같이 주면 바로 본다. 언제 굽는지는 needsPicture */
/** 그림을 붙일 핀인가 — 그은 표시, 또는 요소를 못 잡은 핀(빈자리 · 쪽 바탕). 요소를 잡은 핀은 CSS 경로 · HTML 조각이 글로 가서 그림이 없어도 정확하다 */
export const needsPicture = (n: { shape?: Shape; target?: { path: number[] | null } }) => !!n.shape || !n.target?.path?.length;

export async function markedPictures(dir: string, id: string, deck: Deck, notes: PinNote[]): Promise<string[]> {
	const out: string[] = [];
	for (const slide of [...new Set(notes.map((n) => n.slide))]) {
		const ref = deck.slides.find((s) => s.id === slide);
		if (!ref) continue;
		const { w, h } = slideSize(deck, ref);
		const { win, dispose } = await offscreen(id, ref.file, w, h);
		let snap: any;
		try { snap = await ask(win, { t: "snapshot", scale: 1 }, 60000); } finally { dispose(); }
		if (snap.error) continue;
		const img = new Image();
		img.src = snap.data;
		await img.decode();
		const c = document.createElement("canvas");
		c.width = w;
		c.height = h;
		const g = c.getContext("2d")!;
		g.drawImage(img, 0, 0, w, h);
		g.lineCap = g.lineJoin = "round";
		for (const n of notes.filter((x) => x.slide === slide)) {
			let at = { x: n.x, y: n.y };
			if (n.shape) {
				// 흰 테두리를 먼저 깔아 붉은 바탕 · 사진 위에서도 표시가 묻히지 않게 (무대 .marks .halo 와 같다)
				const path = new Path2D(shapePath(n.shape));
				g.strokeStyle = "rgba(255,255,255,0.9)";
				g.lineWidth = 8;
				g.stroke(path);
				g.strokeStyle = MARK;
				g.lineWidth = 4;
				g.stroke(path);
				at = badgeAt(n.shape, 17);
			}
			// 핀은 무대와 같은 물방울 — 끝이 그 자리를 찌르고 번호는 위에. 2026.12.01 : 전에는 번호 동그라미를 그 자리 한가운데 그려 가리킨 글자를 덮었다
			const pin = !n.shape;
			const cy = pin ? at.y - 24 : at.y;
			const drop = (r: number) => {
				g.beginPath();
				g.arc(at.x, cy, r, 0, Math.PI * 2);
				if (pin) { g.moveTo(at.x + r * 0.62, cy + r * 0.78); g.lineTo(at.x, at.y + (r - 13) * 1.4); g.lineTo(at.x - r * 0.62, cy + r * 0.78); g.closePath(); } // 원과 같은 돌림(시계 방향) — 반대로 돌면 겹친 자리가 비어 나온다
				g.fill();
			};
			g.fillStyle = "#fff";
			drop(15);
			g.fillStyle = MARK;
			drop(13);
			g.fillStyle = "#fff";
			g.font = "600 14px sans-serif";
			g.textAlign = "center";
			g.textBaseline = "middle";
			g.fillText(String(n.n), at.x, cy + 1);
		}
		const rel = `.decko/attach/marks-${slide}-${Date.now().toString(36)}.png`;
		await api.writeB64(dir, rel, c.toDataURL("image/png").split(",")[1]);
		out.push(rel);
	}
	return out;
}

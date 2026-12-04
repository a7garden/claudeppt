// 인쇄 · 유인물 (PowerPoint 「파일 › 인쇄」) — 2026.12.01
// 쪽마다 A4 한 장을 캔버스에 그려(슬라이드 그림 · 메모 글 · 머리글 · 쪽 번호) JPEG 로 굽고, pdf.ts imagePdf 로 묶는다.
// 글꼴을 PDF 에 심지 않아도 한글 메모가 그대로 나온다 — 캔버스가 이 PC 의 글꼴로 그린다. 대신 PDF 의 글자는 고를 수 없다(인쇄용이라 괜찮다).
//
// 목차
//   PrintOpts · layout   인쇄 모양 → A4 한 장 안의 슬라이드 칸 · 메모 칸 · 필기 줄 칸 (순수 계산 · 시험한다)
//   pickSlides           범위 · 숨긴 슬라이드로 인쇄할 쪽 고르기
//   renderPage           한 장을 캔버스에 그린다 (미리 보기와 PDF 가 함께 쓴다)
//   printPdf             모든 장 → PDF 바이트
import type { Deck, SlideRef } from "./deck";
import { notesHfOf } from "./headerFooter";
import { imagePdf, snapSlide } from "./pdf";

/** 인쇄 대상 — PowerPoint 와 같은 셋: 전체 페이지 슬라이드 · 슬라이드 노트 · 유인물 */
export type PrintKind = "full" | "notes" | "handout";
export const HANDOUT_PER = [1, 2, 3, 4, 6, 9] as const;
export interface PrintOpts {
	kind: PrintKind;
	/** 유인물 한 장의 슬라이드 수 */
	per: (typeof HANDOUT_PER)[number];
	/** 가로 — 슬라이드 노트 · 유인물만. 전체 페이지 슬라이드는 슬라이드 모양을 따른다 */
	landscape: boolean;
	/** 슬라이드 테두리 */
	frame: boolean;
	/** 숨긴 슬라이드도 인쇄 */
	hidden: boolean;
	/** 슬라이드 지정 (1 부터의 번호) — null 이면 모두 */
	range: number[] | null;
}
export interface Rect { x: number; y: number; w: number; h: number }

/** A4 를 150dpi 로 — 인쇄에 충분하고 쪽 그림이 너무 크지 않다 */
export const A4 = { w: 1240, h: 1754 };
/** A4 의 pt (PDF 쪽 크기) */
export const A4_PT = { w: 595.28, h: 841.89 };
const M = 70; // 여백 (약 1.2cm)
const BAND = 56; // 머리글 · 바닥글 띠

/** 유인물 칸 나누기 [열, 행] — PowerPoint 와 같게 3 장 세로는 왼쪽에 슬라이드 · 오른쪽에 필기 줄 */
function grid(per: number, landscape: boolean): [number, number] {
	const t: Record<number, [number, number]> = landscape
		? { 1: [1, 1], 2: [2, 1], 3: [3, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] }
		: { 1: [1, 1], 2: [1, 2], 3: [1, 3], 4: [2, 2], 6: [2, 3], 9: [3, 3] };
	return t[per] ?? [1, 1];
}

/** 칸 안에 슬라이드 비율로 꽉 차게 · 가운데 */
function fit(box: Rect, aspect: number): Rect {
	const w = Math.min(box.w, box.h * aspect), h = w / aspect;
	return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** 한 장의 모양 — page 는 장 크기(px), cells 는 슬라이드 칸(차례대로), notes 는 메모 칸, lines 는 칸마다 필기 줄 칸(유인물 3 장 세로만) */
export function layout(o: PrintOpts, aspect: number): { page: { w: number; h: number }; cells: Rect[]; notes: Rect | null; lines: Rect[] } {
	const land = o.kind === "full" ? aspect >= 1 : o.landscape;
	const page = land ? { w: A4.h, h: A4.w } : { ...A4 };
	if (o.kind === "full") return { page, cells: [fit({ x: M, y: M, w: page.w - M * 2, h: page.h - M * 2 }, aspect)], notes: null, lines: [] };
	// 슬라이드 노트 — 위쪽 절반 남짓에 슬라이드, 그 아래 메모
	const body = { x: M, y: M + BAND, w: page.w - M * 2, h: page.h - M * 2 - BAND * 2 };
	if (o.kind === "notes") {
		const cell = fit({ x: body.x, y: body.y, w: body.w, h: body.h * 0.46 }, aspect);
		const top = cell.y + cell.h + 48;
		return { page, cells: [cell], notes: { x: body.x, y: top, w: body.w, h: body.y + body.h - top }, lines: [] };
	}
	const [cols, rows] = grid(o.per, land);
	const lined = o.per === 3 && !land;
	const GAP = 36;
	const cw = (body.w - GAP * (cols - 1)) / cols, ch = (body.h - GAP * (rows - 1)) / rows;
	const cells: Rect[] = [], lines: Rect[] = [];
	for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
		const box = { x: body.x + c * (cw + GAP), y: body.y + r * (ch + GAP), w: cw, h: ch };
		if (lined) {
			// 왼쪽 절반에 슬라이드 (왼쪽 맞춤), 오른쪽 절반에 필기 줄
			const half = (box.w - GAP) / 2, s = fit({ ...box, w: half }, aspect);
			cells.push({ ...s, x: box.x });
			lines.push({ x: box.x + half + GAP, y: s.y, w: half, h: s.h });
		} else cells.push(fit(box, aspect));
	}
	return { page, cells, notes: null, lines };
}

/** 인쇄할 쪽 — 범위(1 부터) 안, 숨긴 슬라이드는 o.hidden 일 때만. 자리만 받은 쪽(공유 덱의 남 담당)은 늘 뺀다 */
export function pickSlides(slides: SlideRef[], o: Pick<PrintOpts, "hidden" | "range">): SlideRef[] {
	return slides.filter((s, i) => !!s.file && (o.hidden || !s.skip) && (!o.range || o.range.includes(i + 1)));
}

/** 장 수 */
export function pageCount(o: PrintOpts, n: number, aspect: number) {
	return Math.ceil(n / layout(o, aspect).cells.length);
}

/** 글을 칸 너비로 줄 나눔 — 띄어쓰기 자리에서 끊는다(한글 문서 꼴: 「메 / 모」처럼 낱말을 가르지 않는다). 한 줄보다 긴 낱말만 글자 단위로 자른다.
 *  넘치는 줄은 버리고 마지막 줄 끝에 … */
export function wrap(g: Pick<CanvasRenderingContext2D, "measureText">, text: string, w: number, maxLines: number): string[] {
	const out: string[] = [];
	const fits = (x: string) => g.measureText(x).width <= w;
	for (const para of text.split(/\r?\n/)) {
		let line = "";
		for (const word of para.split(/(?<=\s)/)) {
			if (fits(line + word.trimEnd())) { line += word; continue; }
			if (line.trim()) { out.push(line.trimEnd()); line = ""; }
			// 한 줄보다 긴 낱말 — 글자 단위로
			for (const ch of [...word]) {
				if (!fits(line + ch) && line) { out.push(line); line = ""; }
				line += ch;
			}
		}
		out.push(line.trimEnd());
	}
	if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/.?$/, "…"); }
	return out;
}

const FONT = `"Pretendard", "Malgun Gothic", "맑은 고딕", sans-serif`;

/** 한 장을 캔버스에 — imgs 는 이 장의 슬라이드 그림(차례대로) · notes 는 같은 차례의 메모. no 는 장 번호(1 부터) */
/** meta.hf — 머리글/바닥글 「메모 및 유인물」을 정해 두었으면 그 글(notesHfOf). 없으면 예전처럼 제목 · 오늘 날짜 · 장 번호 */
export function renderPage(c: HTMLCanvasElement, o: PrintOpts, aspect: number, imgs: CanvasImageSource[], notes: string[], meta: { title: string; date: string; no: number; hf?: ReturnType<typeof notesHfOf> }) {
	const L = layout(o, aspect);
	c.width = L.page.w;
	c.height = L.page.h;
	const g = c.getContext("2d")!;
	g.fillStyle = "#fff";
	g.fillRect(0, 0, c.width, c.height);
	// 머리글 · 날짜(위) · 바닥글 · 페이지 번호(아래) — 전체 페이지 슬라이드는 슬라이드만 (PowerPoint 와 같다).
	// 「메모 및 유인물」을 정해 두었으면 PowerPoint 자리 그대로: 머리글 왼쪽 위 · 날짜 오른쪽 위 · 바닥글 왼쪽 아래 · 번호 오른쪽 아래
	if (o.kind !== "full") {
		const t = meta.hf ?? { header: meta.title, date: meta.date, num: String(meta.no) };
		g.fillStyle = "#555";
		g.font = `22px ${FONT}`;
		g.textBaseline = "middle";
		g.textAlign = "left";
		if (t.header) g.fillText(t.header, M, M + BAND / 2, c.width / 2);
		if (t.footer) g.fillText(t.footer, M, c.height - M - BAND / 2, c.width / 2);
		g.textAlign = "right";
		if (t.date) g.fillText(t.date, c.width - M, M + BAND / 2);
		if (t.num) g.fillText(t.num, c.width - M, c.height - M - BAND / 2);
	}
	L.cells.forEach((r, i) => {
		const img = imgs[i];
		if (!img) return;
		// 칸과 비율이 다른 쪽(쪽마다 다른 크기 · 2026.12.04)은 늘이지 않고 칸 가운데에 맞춰 넣는다
		const nw = (img as HTMLImageElement).naturalWidth || r.w, nh = (img as HTMLImageElement).naturalHeight || r.h;
		const k = Math.min(r.w / nw, r.h / nh), iw = nw * k, ih = nh * k;
		g.drawImage(img, r.x + (r.w - iw) / 2, r.y + (r.h - ih) / 2, iw, ih);
		if (o.frame) { g.strokeStyle = "#444"; g.lineWidth = 2; g.strokeRect(r.x, r.y, r.w, r.h); }
		const ln = L.lines[i];
		if (ln) {
			g.strokeStyle = "#bbb"; g.lineWidth = 1.5;
			for (let y = ln.y + 44; y <= ln.y + ln.h; y += 44) { g.beginPath(); g.moveTo(ln.x, y); g.lineTo(ln.x + ln.w, y); g.stroke(); }
		}
	});
	if (L.notes && notes[0]) {
		const size = 26, lh = Math.round(size * 1.55);
		g.fillStyle = "#222";
		g.font = `${size}px ${FONT}`;
		g.textAlign = "left";
		g.textBaseline = "top";
		wrap(g, notes[0], L.notes.w, Math.floor(L.notes.h / lh)).forEach((t, k) => g.fillText(t, L.notes!.x, L.notes!.y + k * lh));
	}
}

/** 이 PC 의 날짜 꼴 (머리글) */
export const today = () => new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: "long" }).format(new Date());

/** 모든 장 → PDF. 쪽 그림은 쪽마다 한 번만 굽는다 (cache 를 주면 미리 보기에서 구운 것을 다시 쓴다) */
export async function printPdf(deck: Deck, projectId: string, o: PrintOpts, progress: (i: number, n: number) => void, cache = new Map<string, HTMLImageElement>(), revOf: (id: string) => number = () => 0): Promise<Uint8Array> {
	const list = pickSlides(deck.slides, o);
	if (!list.length) throw new Error("no slides");
	const aspect = deck.size.w / deck.size.h;
	const per = layout(o, aspect).cells.length;
	const pages: { jpeg: Uint8Array; w: number; h: number }[] = [];
	const c = document.createElement("canvas");
	for (let p = 0; p * per < list.length; p++) {
		const part = list.slice(p * per, p * per + per);
		const imgs: HTMLImageElement[] = [];
		for (const s of part) {
			progress(pages.length * per + imgs.length, list.length);
			imgs.push(await slideImage(deck, projectId, s, cache, revOf(s.id)));
		}
		renderPage(c, o, aspect, imgs, part.map((s) => s.notes || ""), { title: deck.title, date: today(), no: p + 1, hf: deck.hfNotes ? notesHfOf(deck.hfNotes, p + 1) : undefined });
		const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("JPEG"))), "image/jpeg", 0.9));
		pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height });
	}
	progress(list.length, list.length);
	const land = layout(o, aspect).page.w > layout(o, aspect).page.h;
	return imagePdf(pages, land ? A4_PT.h : A4_PT.w, land ? A4_PT.w : A4_PT.h, deck.title);
}

/** 쪽 그림 (1배) — 같은 쪽 · 같은 판이면 다시 굽지 않는다 */
export async function slideImage(deck: Deck, projectId: string, s: SlideRef, cache: Map<string, HTMLImageElement>, rev = 0): Promise<HTMLImageElement> {
	const key = `${s.id}:${rev}`;
	const hit = cache.get(key);
	if (hit) return hit;
	const img = new Image();
	img.src = await snapSlide(deck, projectId, s.file, 1);
	await img.decode();
	cache.set(key, img);
	return img;
}

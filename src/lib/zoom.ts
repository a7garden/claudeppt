// 확대/축소(줌) — PowerPoint 「삽입 › 링크 › 확대/축소」 (2026.12.01)
//   슬라이드 확대/축소   지금 쪽에 다른 쪽의 미리 보기를 둔다. 쇼에서 누르면 그 쪽으로 확대해 들어가고, 그 쪽이 끝나면 돌아온다
//   구역 확대/축소       구역의 첫 쪽 미리 보기. 누르면 그 구역을 다 보이고 돌아온다
//   요약 확대/축소       고른 쪽들을 구역의 시작으로 삼고(구역이 없으면 만든다) 그 앞에 구역 확대/축소를 모은 요약 쪽을 새로 넣는다
//
// 쪽에는 <img data-zoom="slide|section" data-link="#slide:<id>" src="../assets/zoom/<id>.png"> 로 둔다.
//   링크(data-link)는 링크 기능(links.ts)을 그대로 쓴다 — PPTX 에는 「그림 + 그 쪽으로 가는 하이퍼링크」로 나간다.
//   PowerPoint 의 확대/축소 개체(p164 확장)는 PowerPoint 2019 이상만 알아보고 꼴이 깊어, 모든 판에서 되는 링크 그림을 골랐다. 돌아오기는 PPTX 에 없다
//   data-zoom-return="0" 이면 돌아오지 않는다 (PowerPoint 「확대/축소로 돌아가기」를 끈 것)
// 「확대/축소」 서식 탭 (2026.12.02 · Ribbon.tsx ZoomTab · rt.js zoomSet)
//   data-zoom-dur="1.5"  쇼에서 확대해 들어가는 시간(초). 없으면 ZOOM_SEC
//   확대/축소 배경       바탕을 비우고 구운 미리 보기 <id>-clear.png 로 바꾼다 (zoomPicKind "clear")
//   이미지 변경          assets/ 의 다른 그림 — 쪽이 바뀌어도 다시 굽지 않는다. 「이미지 원래대로」는 미리 보기로 되돌린다
//   테두리 · 효과        그림 테두리 · 그림자 그대로 — PPTX 에서도 그림 서식으로 열린다. 돌아가기 · 기간은 PPTX 에 없다
// 미리 보기 그림은 앱이 그 쪽을 화면 밖에서 굽는다(rt.js snapshot). 쪽이 바뀌면 다시 굽는다 (Workspace useZoomThumbs)
import { api, bytesFromB64 } from "./api";
import { type Deck, type SlideRef, slideSize } from "./deck";
import { ask, offscreen } from "./frames";
import { ranges } from "./sections";

export type ZoomKind = "slide" | "section";
/** 쇼에서 확대해 들어가는 기본 시간(초) — data-zoom-dur 이 없을 때 */
export const ZOOM_SEC = 0.6;
/** 미리 보기 그림 자리 — 쪽 하나에 그림 하나. 여러 확대/축소가 같은 쪽을 가리키면 같은 그림을 쓴다. clear 는 바탕을 비운 것 (확대/축소 배경) */
export const zoomRel = (id: string, clear = false) => `assets/zoom/${id}${clear ? "-clear" : ""}.png`;
/** 쪽 HTML 에서 쓰는 주소 (slides/ 안에서 본 자리) */
export const zoomSrc = (id: string, clear = false) => `../${zoomRel(id, clear)}`;
/** 지금 그림이 무엇인가 — 미리 보기 · 바탕을 비운 미리 보기 · 바꾼 그림 */
export function zoomPicKind(src: string, id: string | null): "thumb" | "clear" | "custom" {
	const s = src.split("?")[0];
	return id && s === zoomSrc(id) ? "thumb" : id && s === zoomSrc(id, true) ? "clear" : "custom";
}

/** 그 쪽의 미리 보기를 굽는다 — 쪽 크기의 절반. clear 면 쪽 바탕을 비우고 (확대/축소 배경) */
export async function makeThumb(dir: string, projectId: string, deck: Deck, id: string, clear = false): Promise<boolean> {
	const ref = deck.slides.find((s) => s.id === id);
	if (!ref?.file) return false;
	const { win, dispose } = await offscreen(projectId, ref.file, slideSize(deck, ref).w, slideSize(deck, ref).h);
	try {
		const r: any = await ask(win, { t: "snapshot", scale: 0.5, clear }, 30000);
		if (r.error || typeof r.data !== "string") return false;
		await api.writeBytes(dir, zoomRel(id, clear), bytesFromB64(r.data.split(",")[1]));
		return true;
	} finally { dispose(); }
}

/** n 개의 미리 보기 자리 — 쪽 가운데에 한 줄에 4개까지, 16:9 쪽이면 하나 320×180. top 아래로 둔다 */
export function zoomGrid(n: number, W: number, H: number, top = 0): { x: number; y: number; w: number; h: number }[] {
	if (n <= 0) return [];
	const per = Math.min(4, n), rows = Math.ceil(n / per), gap = 28;
	const w = Math.min(320, (W - 160 - gap * (per - 1)) / per), h = (w * H) / W;
	const total = rows * h + (rows - 1) * gap, y0 = top + Math.max(0, (H - top - total) / 2);
	return Array.from({ length: n }, (_, i) => {
		const row = Math.floor(i / per), inRow = row === rows - 1 ? n - row * per : per;
		const x0 = (W - (inRow * w + (inRow - 1) * gap)) / 2;
		return { x: Math.round(x0 + (i % per) * (w + gap)), y: Math.round(y0 + row * (h + gap)), w: Math.round(w), h: Math.round(h) };
	});
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** 확대/축소 그림 하나의 HTML — 대체 텍스트는 그 쪽(구역) 이름 */
export function zoomHtml(kind: ZoomKind, id: string, title: string, r: { x: number; y: number; w: number; h: number }) {
	return `<img data-zoom="${kind}" data-link="#slide:${id}" src="${zoomSrc(id)}" alt="${esc(title)}" style="position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;border:1px solid var(--line, #d0d0d0);border-radius:4px;object-fit:cover">`;
}

/** 쇼에서 확대해 들어간 뒤 돌아올 때 — 그 쪽(슬라이드) · 그 구역의 마지막 보이는 쪽(구역). 못 찾으면 -1 */
export function zoomUntil(kind: ZoomKind, target: number, slides: SlideRef[], sections: Deck["sections"]): number {
	if (target < 0) return -1;
	let to = target + 1;
	if (kind === "section") {
		const r = ranges(slides, sections).find((x) => target >= x.from && target < x.to);
		if (r) to = r.to;
	}
	for (let i = to - 1; i >= target; i--) if (!slides[i].skip) return i;
	return target;
}

/** 요약 확대/축소 — 고른 쪽들이 구역의 시작이 되게 구역을 맞춘다. 이미 시작이면 그대로, 아니면 그 쪽 이름으로 구역을 더한다 */
export function summarySections(deck: Deck, starts: string[]): NonNullable<Deck["sections"]> {
	const have = deck.sections ? [...deck.sections] : [];
	const order = new Map(deck.slides.map((s, i) => [s.id, i]));
	for (const id of starts) if (!have.some((s) => s.start === id)) have.push({ name: deck.slides.find((s) => s.id === id)?.title || "구역", start: id });
	// 첫 쪽에서 시작하지 않으면 앞에 「기본 구역」 — 구역은 첫 쪽부터 덮어야 한다 (sections.ts)
	if (!have.some((s) => order.get(s.start) === 0) && deck.slides[0]) have.push({ name: "기본 구역", start: deck.slides[0].id });
	return have.sort((a, b) => (order.get(a.start) ?? 0) - (order.get(b.start) ?? 0));
}

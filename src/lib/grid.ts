// 눈금자 · 눈금선 · 안내선 (PowerPoint 「보기 › 표시」) — 2026.12.01
//
// 무엇을 어디에 두나
//   눈금자 · 눈금선을 켜는지 · 눈금 간격 · 「개체를 눈금에 맞춤」 은 보는 사람의 취향이라 이 PC 에 기억한다 (useGrid).
//   표 「레이아웃 › 눈금선 보기」(테두리 없는 칸 경계를 편집 화면에 점선으로 · rt.js drawTblGrid)도 같은 까닭으로 여기 둔다 (2026.12.02)
//   안내선은 덱에 둔다 — deck.json guides { x: [세로 안내선의 x], y: [가로 안내선의 y] } (쪽 px). PowerPoint 도 안내선을 덱 파일에 두어
//   팀원 · 지난 판 · 내보낸 PPTX 가 같은 안내선을 본다. 안내선을 옮기는 것도 고치기라 되돌리기 한 칸이다.
//   켜고 끄기는 「안내선」 하나다 — 쪽 여백 테두리(PageGuides)와 끌어 만든 안내선을 함께 보이고, 보일 때만 끌기가 안내선에 붙는다.
//   2026.12.04 : 안내선을 한 번도 만지지 않은 덱(guides 없음)은 쪽 가운데 가로 · 세로 안내선 둘을 보인다 (PowerPoint 와 같다).
//   전에는 켜도 여백 점선만 보여 「안내선이 안 된다」로 읽혔다. 하나라도 옮기거나 지우면 그때 덱에 쓴다 · 모두 지우면 빈 목록으로 남긴다.
//
// 자리 셈은 PowerPoint 처럼 쪽 가운데가 0 이다 — 눈금자 숫자가 가운데에서 양쪽으로 커지고, 눈금선도 가운데에서 간격마다 긋는다.
//
// 목차
//   useGrid       눈금자 · 눈금선 · 간격(cm) · 눈금에 맞춤 · 표 눈금선 보기
//   CM · GRID_STEPS   1cm 의 쪽 px · 간격 고르기
//   ticks         눈금자 눈금 — 배율에 따라 0.25 · 0.5 · 1 · 2 cm 마다
//   snapAxis      한 축의 값을 가운데 기준 눈금에 붙인다 (rt.js 와 같은 셈)
//   guideList · freeSpot   덱의 안내선(없으면 가운데 둘) · 새 안내선을 둘 빈자리
//   guideXml · putGuides   PPTX presentation.xml 의 p15:sldGuideLst
import { create } from "zustand";

/** 쪽 1px = 1/96 in → 1cm 는 96/2.54 px */
export const CM = 96 / 2.54;
/** 눈금 간격 고르기 (cm) — PowerPoint 「눈금 및 안내선」의 cm 값 가운데 자주 쓰는 것 */
export const GRID_STEPS = [0.2, 0.25, 0.5, 1, 2];

const KEY = "decko.grid";
type G = { ruler: boolean; grid: boolean; step: number; snap: boolean; tblGrid: boolean };
const load = (): G => {
	// 2026.12.02 : 표 눈금선 보기는 끈 채로 시작한다. PowerPoint 기본값(켬)과 다르지만, 켜 두면 테두리 없는 표가 있는 기존 덱에 점선이 새로 보여 낯설다 (사용자 결정)
	const d: G = { ruler: false, grid: false, step: 0.5, snap: true, tblGrid: false };
	try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return d; }
};
export const useGrid = create<G & { set: (p: Partial<G>) => void }>()((set, get) => ({
	...load(),
	set: (p) => {
		set(p);
		const { ruler, grid, step, snap, tblGrid } = get();
		try { localStorage.setItem(KEY, JSON.stringify({ ruler, grid, step, snap, tblGrid })); } catch {}
	},
}));

/** 눈금자 눈금 — 쪽 길이 len(px)를 가운데 0 기준으로. scale 은 화면 배율.
 *  눈금 사이가 화면에서 6px 보다 좁아지지 않게 작은 눈금 간격을 고르고, 큰 눈금(숫자)은 그 4배마다 */
export function ticks(len: number, scale: number): { at: number; label: string | null }[] {
	const minor = [0.25, 0.5, 1, 2, 5].find((c) => c * CM * scale >= 6) ?? 5;
	const major = minor * 4;
	const mid = len / 2;
	const out: { at: number; label: string | null }[] = [];
	const n = Math.floor(mid / (minor * CM));
	for (let k = -n; k <= n; k++) {
		const cm = k * minor;
		const on = Math.abs(cm / major - Math.round(cm / major)) < 1e-6;
		out.push({ at: mid + cm * CM, label: on ? String(Math.abs(Math.round(cm * 100) / 100)) : null });
	}
	return out;
}

/** v 를 가운데(origin) 기준 step 간격 눈금의 가장 가까운 자리로 — tol 안이면 그 자리, 아니면 null */
export function snapAxis(v: number, origin: number, step: number, tol: number): number | null {
	if (!(step > 0)) return null;
	const at = origin + Math.round((v - origin) / step) * step;
	return Math.abs(at - v) <= tol ? at : null;
}

export type Guides = { x: number[]; y: number[] };

/** 이 덱의 안내선 — 한 번도 만지지 않았으면(guides 없음) 쪽 가운데 세로 · 가로 하나씩 */
export function guideList(g: Guides | undefined, w: number, h: number): Guides {
	return g ?? { x: [w / 2], y: [h / 2] };
}

/** 새 안내선을 둘 자리 — v 에 이미 있으면 1cm 씩 비껴 빈자리로. 겹쳐 두면 하나로 합쳐져 더한 것이 안 보인다 */
export function freeSpot(list: number[], v: number, len: number): number {
	const taken = (p: number) => list.some((q) => Math.abs(q - p) < 1);
	const at = Math.round(Math.min(Math.max(v, 0), len) * 2) / 2;
	for (let k = 0; k < 40; k++) {
		for (const p of k ? [at + k * CM, at - k * CM] : [at]) {
			const r = Math.round(p * 2) / 2;
			if (r >= 0 && r <= len && !taken(r)) return r;
		}
	}
	return at;
}

/** 안내선 하나를 쪽 안 자리로 다듬는다 — 쪽 밖이면 null (끌어 내 놓으면 지운다) */
export function clampGuide(v: number, len: number): number | null {
	if (v < 0 || v > len) return null;
	return Math.round(v * 2) / 2;
}

// ── PPTX ── PowerPoint 2013 부터 presentation.xml 확장 목록의 p15:sldGuideLst. pos 단위는 1/8 pt (쪽 1px = 0.75pt → 6)
const GUIDE_URI = "{EFAFB233-063F-42B5-8137-9DF3F51BA10A}";
const P15 = "http://schemas.microsoft.com/office/powerpoint/2012/main";

export function guideXml(g: { x: number[]; y: number[] } | undefined): string {
	if (!g || (!g.x.length && !g.y.length)) return "";
	let id = 0;
	// PowerPoint 가 쓰는 꼴 그대로 (2026.12.01 PowerPoint 로 안내선을 더해 저장한 파일과 견주었다): orient 가 없으면 세로, 가로는 orient="horz".
	// userDrawn · 색(clr)까지 갖춰야 연다 — 빠뜨린 파일은 PowerPoint 가 아예 열지 못했다
	const one = (orient: "vert" | "horz", px: number) =>
		`<p15:guide id="${++id}"${orient === "horz" ? ` orient="horz"` : ""} pos="${Math.round(px * 6)}" userDrawn="1"><p15:clr><a:srgbClr val="A4A3A4"/></p15:clr></p15:guide>`;
	return `<p:ext uri="${GUIDE_URI}"><p15:sldGuideLst xmlns:p15="${P15}">${[...g.x.map((x) => one("vert", x)), ...g.y.map((y) => one("horz", y))].join("")}</p15:sldGuideLst></p:ext>`;
}

/** 가져오기 — presentation.xml 의 안내선 → 쪽 px. emuToPx 는 가져온 덱의 EMU → 쪽 px 비율 (1pt = 12700 EMU, pos 는 1/8 pt) */
export function readGuides(pres: Document, emuToPx: number): { x: number[]; y: number[] } | undefined {
	const g = { x: [] as number[], y: [] as number[] };
	for (const e of pres.getElementsByTagName("p15:guide")) {
		const v = Math.round((Number(e.getAttribute("pos")) / 8) * 12700 * emuToPx * 2) / 2;
		if (Number.isFinite(v)) (e.getAttribute("orient") === "horz" ? g.y : g.x).push(v);
	}
	return g.x.length || g.y.length ? g : undefined;
}

/** presentation.xml 에 안내선을 넣는다 — 있던 것은 바꾸고, extLst 가 없으면 만든다 */
export function putGuides(pres: string, ext: string): string {
	if (!ext) return pres;
	const clean = pres.replace(new RegExp(`<p:ext uri="${GUIDE_URI.replace(/[{}]/g, "\\$&")}">[\\s\\S]*?</p:ext>`), "");
	const close = clean.indexOf("</p:extLst>");
	if (close >= 0) return clean.slice(0, close) + ext + clean.slice(close);
	const end = clean.lastIndexOf("</p:presentation>");
	return end < 0 ? pres : clean.slice(0, end) + `<p:extLst>${ext}</p:extLst>` + clean.slice(end);
}

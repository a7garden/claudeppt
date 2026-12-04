// 그림 픽셀 효과 — 「그림 서식」의 배경 제거 (2026.12.02).
// 2026.12.04 : 꾸밈 효과 여덟(연필 스케치 · 유리 · 시멘트 …)을 뺐다. PowerPoint 2010 시절 꾸밈이라 업무 덱에서 쓰지 않고, PowerPoint 에서 효과로 다시 고치지도 못했다.
// 결과는 새 PNG 로 assets/ 에 두고 원본은 그대로 남긴다 (PicTools.tsx). PowerPoint 도 효과를 입힌 그림을 본 그림으로 담는다.
// 쪽 HTML 에는 원본(data-pic-orig) · 배경 제거 값(data-pic-bg)을 남겨, 다시 고칠 때 원본에서 새로 만든다.
// 새 의존성 없이 캔버스 ImageData 위에서 돈다. 잡음은 자리로 정해지는 해시라 같은 값이면 늘 같은 그림이 나온다 (같은 파일 이름을 다시 쓴다)
//
// 목차
//   Px · clonePx           RGBA 픽셀 묶음 (ImageData 와 같은 꼴)
//   removeBackground       가장자리에서 이어진 비슷한 색을 지운다 · 허용 오차 · 보관할/제거할 영역 표시 붓 · 가장자리 부드럽게
//   bgParse · bgText       data-pic-bg 값 읽기 · 쓰기
//   picFileName            결과 파일 이름 (원본 이름 + 값의 해시)

/** RGBA 픽셀 — ImageData 와 같은 꼴 (data 는 가로줄 차례 · 픽셀마다 4칸) */
export interface Px { data: Uint8ClampedArray; width: number; height: number }

export const clonePx = (p: Px): Px => ({ data: new Uint8ClampedArray(p.data), width: p.width, height: p.height });

// ── 배경 제거 ──────────────────────────────────────────────────────────
// PowerPoint 는 사각형 안을 전경으로 보고 나머지를 배경으로 잡아 둘레를 다듬는다(GrabCut 류). 같은 계산은 무거워서
// 가장자리에서 시작해 비슷한 색으로 이어진 곳을 배경으로 본다. 사진의 피사체가 가장자리에 닿아 있으면 붓으로 고친다.
//   허용 오차 0~100  씨앗 색과의 거리 문턱 (RGB 거리). 클수록 많이 지운다
//   씨앗            가장자리 픽셀 가운데 가장자리의 주된 색(전체의 5% 넘는 색 무리)에 가까운 것 · 「제거할 영역」 붓 자리
//   보관할 영역      붓 자리는 지우지 않고 넘어가지도 않는다 (벽)
//   가장자리         남은 픽셀이 지운 곳과 맞닿고 배경 색에 조금 가까우면 반투명으로 — 계단이 덜 보인다

/** 표시 붓 한 획 — keep 이면 보관할 영역, 아니면 제거할 영역. 자리 · 굵기는 그림 크기에 대한 비율(0~1, 굵기는 긴 변 기준) */
export interface BgMark { keep: boolean; r: number; pts: number[] }
export interface BgOpts { tol: number; marks: BgMark[] }

/** 허용 오차(0~100) → RGB 거리 문턱. 2026.12.02 : 25 가 흰 · 단색 바탕 사진에서 둘레를 덜 먹으며 바탕을 다 지웠다 */
export const bgThreshold = (tol: number) => 6 + Math.max(0, Math.min(100, tol)) * 2.2;
export const BG_DEFAULT: BgOpts = { tol: 25, marks: [] };

/** 붓 획을 픽셀 표지로 — 1 이면 칠한 자리 */
function rasterMarks(w: number, h: number, marks: BgMark[], keep: boolean) {
	const out = new Uint8Array(w * h);
	const s = Math.max(w, h);
	const dot = (cx: number, cy: number, r: number) => {
		const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
		const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
		for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) out[y * w + x] = 1;
	};
	for (const m of marks) {
		if (m.keep !== keep || m.pts.length < 2) continue;
		const r = Math.max(1, m.r * s);
		let px = m.pts[0] * w, py = m.pts[1] * h;
		dot(px, py, r);
		for (let i = 2; i + 1 < m.pts.length; i += 2) {
			const x = m.pts[i] * w, y = m.pts[i + 1] * h;
			const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / Math.max(1, r / 2)));
			for (let k = 1; k <= n; k++) dot(px + ((x - px) * k) / n, py + ((y - py) * k) / n, r);
			px = x; py = y;
		}
	}
	return out;
}

/** 지울 곳 표지 — 1 이면 배경. 미리 보기(분홍으로 덮기)와 결과가 함께 쓴다 */
export function backgroundMask(p: Px, o: BgOpts): Uint8Array {
	const { data: d, width: w, height: h } = p;
	const T = bgThreshold(o.tol), T2 = T * T;
	const keep = rasterMarks(w, h, o.marks, true), rm = rasterMarks(w, h, o.marks, false);
	const bg = new Uint8Array(w * h);
	// 씨앗 색 — 퍼진 픽셀마다 처음 씨앗의 색을 물려받는다. 바로 옆 픽셀끼리만 견주면 그러데이션을 타고 피사체까지 번진다
	const sr = new Uint8Array(w * h), sg = new Uint8Array(w * h), sb = new Uint8Array(w * h);
	const queue = new Int32Array(w * h);
	let qh = 0, qt = 0;
	const seed = (i: number) => {
		if (bg[i] || keep[i]) return;
		bg[i] = 1; sr[i] = d[i * 4]; sg[i] = d[i * 4 + 1]; sb[i] = d[i * 4 + 2];
		queue[qt++] = i;
	};
	// 가장자리의 주된 색 — 4비트씩 줄인 색 칸에서 가장자리 픽셀 5% 넘게 모인 칸의 평균
	const edge: number[] = [];
	for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
	for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
	const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
	for (const i of edge) {
		const k = ((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4);
		const c = bins.get(k) || { n: 0, r: 0, g: 0, b: 0 };
		c.n++; c.r += d[i * 4]; c.g += d[i * 4 + 1]; c.b += d[i * 4 + 2];
		bins.set(k, c);
	}
	const main = [...bins.values()].filter((c) => c.n >= edge.length * 0.05).map((c) => [c.r / c.n, c.g / c.n, c.b / c.n]);
	for (const i of edge) {
		const a = d[i * 4 + 3];
		if (a < 16 || main.some(([r, g, b]) => (d[i * 4] - r) ** 2 + (d[i * 4 + 1] - g) ** 2 + (d[i * 4 + 2] - b) ** 2 <= T2)) seed(i);
	}
	for (let i = 0; i < w * h; i++) if (rm[i]) seed(i);
	while (qh < qt) {
		const i = queue[qh++], x = i % w;
		const r0 = sr[i], g0 = sg[i], b0 = sb[i];
		const try1 = (n: number) => {
			if (bg[n] || keep[n]) return;
			const k = n * 4;
			if (d[k + 3] >= 16 && (d[k] - r0) ** 2 + (d[k + 1] - g0) ** 2 + (d[k + 2] - b0) ** 2 > T2) return;
			bg[n] = 1; sr[n] = r0; sg[n] = g0; sb[n] = b0;
			queue[qt++] = n;
		};
		if (x > 0) try1(i - 1);
		if (x < w - 1) try1(i + 1);
		if (i >= w) try1(i - w);
		if (i < w * (h - 1)) try1(i + w);
	}
	return bg;
}

/** 배경을 지운 그림 (새 픽셀). 지운 곳은 투명, 지운 곳과 맞닿은 남은 픽셀은 배경 색에 가까운 만큼 반투명 */
export function removeBackground(p: Px, o: BgOpts): Px {
	const out = clonePx(p);
	const { data: d, width: w, height: h } = out;
	const bg = backgroundMask(p, o);
	const T = bgThreshold(o.tol);
	for (let i = 0; i < w * h; i++) {
		if (bg[i]) { d[i * 4 + 3] = 0; continue; }
		const x = i % w;
		const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < w * (h - 1) ? i + w : -1].filter((n) => n >= 0 && bg[n]);
		if (!nb.length) continue;
		// 맞닿은 배경 픽셀의 원래 색과의 거리 — 문턱 ~ 문턱 × 1.6 사이를 0 ~ 1 로
		const n = nb[0];
		const dist = Math.sqrt((d[i * 4] - p.data[n * 4]) ** 2 + (d[i * 4 + 1] - p.data[n * 4 + 1]) ** 2 + (d[i * 4 + 2] - p.data[n * 4 + 2]) ** 2);
		const k = Math.max(0.35, Math.min(1, (dist - T) / (T * 0.6)));
		d[i * 4 + 3] = Math.round(d[i * 4 + 3] * k);
	}
	return out;
}

// ── 쪽 HTML 값 ─────────────────────────────────────────────────────────

/** data-pic-bg 값 — {"tol":25,"marks":[[1,r,x,y,x,y…],…]} 꼴. 붓 자리 · 굵기는 1/1000 정수로 줄여 적는다 (쪽 HTML 이 덜 불어난다) */
export function bgText(o: BgOpts) {
	const q = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1000);
	return JSON.stringify({ tol: Math.round(o.tol), marks: o.marks.map((m) => [m.keep ? 1 : 0, q(m.r), ...m.pts.map(q)]) });
}
export function bgParse(v: string | null | undefined): BgOpts | null {
	if (!v) return null;
	try {
		const j = JSON.parse(v);
		const tol = Number(j?.tol);
		if (!Number.isFinite(tol)) return null;
		const marks = (Array.isArray(j.marks) ? j.marks : []).filter((m: unknown) => Array.isArray(m) && m.length >= 4)
			.map((m: number[]) => ({ keep: m[0] === 1, r: (+m[1] || 0) / 1000, pts: m.slice(2, 2 + Math.floor((m.length - 2) / 2) * 2).map((x) => (+x || 0) / 1000) }));
		return { tol: Math.max(0, Math.min(100, tol)), marks };
	} catch { return null; }
}

/** 짧은 해시 (FNV-1a · 36진) — 파일 이름에 */
export function hash36(text: string) {
	let n = 2166136261;
	for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
	return (n >>> 0).toString(36);
}

/** 결과 파일 이름 — assets/<원본 이름>-nobg-<값 해시>.png. 같은 원본 · 같은 값이면 같은 이름이라 다시 쓰지 않아도 된다.
 *  해시 글은 꾸밈 효과가 있던 때(효과 칸이 빈 것)와 같게 두어, 전에 만든 배경 제거 그림을 그대로 다시 쓴다 */
export function picFileName(orig: string, bg: string) {
	const base = (decodeURIComponent(orig.split(/[?#]/)[0].split("/").pop() || "picture").replace(/\.[^.]+$/, "").replace(/[^\w가-힣.-]+/g, "_") || "picture").slice(0, 40);
	return `assets/${base}-nobg-${hash36(`${orig}||${bg}`)}.png`;
}

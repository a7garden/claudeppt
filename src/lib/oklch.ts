// 색 제안 — 기준 색 하나에서 템플릿 색 한 벌(글자 · 바탕 · 강조 · 보조 색)을 OKLCH 로 만든다. 「설정 › 템플릿 › 색 제안」이 쓴다.
//
//   왜 OKLCH 인가   HSL 은 같은 밝기 값이라도 노랑은 밝고 파랑은 어둡게 보인다. OKLCH 는 L(밝기)이 눈에 보이는 밝기와 맞아,
//                   L · C 를 고정하고 색조만 돌리면 보조 색들이 같은 무게로 보인다 (차트 계열이 한 색만 튀지 않는다).
//   sRGB 범위       OKLCH 로 고른 색이 화면 · PPTX 에서 낼 수 없는 색일 수 있다. 색조 · 밝기는 두고 채도만 줄여 범위 안으로 넣는다 (CSS Color 4 와 같은 방식).
//   검사            강조 색은 바탕 위에서 3:1 이상 (WCAG 그래픽 기준) · 글자는 7:1 이상.
//                   보조 색은 이웃한 두 색의 차이(OKLab 거리 ×100)를 정상 시각 15 · 적색맹 · 녹색맹 흉내(Machado 2009) 8 을 목표로 순서와 밝기를 고른다.
//                   기준값은 dataviz 스킬의 범주형 팔레트 검사와 같다 — 그 검사기로 이 결과를 재 봤다 (2026.11.30).
//
// 2026.11.30 : 처음 만들었다. 템플릿 색을 사람이 하나씩 고르면 보조 색끼리 구분이 안 되거나 강조 색이 바탕에 묻히는 일이 잦았다.

type Vec = [number, number, number];
export interface Lch { l: number; c: number; h: number }

// ── 변환 ──
const toLin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGam = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function hexRgb(hex: string): Vec {
	const h = hex.replace("#", "");
	return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Vec;
}
const rgbHex = (v: Vec) => "#" + v.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();

function linToLab([r, g, b]: Vec): Vec {
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}
function labToLin([L, a, b]: Vec): Vec {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
}
const lchLab = ({ l, c, h }: Lch): Vec => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];

export function hexLch(hex: string): Lch {
	const [l, a, b] = linToLab(hexRgb(hex).map(toLin) as Vec);
	return { l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

const inGamut = (v: Vec) => v.every((x) => x >= -1e-4 && x <= 1 + 1e-4);

/** OKLCH → #RRGGBB. 범위 밖이면 밝기 · 색조를 두고 채도만 줄인다 (이분 탐색) */
export function lchHex(x: Lch): string {
	const l = Math.min(1, Math.max(0, x.l));
	let lin = labToLin(lchLab({ ...x, l }));
	if (!inGamut(lin)) {
		let lo = 0, hi = x.c;
		for (let i = 0; i < 24; i++) {
			const mid = (lo + hi) / 2;
			if (inGamut(labToLin(lchLab({ l, c: mid, h: x.h })))) lo = mid; else hi = mid;
		}
		lin = labToLin(lchLab({ l, c: lo, h: x.h }));
	}
	return rgbHex(lin.map(toGam) as Vec);
}

// ── 재기 ──
const lum = (hex: string) => { const [r, g, b] = hexRgb(hex).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** WCAG 2 대비 */
export function contrast(a: string, b: string) {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}

// 색각 이상 흉내 — Machado · Oliveira · Fernandes 2009, 정도 1.0. 선형 RGB 에 곱한다
const PROTAN = [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]];
const DEUTAN = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]];
const sim = (lin: Vec, m: number[][]): Vec => m.map((row) => Math.min(1, Math.max(0, row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]))) as Vec;
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;

/** 두 색의 차이 — 정상 시각 · 적색맹 · 녹색맹 흉내 중 정상(n)과 흉내 둘 중 작은 것(cvd). OKLab 거리 ×100 */
export function separation(a: string, b: string) {
	const la = hexRgb(a).map(toLin) as Vec, lb = hexRgb(b).map(toLin) as Vec;
	return {
		n: dist(linToLab(la), linToLab(lb)),
		cvd: Math.min(dist(linToLab(sim(la, PROTAN)), linToLab(sim(lb, PROTAN))), dist(linToLab(sim(la, DEUTAN)), linToLab(sim(lb, DEUTAN)))),
	};
}

// ── 만들기 ──
/** balanced 색상환을 고르게 · complement 강조 색 반대편 · analogous 강조 색 이웃 · mono 강조 색 하나의 밝기 단계 */
export const HARMONIES = ["balanced", "complement", "analogous", "mono"] as const;
export type Harmony = (typeof HARMONIES)[number];

export interface Scheme {
	harmony: Harmony;
	ink: string;
	paper: string;
	accent: string;
	palette: string[];
	/** 이웃한 보조 색 사이(강조 색 → c1 포함)의 가장 작은 차이. 목표 n ≥ 15 · cvd ≥ 8 */
	worst: { n: number; cvd: number };
}

// 보조 색의 밝기 띠 · 채도 바닥 — 이 밖이면 흰 바탕에서 너무 옅거나 회색으로 읽혀 계열을 가르지 못한다 (dataviz 스킬 범주형 검사 기준)
const BAND = { lo: 0.45, hi: 0.77 } as const;
const FLOOR = 0.105;
const wrap = (h: number) => ((h % 360) + 360) % 360;

/** 색조마다 알맞은 밝기 — 같은 L 이면 노랑은 탁한 황토색, 파랑은 너무 밝아 보인다. 노랑 쪽은 올리고 파랑 · 보라 쪽은 내린다 */
function lightFor(h: number, base: number) {
	const yellow = Math.max(0, Math.cos(((h - 100) * Math.PI) / 180)) ** 2;
	const blue = Math.max(0, Math.cos(((h - 275) * Math.PI) / 180)) ** 2;
	return base + 0.14 * yellow - 0.06 * blue;
}

function hues(h: number, harmony: Harmony, n: number): number[] {
	switch (harmony) {
		case "balanced": return Array.from({ length: n }, (_, i) => h + (360 * (i + 1)) / (n + 1));
		case "complement": return [180, 135, 225, 90, 270, 45].slice(0, n).map((d) => h + d);
		// 2026.12.02 : ±45 · ±90 · ±135 에서 ±35 · ±70 · ±105 로 좁혔다(±30 은 청록 · 노랑에서 보조 색끼리 구분 목표 15 에 못 미쳤다) — 「색 제안」이 같은 계열만 보이게 되어, 135° 떨어진 색은 다른 계열로 읽혔다
		case "analogous": return [35, -35, 70, -70, 105, -105].slice(0, n).map((d) => h + d);
		case "mono": return Array.from({ length: n }, () => h);
	}
}

/** 이웃 사이 가장 작은 차이 — 강조 색 다음에 c1 이 오는 것으로 본다 (차트 첫 계열을 강조로 쓰는 일이 많다) */
function worstOf(accent: string, pal: string[]) {
	const seq = [accent, ...pal];
	let n = Infinity, cvd = Infinity;
	for (let i = 1; i < seq.length; i++) { const s = separation(seq[i - 1], seq[i]); n = Math.min(n, s.n); cvd = Math.min(cvd, s.cvd); }
	return { n: n === Infinity ? 100 : n, cvd: cvd === Infinity ? 100 : cvd };
}

/** 순서 고르기 — 여섯 개까지(720 가지)라 모든 순서를 본다. 흉내 차이(cvd)의 최소를 먼저, 같으면 정상 시각 차이를 크게 */
function bestOrder(accent: string, pal: Lch[]) {
	let best = pal, score = -Infinity;
	const perm = (rest: Lch[], acc: Lch[]) => {
		if (!rest.length) {
			const w = worstOf(accent, acc.map(lchHex));
			const s = Math.min(w.cvd, 8) * 1000 + Math.min(w.n, 15) * 10 + w.cvd;
			if (s > score) { score = s; best = acc; }
			return;
		}
		rest.forEach((x, i) => perm([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, x]));
	};
	perm(pal, []);
	return best;
}

/** 기준 색 하나 → 템플릿 색 한 벌. n 은 보조 색 개수 (템플릿은 여섯까지) — 늘 n 개를 돌려준다. 적용하면 템플릿의 보조 색을 통째로 갈아 끼우므로
 *  모자라면 사람이 늘려 둔 차트 계열이 소리 없이 사라진다 (2026.11.30 리뷰에서 6개 → 4개로 줄던 것을 고쳤다).
 *  base 는 지금 템플릿의 바탕. 흰색에 가까우면 그대로 둔다 — 슬라이드는 흰 바탕이 보통이고, 인쇄 · 다른 문서와 섞을 때 옅은 물빛이 드러난다 */
export function schemeFrom(seed: string, harmony: Harmony, n = 4, base?: string): Scheme {
	const s = hexLch(seed);
	// 무채색에 가까운 기준 색(먹색 · 회색)은 색조가 뜻이 없다 — 보조 색은 파랑부터 돌리고 채도를 기본값으로 둔다
	const gray = s.c < 0.04;
	const h = gray ? 255 : s.h;
	const keep = base && /^#[0-9A-F]{6}$/i.test(base) && hexLch(base).l >= 0.95;
	const paper = keep ? base.toUpperCase() : lchHex({ l: 0.99, c: gray ? 0 : 0.004, h });
	const ink = lchHex({ l: 0.23, c: gray ? 0.01 : Math.min(0.03, s.c * 0.15), h });

	// 강조 색은 사람이 고른 색 그대로가 원칙. 바탕 위에서 3:1 이 안 되면 색조 · 채도는 두고 어둡게만 한다
	let accent = seed.toUpperCase(), al = s.l;
	while (contrast(accent, paper) < 3 && al > 0.2) { al -= 0.01; accent = lchHex({ ...s, l: al }); }

	const c = gray ? 0.14 : Math.max(0.12, Math.min(0.16, s.c));
	if (harmony === "mono") {
		// 한 색조의 밝기 단계 — 강조 색과 밝기가 가까운 단계는 뺀다. 같은 색조라 밝기 말고는 강조 색과 가를 길이 없다.
		// 순서를 섞지 않고 어두운 것부터 둔다 — 단계 · 순위를 나타내는 차트는 밝기 순서가 곧 뜻이다
		const al2 = hexLch(accent).l;
		// 0.065 간격 여덟 단계 — 강조 색 곁의 둘을 빼도 여섯이 남는다. 가장 밝은 0.725 도 흰 바탕에서 2:1 을 넘는다.
		// 간격이 0.06 이면 hex 로 반올림하며 0.058 로 줄어 dataviz 검사(이웃 0.06 이상)에 걸렸다
		const steps = [0.27, 0.335, 0.4, 0.465, 0.53, 0.595, 0.66, 0.725].filter((l) => Math.abs(l - al2) >= 0.065);
		const pick = steps.length <= n ? steps : Array.from({ length: n }, (_, i) => steps[Math.round((i * (steps.length - 1)) / Math.max(1, n - 1))]);
		const pal = pick.map((l) => lchHex({ l, c: c * (l > 0.7 ? 0.8 : 1), h }));
		return { harmony, ink, paper, accent, palette: pal, worst: worstOf(accent, pal) };
	}

	// 보조 색 하나 — 정한 채도로 그리되 sRGB 에 맞추다 채도가 바닥 아래로 떨어지면(청록 · 하늘색에서 흔하다) 띠 안에서 가장 가까운 밝기로 옮긴다
	const paint = (x: Lch): Lch => {
		const ok = (l: number) => hexLch(lchHex({ ...x, l })).c >= FLOOR;
		if (ok(x.l)) return x;
		for (let d = 0.01; d <= 0.32; d += 0.01) for (const l of [x.l + d, x.l - d]) if (l >= BAND.lo && l <= BAND.hi && ok(l)) return { ...x, l };
		return x;
	};
	const clamp = (l: number) => Math.min(BAND.hi, Math.max(BAND.lo, l));
	// 이웃 색조끼리 밝기를 번갈아 벌려, 색조가 가까운 배색(유사색)도 구분되게 한다
	const lift = harmony === "balanced" ? [0, 0.06, -0.04, 0.1, 0.02, -0.08] : [0, 0.1, -0.06, 0.14, 0.04, -0.1];
	let lch = hues(h, harmony, n).map((x, i) => paint({ l: clamp(lightFor(wrap(x), 0.58) + lift[i]), c, h: wrap(x) }));
	const hexes = (a: Lch[]) => a.map(lchHex);

	lch = bestOrder(accent, lch);
	// 순서만으로 목표(정상 15 · 색약 흉내 8)에 못 미치면 한 색씩 밝기를 띠 안에서 옮겨 본다. 나아질 때만 받고, 더 나아지지 않으면 멈춘다
	const fit = (a: Lch[]) => { const w = worstOf(accent, hexes(a)); return Math.min(w.n / 15, w.cvd / 8); };
	for (let k = 0, now = fit(lch); k < 10 && now < 1; k++) {
		let best = lch, bv = now;
		lch.forEach((x, j) => {
			for (const d of [0.06, -0.06, 0.12, -0.12]) {
				if (x.l + d < BAND.lo || x.l + d > BAND.hi) continue;
				const y = paint({ ...x, l: x.l + d });
				if (Math.abs(y.l - x.l) < 0.02) continue;
				const cand = lch.map((q, i) => (i === j ? y : q));
				const v = fit(cand);
				if (v > bv + 1e-3) { bv = v; best = cand; }
			}
		});
		if (best === lch) break;
		lch = best; now = bv;
	}
	const pal = [...new Set(hexes(lch))];
	return { harmony, ink, paper, accent, palette: pal, worst: worstOf(accent, pal) };
}

/** 같은 계열 배색 — 「색 제안」 카드는 이것만 보인다 (2026.12.02). 균형 · 보색은 다른 계열 색을 섞어 템플릿 느낌이 바뀌었다 */
export const FAMILY: readonly Harmony[] = ["analogous", "mono"];

/** 기준 색과 같은 계열의 변형 — 색조를 조금 돌리고 밝기 · 채도를 바꾼다. 「색 제안」의 기준 색 점 (2026.12.02, 전에는 남색 · 청록 · 초록 · 주황 · 빨강 · 보라 · 먹색 고정 일곱 색) */
export function familyOf(hex: string): string[] {
	const s = hexLch(hex);
	const l = (v: number) => Math.min(0.85, Math.max(0.25, v));
	const vary: Partial<Lch>[] = [{ h: s.h - 15 }, { h: s.h + 15 }, { l: l(s.l - 0.1) }, { l: l(s.l + 0.08) }, { c: s.c * 0.6 }, { c: Math.min(0.22, s.c * 1.3) }];
	return [...new Set([hex.toUpperCase(), ...vary.map((d) => lchHex({ ...s, ...d, h: wrap(d.h ?? s.h) }))])];
}

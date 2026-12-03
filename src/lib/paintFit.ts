// 쓰인 색을 테마에 맞춰 보기 — 선택 영역 색 판(Paints.tsx)이 「테마 밖 색」을 가리고 바꿀 색을 제안한다 (2026.12.03)
//
// 점검(audit.ts colorCheck)과 같은 기준이다: 테마 색, 그리고 테마 색(글자 · 강조 · 보조)을 바탕 · 흰색 · 검정 · 글자 쪽으로 옅게 · 짙게 한 색은 테마 안이다.
// 기준이 다르면 판은 「모든 색이 테마 색」이라는데 점검은 짚거나, 그 반대가 된다.
// 제안도 그 꼴로 낸다 — 옅은 분홍 칩은 흰색이 아니라 「강조 12%」(color-mix)로. 모양을 지키며 테마에 묶는다.
// 색상이 너무 다르면(파란 아이콘 ↔ 빨간 강조) 제안하지 않는다 — 엉뚱한 제안을 「모두 제안대로」가 한꺼번에 입히지 않게

type RGB = [number, number, number];
const rgb = (hex: string): RGB => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB; };
const far = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** 테마 안으로 볼 거리 (audit.ts 와 같다) · 제안할 가장 먼 거리 */
const FIXED = 10, ALONG = 8, SUGGEST = 56;
/** 옅게 · 짙게 할 바탕이 되는 색 — 글자 · 강조 · 보조 색 */
const BASE = /^--(ink|accent|c\d+)$/;

/** to — 바꿀 CSS 값 · v — 그 테마 변수 · pct — 옅게 · 짙게 했으면 그 변수의 몫(%) · end — 섞은 쪽 */
export interface Fit { themed: boolean; to: string; v: string; pct: number | null; end: "paper" | "white" | "black" | "ink" | null; d: number }

/** 제안한 색이 그려질 모습(hex · # 없음) — 판의 색 칸에 칠한다. 앱 화면에도 --accent 같은 변수가 있어 var() 를 그대로 칠하면 앱 색이 나온다 */
export function fitHex(f: Fit, theme: Record<string, string>) {
	const c = rgb(theme[f.v] ?? "000000");
	if (f.pct == null || !f.end) return theme[f.v] ?? "000000";
	const e: RGB = f.end === "white" ? [255, 255, 255] : f.end === "black" ? [0, 0, 0] : rgb(theme[f.end === "paper" ? "--paper" : "--ink"] ?? "FFFFFF");
	const k = f.pct / 100;
	return c.map((v, i) => Math.round(v * k + e[i] * (1 - k)).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** hex(# 없음 · 대문자) 하나를 테마(변수 → hex)에 맞춰 본다. 제안할 만한 것이 없으면 null */
export function fitTheme(hex: string, theme: Record<string, string>): Fit | null {
	const x = rgb(hex);
	let best: Fit | null = null;
	const take = (f: Fit) => { if (!best || f.d < best.d) best = f; };
	for (const [v, h] of Object.entries(theme)) take({ themed: false, to: `var(${v})`, v, pct: null, end: null, d: far(x, rgb(h)) });
	const ends: [Fit["end"], string, RGB][] = [];
	if (theme["--paper"]) ends.push(["paper", "var(--paper)", rgb(theme["--paper"])]);
	ends.push(["white", "white", [255, 255, 255]], ["black", "black", [0, 0, 0]]);
	if (theme["--ink"]) ends.push(["ink", "var(--ink)", rgb(theme["--ink"])]);
	for (const [v, h] of Object.entries(theme)) {
		if (!BASE.test(v)) continue;
		const c = rgb(h);
		for (const [end, css, e] of ends) {
			const dv = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], len = dv[0] ** 2 + dv[1] ** 2 + dv[2] ** 2;
			if (!len) continue;
			const t = Math.max(0, Math.min(1, ((x[0] - c[0]) * dv[0] + (x[1] - c[1]) * dv[1] + (x[2] - c[2]) * dv[2]) / len));
			// 끝 쪽에 붙은 것(바탕 · 흰색 그 자체)과 바탕색 그 자체는 위의 변수 견주기가 맡는다
			const pct = Math.round((1 - t) * 100);
			if (pct <= 0 || pct >= 100) continue;
			const d = far(x, [c[0] + dv[0] * t, c[1] + dv[1] * t, c[2] + dv[2] * t]);
			take({ themed: false, to: `color-mix(in srgb, var(${v}) ${pct}%, ${css})`, v, pct, end, d: d + 0.5 });
		}
	}
	const b = best as Fit | null;
	if (!b) return null;
	b.themed = b.pct == null ? b.d <= FIXED : b.d <= ALONG + 0.5;
	return b.themed || b.d <= SUGGEST ? b : null;
}

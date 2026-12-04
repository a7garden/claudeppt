// 디자인 탭의 「슬라이드 크기」 · 「변형」 — theme.css 와 쪽 HTML 을 고치는 순수 함수 (2026.12.01).
//
// 목차
//   SIZES           슬라이드 크기 고르기 (formats.ts): 가로 넷 · 세로 · 카드뉴스 · A4 세로
//   fitPlan         옛 크기 → 새 크기에서 내용의 배율 · 옮김. 맞춤(작은 쪽에 맞춰 줄이고 가운데) · 최대화(큰 쪽에 맞춰 키우고 가운데 — 넘친 곳은 잘린다)
//   scaleStyle      style 속성 하나의 길이(px)를 배율대로, 맨 위 절대 위치 상자는 옮김만큼
//   fitSlideHtml    쪽 HTML 전체에 scaleStyle — 개체 틀(%)은 쪽을 따라 저절로 맞는다
//   resizeThemeCss  theme.css 의 .slide 너비 · 높이, 배율이 있으면 글자 크기(--fs-*) · 여백(--margin*) · .slide 기본 글자 크기도
//   variantPart     theme.css 의 「변형」 구획(색 · 글꼴 · 배경)을 갈아 끼운다 — 템플릿 구획 뒤에 와서 그 값을 덮는다. null 이면 걷는다
//   colorVariants   지금 템플릿 색에서 만든 변형 넷 (원래 · 강조색 바꾸기 · 어두운 바탕 · 부드러운 바탕)
//   FONT_PAIRS · BG_STYLES   글꼴 짝 · 배경 스타일 열둘
//
// 변형을 따로 두는 까닭: 템플릿 구획은 「설정 › 템플릿」이 통째로 갈아 끼운다. 변형을 거기 섞으면 템플릿을 다시 적용할 때 사라지고,
// 변형을 거둘 때 템플릿 값으로 돌아갈 길이 없다

// 크기 목록은 formats.ts 하나에 둔다: 새 덱 만들기와 함께 쓴다 (2026.12.04)
export { SIZES, type SlideSize } from "./formats";

/** 맞춤 · 최대화의 배율 k 와 가운데로 옮길 dx · dy (px) */
export function fitPlan(from: { w: number; h: number }, to: { w: number; h: number }, mode: "fit" | "max") {
	const kx = to.w / from.w, ky = to.h / from.h;
	const k = mode === "fit" ? Math.min(kx, ky) : Math.max(kx, ky);
	return { k, dx: (to.w - from.w * k) / 2, dy: (to.h - from.h * k) / 2 };
}

/** 길이를 배율대로 바꿀 속성 */
const LEN = /^(left|top|right|bottom|inset|width|height|min-width|min-height|max-width|max-height|font-size|line-height|letter-spacing|word-spacing|text-indent|padding(-\w+)?|margin(-\w+)?|gap|row-gap|column-gap|border(-\w+)*|outline(-\w+)?|box-shadow|text-shadow|translate|font)$/i;
const round = (v: number) => Math.round(v * 100) / 100;

/** style 글을 선언으로 — 괄호 안(url(data:…;base64) · rgba(…))의 ; 는 나누지 않는다 */
function decls(style: string): string[] {
	const out: string[] = [];
	let depth = 0, q = "", cur = "";
	for (const c of style) {
		if (q) { if (c === q) q = ""; cur += c; continue; }
		if (c === '"' || c === "'") q = c;
		else if (c === "(") depth++;
		else if (c === ")") depth = Math.max(0, depth - 1);
		else if (c === ";" && !depth) { out.push(cur); cur = ""; continue; }
		cur += c;
	}
	if (cur.trim()) out.push(cur);
	return out;
}

/** style 속성 하나 — 길이 px 는 k 배, at 이 있으면(맨 위 절대 위치 상자) left · right 에 dx, top · bottom 에 dy 를 더한다 */
export function scaleStyle(style: string, k: number, at?: { dx: number; dy: number }): string {
	return decls(style).map((d) => {
		const i = d.indexOf(":");
		if (i < 0) return d;
		const prop = d.slice(0, i).trim(), val = d.slice(i + 1);
		if (!LEN.test(prop) || /url\(/i.test(val)) return d;
		let v = k === 1 ? val : val.replace(/(-?\d*\.?\d+)px/g, (_, n) => `${round(parseFloat(n) * k)}px`);
		const add = at && (/^(left|right)$/i.test(prop) ? at.dx : /^(top|bottom)$/i.test(prop) ? at.dy : 0);
		if (add) v = v.replace(/^(\s*)(-?\d*\.?\d+)px(\s*)$/, (_, l, n, r) => `${l}${round(parseFloat(n) + add)}px${r}`);
		return d.slice(0, i + 1) + v;
	}).join(";");
}

/** 쪽 HTML 전체 — 모든 요소의 style 길이를 k 배, .slide 바로 밑의 절대 위치 상자는 가운데로 옮긴다. 바뀐 것이 없으면 같은 글 */
export function fitSlideHtml(src: string, k: number, dx: number, dy: number): string {
	if (k === 1 && !dx && !dy) return src;
	const doc = new DOMParser().parseFromString(src, "text/html");
	const root = doc.querySelector(".slide");
	if (!root) return src;
	let changed = false;
	// 쪽 안 <style> 의 규칙도 — Claude 는 자리 · 크기를 클래스로 주기도 한다. 인라인만 바꾸면 클래스로 놓인 요소와 어긋난다.
	// 가운데 옮김은 그 규칙이 가리키는 요소가 모두 .slide 바로 밑일 때만 (안쪽 요소의 left · top 은 부모 기준이라 옮기면 틀어진다)
	const hits = (sel: string) => { try { return [...doc.querySelectorAll(sel)]; } catch { return null; } };
	for (const st of doc.querySelectorAll("style")) {
		const css = st.textContent ?? "";
		const next = css.replace(/([^{}]+)\{([^{}]*)\}/g, (all, sel: string, body: string) => {
			if (/^\s*@|:root|^\s*(html|body)\b/i.test(sel)) return all;
			// .slide 자체의 규칙(쪽 크기 · 바탕)은 그대로 — 쪽 크기는 theme.css 가 정한다
			const m = hits(sel.trim());
			if (m?.some((e) => e === root || e.contains(root))) return all;
			const moved = /position\s*:\s*absolute/i.test(body) && !!m?.length && m.every((e) => e.parentElement === root);
			const nb = scaleStyle(body, k, moved ? { dx, dy } : undefined);
			return nb === body ? all : `${sel}{${nb}}`;
		});
		if (next !== css) { st.textContent = next; changed = true; }
	}
	for (const el of root.querySelectorAll("[style]")) {
		const st = el.getAttribute("style")!;
		const top = el.parentElement === root && /(^|;)\s*position\s*:\s*absolute/i.test(st);
		const next = scaleStyle(st, k, top ? { dx, dy } : undefined);
		if (next !== st) { el.setAttribute("style", next); changed = true; }
	}
	if (!changed) return src;
	return (/^\s*<!doctype[^>]*>/i.exec(src)?.[0] ?? "<!doctype html>") + "\n" + doc.documentElement.outerHTML + "\n";
}

/** 쪽 하나만 다른 크기 (2026.12.04): <section class="slide"> 의 인라인 width · height 를 적는다. null 이면 걷어 덱 크기(theme.css)를 따르게 한다.
 *  여는 태그만 고친다: 쪽 HTML 을 다시 쓰면 Claude 가 쓴 줄 모양 · 주석이 흐트러진다 */
export function sectionSizeHtml(src: string, size: { w: number; h: number } | null): string {
	return src.replace(/<section\b[^>]*\bclass="[^"]*\bslide\b[^"]*"[^>]*>/i, (tag) => {
		const m = /\sstyle="([^"]*)"/i.exec(tag);
		const rest = (m ? m[1] : "").split(";").map((x) => x.trim()).filter((x) => x && !/^(width|height)\s*:/i.test(x));
		if (size) rest.unshift(`width:${size.w}px`, `height:${size.h}px`);
		const style = rest.length ? ` style="${rest.join(";")}"` : "";
		return m ? tag.replace(m[0], style) : tag.replace(/\s*>$/, `${style}>`);
	});
}

/** theme.css — .slide 의 너비 · 높이를 새 크기로. k 를 주면 글자 크기 · 여백 변수와 .slide 기본 글자 크기도 k 배 */
export function resizeThemeCss(css: string, size: { w: number; h: number }, k = 1): string {
	let out = css.replace(/(\.slide\s*\{[^}]*?\bwidth\s*:\s*)\d*\.?\d+px/, `$1${size.w}px`).replace(/(\.slide\s*\{[^}]*?\bheight\s*:\s*)\d*\.?\d+px/, `$1${size.h}px`);
	if (k !== 1) {
		const mul = (_: string, a: string, n: string) => `${a}${round(parseFloat(n) * k)}px`;
		out = out.replace(/(--fs-[\w-]+\s*:\s*)(\d*\.?\d+)px/g, mul).replace(/(--margin(?:-[trbl])?\s*:\s*)(\d*\.?\d+)px/g, mul)
			.replace(/(\.slide\s*\{[^}]*?\bfont-size\s*:\s*)(\d*\.?\d+)px/, mul)
			// 모서리도 템플릿 배율(scaleTemplate)과 같이 (2026.12.04)
			.replace(/(--radius\s*:\s*)(\d*\.?\d+)px/g, mul);
	}
	return out;
}

// ── 변형 ──
export type VariantPart = "color" | "font" | "bg";
const mark = (p: VariantPart) => [`/* @variant-${p} start`, `/* @variant-${p} end */`] as const;

/** 변형 구획 하나를 갈아 끼운다 (body 는 CSS 규칙들). null 이면 걷는다. 구획은 파일 끝 — 앞의 템플릿 · 마스터 값을 덮는다 */
export function variantPart(css: string, part: VariantPart, body: string | null): string {
	const [s, e] = mark(part);
	const a = css.indexOf(s), b = css.indexOf(e);
	const rest = a >= 0 && b > a ? (css.slice(0, a).replace(/\s+$/, "") + "\n" + css.slice(b + e.length).replace(/^\s+/, "")).replace(/\n+$/, "\n") : css;
	if (body == null) return rest;
	return rest.replace(/\s*$/, "\n\n") + `${s} · 디자인 › 변형이 쓰는 구획. 거두려면 변형에서 「원래대로」 */\n${body.trim()}\n${e}\n`;
}
/** 지금 걸린 변형 구획의 몸 (없으면 null) */
export function variantOf(css: string, part: VariantPart): string | null {
	const [s, e] = mark(part);
	const a = css.indexOf(s), b = css.indexOf(e);
	if (a < 0 || b < a) return null;
	return css.slice(css.indexOf("*/", a) + 2, b).trim();
}
/** 변형 구획을 모두 뺀 CSS — 템플릿 본래 값을 읽을 때 */
export const withoutVariants = (css: string) => (["color", "font", "bg"] as VariantPart[]).reduce((c, p) => variantPart(c, p, null), css);

/** 색 변형 넷 — 원래(구획 없음) · 강조색 바꾸기 · 어두운 바탕 · 부드러운 바탕. 값은 템플릿 색(#RRGGBB)에서 만든다 */
export function colorVariants(v: { ink?: string; paper?: string; accent?: string; palette?: string[] }) {
	const ink = v.ink || "#1B1F24", paper = v.paper || "#FFFFFF", accent = v.accent || "#E5482D", pal = v.palette?.length ? v.palette : [accent];
	const root = (o: Record<string, string>) => `:root {\n${Object.entries(o).map(([k, x]) => `\t${k}: ${x};`).join("\n")}\n}`;
	// 강조색 바꾸기 — 보조 색 첫째를 강조색으로, 보조 색은 한 칸씩 돈다
	const rot = [...pal.slice(1), accent];
	return [
		{ id: "orig", paper, ink, accent, body: null as string | null },
		{ id: "accent", paper, ink, accent: pal[0], body: root({ "--accent": pal[0], ...Object.fromEntries(rot.map((c, i) => [`--c${i + 1}`, c])) }) },
		// 어두운 바탕 — 바탕 · 글 색을 맞바꾸고, 바탕에서 나온 섞은 색(--muted · --line · --soft)도 다시 만든다
		{ id: "dark", paper: ink, ink: paper, accent, body: root({ "--paper": ink, "--ink": paper, "--muted": `color-mix(in srgb, ${paper} 60%, ${ink})`, "--line": `color-mix(in srgb, ${paper} 18%, ${ink})`, "--soft": `color-mix(in srgb, ${paper} 8%, ${ink})` }) },
		{ id: "soft", paper: `color-mix(in srgb, ${accent} 7%, ${paper})`, ink, accent, body: root({ "--paper": `color-mix(in srgb, ${accent} 7%, ${paper})`, "--soft": `color-mix(in srgb, ${accent} 12%, ${paper})` }) },
	];
}

/** 글꼴 짝 — 제목 · 본문. Pretendard 는 덱에 들어 있다(assets/fonts). 다른 글꼴은 이 PC 에 깔려 있을 때만 보인다 */
export const FONT_PAIRS: { id: string; head: string; body: string }[] = [
	{ id: "pretendard", head: "Pretendard", body: "Pretendard" },
	{ id: "serifHead", head: "Noto Serif KR", body: "Pretendard" },
	{ id: "malgun", head: "Malgun Gothic", body: "Malgun Gothic" },
	{ id: "nanum", head: "NanumMyeongjo", body: "NanumGothic" },
	{ id: "nanumSquare", head: "NanumSquare", body: "NanumGothic" },
	{ id: "batang", head: "Batang", body: "Malgun Gothic" },
	{ id: "gowun", head: "Gowun Batang", body: "Gowun Dodum" },
	{ id: "noto", head: "Noto Sans KR", body: "Noto Sans KR" },
];
const fam = (n: string) => (/[^\w-]/.test(n) ? `"${n}"` : n);
export const fontPairCss = (p: { head: string; body: string }) => `:root {\n\t--font: ${fam(p.body)}, "Pretendard", sans-serif;\n\t--font-head: ${fam(p.head)}, "Pretendard", sans-serif;\n}`;

/** 배경 스타일 열둘 — 밝은 넷 · 그라데이션 넷 · 띠 · 어두운 것. 어두운 바탕(dark)은 그 바탕 위 글 색도 바꾼다 */
export const BG_STYLES: { id: string; bg: string; dark?: boolean }[] = [
	{ id: "1", bg: "var(--paper)" },
	{ id: "2", bg: "var(--soft)" },
	{ id: "3", bg: "color-mix(in srgb, var(--accent) 8%, var(--paper))" },
	{ id: "4", bg: "color-mix(in srgb, var(--ink) 90%, #000)", dark: true },
	{ id: "5", bg: "linear-gradient(180deg, var(--paper), var(--soft))" },
	{ id: "6", bg: "linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, var(--paper)), var(--paper) 70%)" },
	{ id: "7", bg: "radial-gradient(circle at 50% 35%, var(--paper), var(--soft))" },
	{ id: "8", bg: "linear-gradient(180deg, color-mix(in srgb, var(--ink) 80%, #000), color-mix(in srgb, var(--ink) 95%, #000))", dark: true },
	{ id: "9", bg: "linear-gradient(90deg, var(--accent) 0 1.6%, var(--paper) 1.6%)" },
	{ id: "10", bg: "linear-gradient(0deg, var(--accent) 0 2.4%, var(--paper) 2.4%)" },
	{ id: "11", bg: "linear-gradient(160deg, var(--paper) 55%, color-mix(in srgb, var(--accent) 16%, var(--paper)))" },
	{ id: "12", bg: "var(--accent)", dark: true },
];
/** 배경 스타일 → 변형 구획 몸. 어두운 바탕이면 쪽 안의 글 · 섞은 색을 밝게 (쪽 밖 :root 는 그대로 — 앱 화면 · 표지 그림은 템플릿 색) */
export function bgCss(b: { bg: string; dark?: boolean }) {
	const dark = b.dark ? ` --ink: #FFFFFF; --muted: color-mix(in srgb, #FFFFFF 70%, transparent); --line: color-mix(in srgb, #FFFFFF 22%, transparent); --soft: color-mix(in srgb, #FFFFFF 8%, transparent);` : "";
	return `.slide {${dark} background: ${b.bg}; color: var(--ink); }`;
}

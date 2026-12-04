// 글자를 고른 채 우클릭 — PowerPoint 글자 메뉴에 있는 서식.
// 크기 · 문자 간격 · 글꼴 · 굵게 · 색 · 단락은 리본과 같은 명령(rt.js cmd)이라 고른 글자에만 들어간다.
import { api } from "./api";
import type { Key } from "./i18n";
import { useDeck } from "./store";
import type { MenuItem } from "../components/ContextMenu";

export const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96];
const SIZES_DN = [...SIZES].reverse();
/** 글자 크기 한 칸 위 · 아래 — 크기 목록의 다음 크기 (PowerPoint 「글꼴 크기 크게 · 작게」와 같다). 목록 밖이면 8pt · 1pt 씩. 매번 목록을 뒤집지 않는다 */
export const nextSize = (pt: number, d: 1 | -1) =>
	d > 0 ? SIZES.find((s) => s > pt + 0.05) ?? pt + 8 : SIZES_DN.find((s) => s < pt - 0.05) ?? Math.max(1, pt - 1);

/** 글자 크기 · 자간 단축키. Ctrl+] · Ctrl+Shift+. 는 크게, Ctrl+[ · Ctrl+Shift+, 는 작게, Ctrl+Shift+[ 는 자간을 줄이고 Ctrl+Shift+] 는 늘린다.
 *  code 를 본다 — 한글 입력 중에는 key 가 ㅐ · ㅔ 라 글자만 보면 단축키가 안 먹는다. rt.js hotkey 와 같은 판정이다 */
export function fmtHotkey(e: { key: string; code: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean }): { cmd: "sizeStep" | "spaceStep"; dir: 1 | -1 } | null {
	if (!e.ctrlKey || e.altKey) return null;
	const code = e.code;
	if ((!e.shiftKey && (code === "BracketRight" || e.key === "]")) || (e.shiftKey && (code === "Period" || e.key === ">" || e.key === "."))) return { cmd: "sizeStep", dir: 1 };
	if ((!e.shiftKey && (code === "BracketLeft" || e.key === "[")) || (e.shiftKey && (code === "Comma" || e.key === "<" || e.key === ","))) return { cmd: "sizeStep", dir: -1 };
	if (e.shiftKey && code === "BracketRight") return { cmd: "spaceStep", dir: 1 };
	if (e.shiftKey && code === "BracketLeft") return { cmd: "spaceStep", dir: -1 };
	return null;
}
export const STD = ["#000000", "#FFFFFF", "#C00000", "#FF0000", "#FFC000", "#FFFF00", "#92D050", "#00B050", "#00B0F0", "#0070C0", "#002060", "#7030A0"];
export const MARKS = ["#FFFF00", "#00FF00", "#00FFFF", "#FF00FF", "#FFC000", "#FF8080", "#C0C0C0", "#B4C7E7", "#C5E0B4", "#F8CBAD", "#FFE699", "#D9D9D9"];
export const THEME: [string, Key][] = [["--ink", "rbInk"], ["--accent", "rbAccent"], ["--muted", "rbMuted"], ["--line", "rbLineC"], ["--soft", "rbSoft"], ["--paper", "rbPaper"]];
export const ALIGNS = [["left", "rbLeft"], ["center", "rbCenter"], ["right", "rbRight"], ["justify", "rbJustify"]] as const;
export const LINE_HEIGHTS = [1, 1.15, 1.5, 2, 2.5, 3];
export const SPACINGS: [number, Key][] = [[-3, "rbSpVTight"], [-1.5, "rbSpTight"], [0, "rbSpNormal"], [3, "rbSpLoose"], [6, "rbSpVLoose"]];

type T = (k: Key) => string;
type Send = (cmd: string, v?: unknown) => void;

/** 우클릭 메뉴가 읽는 글자 서식. 리본의 SelInfo 와 같은 칸이다 */
export interface TextMenuInfo {
	size: number;
	ls: number;
	bold: boolean;
	italic: boolean;
	underline: boolean;
	strike: boolean;
	font: string;
	tt: string;
	script: "sup" | "sub" | null;
	tshadow: boolean;
	color: string | null;
	align: string;
	lh: number | null;
	valign: string;
	list: "bu" | "num" | null;
	flex: boolean;
	ranged: boolean;
}

const ptOf = (info: TextMenuInfo | null) => (info ? Math.round(info.size * 0.75 * 10) / 10 : null);

function stepSize(info: TextMenuInfo | null, d: 1 | -1, send: Send) {
	const pt = ptOf(info);
	if (pt == null) return;
	send("size", nextSize(pt, d));
}

/** 색 고르기 창. 고른 뒤 한 번만 입힌다 */
function pickColor(current: string | null, onPick: (c: string) => void) {
	const input = document.createElement("input");
	input.type = "color";
	input.value = current && /^[0-9a-fA-F]{6}$/.test(current) ? `#${current}` : "#000000";
	input.style.cssText = "position:fixed;left:-100px;top:0;opacity:0";
	const done = () => input.remove();
	input.addEventListener("change", () => { onPick(input.value); done(); }, { once: true });
	input.addEventListener("cancel", done, { once: true });
	document.body.appendChild(input);
	input.click();
}

/** 테마 변수의 실제 색 — 앱 화면에는 덱 변수가 없어 var(--accent) 로는 칸을 칠할 수 없다.
 *  값 안의 var(--x) 를 모두 풀어 넣는다 — 「흐린 색」은 color-mix(in srgb, var(--ink) 60%, var(--paper)) 꼴이고,
 *  그대로 두면 앱 화면의 같은 이름 변수(--accent 등)로 칠해진다 */
export function varColor(vars: Record<string, string>, v: string) {
	let x = vars[v] ?? "";
	for (let n = 0; n < 4 && x.includes("var("); n++) x = x.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (_, k: string, fb?: string) => vars[k] ?? fb?.trim() ?? "transparent");
	return x.includes("var(") || !x ? "transparent" : x;
}

/** Ribbon.tsx WEIGHTS 와 같다. 미니 도구 모음 · 우클릭이 같은 굵기를 쓴다 */
const LINE_W = [1, 2, 3, 4, 6, 8];

type ShapeBits = {
	fill: string | null;
	line: { hex: string | null; w: number } | null;
	dash: string | null;
	arrow: boolean;
	box: boolean;
	image: boolean;
	cell: boolean;
	tbl: unknown;
	chart: unknown;
	media: unknown;
};

/** 도형으로 칠할 수 있는 고른 것. 그림 · 표 · 차트 · 영상은 제 서식 탭이 맡는다 */
export function shapePaintable(info: ShapeBits | null): info is ShapeBits {
	return !!info && !info.image && !info.tbl && !info.chart && !info.media && (info.box || info.arrow || info.cell);
}

/** 색 칸 하위 메뉴. pick 이 채우기면 fill, 윤곽선이면 line 색 */
function swatches(t: T, vars: Record<string, string>, current: string | null, pick: (c: string) => void): MenuItem[] {
	const cur = (current || "").replace("#", "").toUpperCase();
	const theme = THEME.filter(([v]) => vars[v]).map(([v, k]): MenuItem => ({ label: t(k), swatch: varColor(vars, v), run: () => pick(`var(${v})`) }));
	return [
		...(theme.length ? [{ label: t("rbTheme"), head: true } as MenuItem, ...theme] : []),
		{ label: t("rbStd"), head: true },
		...STD.map((c): MenuItem => ({ label: c, swatch: c, checked: c.slice(1).toUpperCase() === cur, run: () => pick(c) })),
		"-",
		{ label: t("rbMore"), run: () => pickColor(current, pick) },
	];
}

/** 우클릭 「도형 채우기 · 윤곽선 · 두께 · 대시」. 빈 배열이면 그림 · 표라 메뉴에 넣지 않는다 (2026.12.04).
 *  화살표의 「없음」은 런타임이 받지 않는다. 선은 지우기로 없앤다 */
export function shapeMenuItems(t: T, info: ShapeBits | null, send: Send, vars: Record<string, string>): MenuItem[] {
	if (!shapePaintable(info)) return [];
	// 화살표 · 선은 테두리로 그린 높이 0 상자라 채우기가 보이지 않는다
	const fillOn = info.cell || (info.box && !info.image && !info.arrow);
	const outline: MenuItem[] = [];
	if (!info.arrow) outline.push({ label: t("rbNone"), checked: !info.line, run: () => send("line", { none: true }) }, "-");
	outline.push(...swatches(t, vars, info.line?.hex ?? null, (c) => send("line", { color: c })));
	const out: MenuItem[] = [];
	if (fillOn) out.push({ label: t("rbFill"), sub: [{ label: t("rbNone"), run: () => send("fill", "transparent") }, "-", ...swatches(t, vars, info.fill, (c) => send("fill", c))] });
	out.push(
		{ label: t("rbOutline"), sub: outline },
		{ label: t("rbWeight"), sub: LINE_W.map((w): MenuItem => ({ label: `${w}px`, checked: info.line != null && Math.abs(info.line.w - w) < 0.51, run: () => send("line", { width: w }) })) },
		{
			label: t("rbDash"),
			sub: ([["solid", "rbSolid"], ["dashed", "rbDashed"], ["dotted", "rbDotted"]] as const).map(([v, k]): MenuItem => ({
				label: t(k), checked: !!info.line && (info.dash || "solid") === v, run: () => send("line", { dash: v }),
			})),
		},
	);
	return out;
}

/** 색 하위 메뉴 — 리본 색 판과 같은 묶음(테마 색 · 표준 색)을 색 칸 격자로. 2026.12.03 : 전에는 「#C00000」 같은 색 코드 글자 줄이었다 */
function colors(t: T, send: Send, vars: Record<string, string>, current: string | null, cmd: "color" | "highlight"): MenuItem[] {
	const cur = (current || "").replace("#", "").toUpperCase();
	const theme = cmd === "highlight" ? [] : THEME.filter(([v]) => vars[v]).map(([v, k]): MenuItem => ({ label: t(k), swatch: varColor(vars, v), run: () => send(cmd, `var(${v})`) }));
	const std = (cmd === "highlight" ? MARKS : STD).map((c): MenuItem => ({
		label: c, swatch: c, checked: c.slice(1).toUpperCase() === cur, run: () => send(cmd, c),
	}));
	return [
		...(cmd === "highlight" ? [{ label: t("rbNone"), run: () => send(cmd, "transparent") } as MenuItem, "-" as const] : []),
		...(theme.length ? [{ label: t("rbTheme"), head: true } as MenuItem, ...theme] : []),
		{ label: t("rbStd"), head: true },
		...std,
		"-",
		{ label: t("rbMore"), run: () => pickColor(current, (c) => send(cmd, c)) },
	];
}

/** 고른 글자의 우클릭 항목. onLink 는 앱의 링크 창을 연다.
 *  2026.12.03 : 21줄 → 12줄. 굵게 · 기울임 · 밑줄 · 취소선 · 첨자 · 그림자 · 대/소문자를 「글자 효과」 하나로 모으고 「모두 선택」을 뺐다 —
 *  메뉴가 화면 높이를 거의 채워 어지러웠다. 굵게 같은 것은 리본 · 단축키가 더 빠르다 (PowerPoint 도 메뉴가 아니라 작은 도구 막대에 둔다) */
export function textMenuItems(t: T, info: TextMenuInfo | null, send: Send, vars: Record<string, string>, fonts: string[], onLink: () => void): MenuItem[] {
	const pt = ptOf(info);
	const sp = info?.ls ?? 0;
	const align = info?.align === "start" ? "left" : info?.align === "end" ? "right" : info?.align;
	const lhLabel = (v: number) => `${t("rbLineHeight")} ${Number.isInteger(v) ? v.toFixed(1) : v}`;
	return [
		{ label: t("rbCut"), kbd: "Ctrl+X", disabled: !info?.ranged, run: () => send("cutText") },
		{ label: t("rbCopy"), kbd: "Ctrl+C", disabled: !info?.ranged, run: () => send("copyText") },
		{
			label: t("rbPaste"), kbd: "Ctrl+V",
			run: () => api.clipText().then((s) => send("pasteText", s), () => useDeck.getState().notify(t("clipFail"), "err")),
		},
		"-",
		// 글꼴 → 크기 차례 (PowerPoint 글꼴 칸 · 리본과 같다)
		{
			label: t("rbFont"),
			sub: [
				{ label: t("rbFontTheme"), checked: !info?.font, run: () => send("font", "") },
				"-",
				...fonts.map((f): MenuItem => ({ label: f, checked: f === info?.font, run: () => send("font", `'${f.replace(/'/g, "")}', sans-serif`) })),
			],
		},
		{
			label: t("rbFontSize"),
			sub: [
				{ label: t("rbGrow"), kbd: "Ctrl+]", run: () => stepSize(info, 1, send) },
				{ label: t("rbShrink"), kbd: "Ctrl+[", run: () => stepSize(info, -1, send) },
				"-",
				...SIZES.map((s): MenuItem => ({ label: String(s), checked: pt != null && Math.abs(s - pt) < 0.05, run: () => send("size", s) })),
			],
		},
		{
			label: t("rbSpacing"),
			sub: [
				{ label: t("rbSpTighter"), kbd: "Ctrl+Shift+[", run: () => send("spacing", Math.round((sp - 0.5) * 10) / 10) },
				{ label: t("rbSpLooser"), kbd: "Ctrl+Shift+]", run: () => send("spacing", Math.round((sp + 0.5) * 10) / 10) },
				"-",
				...SPACINGS.map(([v, k]): MenuItem => ({
					label: `${t(k)}${v ? ` (${v > 0 ? "+" : ""}${v}pt)` : ""}`,
					checked: Math.abs(sp - v) < 0.2,
					run: () => send("spacing", v),
				})),
			],
		},
		{
			label: t("rbTextFx"),
			sub: [
				{ label: t("rbBold"), kbd: "Ctrl+B", checked: !!info?.bold, run: () => send("toggle", "bold") },
				{ label: t("rbItalic"), kbd: "Ctrl+I", checked: !!info?.italic, run: () => send("toggle", "italic") },
				{ label: t("rbUnderline"), kbd: "Ctrl+U", checked: !!info?.underline, run: () => send("toggle", "underline") },
				{ label: t("rbStrike"), checked: !!info?.strike, run: () => send("toggle", "strike") },
				"-",
				{ label: t("rbSuper"), checked: info?.script === "sup", run: () => send("script", "sup") },
				{ label: t("rbSub"), checked: info?.script === "sub", run: () => send("script", "sub") },
				{ label: t("rbTextShadow"), checked: !!info?.tshadow, run: () => send("tshadow", !info?.tshadow) },
				// 대/소문자 바꾸기는 우클릭에 두지 않는다 — 하위 메뉴 안에 제목 없이 펼치면 「입력한 그대로」가 무슨 뜻인지 모르고,
				// 한국어 문서에서는 드물다. 리본 홈 › 글꼴에 있다 (2026.12.03)
			],
		},
		"-",
		{ label: t("rbFontColor"), sub: colors(t, send, vars, info?.color ?? null, "color") },
		{ label: t("rbHighlight"), sub: colors(t, send, vars, null, "highlight") },
		"-",
		{
			label: t("rbParagraph"),
			sub: [
				...ALIGNS.map(([v, k]): MenuItem => ({ label: t(k), checked: align === v, run: () => send("align", v) })),
				"-",
				...LINE_HEIGHTS.map((v): MenuItem => ({
					label: lhLabel(v), checked: info?.lh != null && Math.abs(info.lh - v) < 0.03, run: () => send("lineHeight", v),
				})),
				"-",
				...([["flex-start", "rbTop"], ["center", "rbMiddle"], ["flex-end", "rbBottom"]] as const).map(([v, k]): MenuItem => ({
					label: t(k), checked: info?.valign === v, disabled: !info?.flex, run: () => send("valign", v),
				})),
				"-",
				{ label: t("rbBullets"), checked: info?.list === "bu", run: () => send("list", "bu") },
				{ label: t("rbNumbers"), checked: info?.list === "num", run: () => send("list", "num") },
				{ label: t("rbOutdent"), run: () => send("indent", -1) },
				{ label: t("rbIndent"), run: () => send("indent", 1) },
			],
		},
		{ label: t("linkInsert"), kbd: "Ctrl+K", run: onLink },
		{ label: t("rbClear"), run: () => send("clear") },
	];
}

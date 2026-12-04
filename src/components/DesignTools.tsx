// 디자인 탭의 「변형」 · 「슬라이드 크기」 (PowerPoint 「디자인 › 변형 · 사용자 지정」 · 2026.12.01).
//
// 목차
//   VariantsGrp      색 변형 넷(원래 · 강조색 바꾸기 · 어두운 바탕 · 부드러운 바탕) · ▾ 글꼴 짝 · 배경 스타일 열둘 · 원래대로
//                    theme.css 의 변형 구획에 쓴다 (design.ts variantPart) — 템플릿을 다시 적용해도 남고, 「원래대로」로 걷는다
//   SlideSizeBtn     「슬라이드 크기」 ▾ — 표준(4:3) · 와이드스크린(16:9) · 16:10 · A4 · 사용자 지정
//   SlideSizeDialog  고른 뒤 묻는 창 — 최대화 · 맞춤 (PowerPoint 와 같은 두 길) · 사용자 지정이면 너비 · 높이(cm) · 「Claude 에게 배치 다듬기 부탁」
//                    · 슬라이드 시작 번호 (deck.json firstNum · 2026.12.02). 크기가 그대로면 「확인」 하나
//                    Workspace 에 붙어 있다 — 리본이 접혀 잠깐 열린 탭이 닫혀도 창은 남는다
import { useEffect, useState } from "react";
import { create } from "zustand";
import { api } from "../lib/api";
import { slideSize, themeVars } from "../lib/deck";
import { NEW_SIZES, sizeOf } from "../lib/formats";
import { BG_STYLES, bgCss, colorVariants, FONT_PAIRS, fontPairCss, SIZES, type SlideSize, variantOf, variantPart, withoutVariants } from "../lib/design";
import { fontIndex } from "../lib/fonts";
import { firstNumOf } from "../lib/headerFooter";
import { type Key, tNow, useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { remote } from "../lib/transport";
import { type MenuItem, openMenu } from "./ContextMenu";
import { Big, Caret, Col, type Ctx, Grp, Icon } from "./Ribbon";

const st = () => useDeck.getState();
const themeFile = () => st().deck?.theme || "theme.css";
/** 지금 theme.css — 덱 · CSS 가 바뀔 때만 다시 읽는다 */
function useThemeText() {
	const id = useDeck((s) => s.id);
	const rev = useDeck((s) => s.cssRev);
	const [css, setCss] = useState<string | null>(null);
	useEffect(() => { let on = true; void api.readText(st().dir, themeFile()).then((c) => on && setCss(c), () => on && setCss(null)); return () => { on = false; }; }, [id, rev]);
	return css;
}
/** 변형 구획 하나를 바꿔 쓴다 — 되돌리기 한 걸음 (setThemeCss) · 쪽들이 CSS 를 다시 읽는다 */
async function putVariant(part: "color" | "font" | "bg", body: string | null) {
	const s = st();
	const css = await api.readText(s.dir, themeFile()).catch(() => null);
	if (css == null) return;
	await s.setThemeCss(variantPart(css, part, body));
	useDeck.setState({ cssRev: s.cssRev + 1 });
	for (const w of s.frames) w.postMessage({ __deck: 1, t: "css" }, "*");
}

export function VariantsGrp({ t }: Pick<Ctx, "t">) {
	const css = useThemeText();
	const [installed, setInstalled] = useState<Set<string>>(new Set(["pretendard"]));
	useEffect(() => { void fontIndex().then((f) => setInstalled(new Set(["pretendard", ...f.flatMap((x) => [...x.family, ...x.full]).map((n) => n.toLowerCase())]))); }, []);
	if (css == null || remote) return null;
	const base = themeVars(withoutVariants(css));
	const vs = colorVariants(base);
	const cur = variantOf(css, "color");
	const curFont = variantOf(css, "font"), curBg = variantOf(css, "bg");
	const fonts = FONT_PAIRS.filter((p) => installed.has(p.head.toLowerCase()) && installed.has(p.body.toLowerCase()));
	return (
		<Grp label={t("vaTitle")}>
			<span className="rb-tiles va-tiles" role="listbox" aria-label={t("vaTitle")}>
				{vs.map((v) => (
					<button key={v.id} role="option" aria-selected={(cur ?? null) === (v.body?.trim() ?? null)} className="va-tile" title={t(`va_${v.id}` as Key)}
						onClick={() => void putVariant("color", v.body)} style={{ background: v.paper, color: v.ink }}>
						<b>가Aa</b>
						<span className="bar"><i style={{ background: v.accent }} />{(base.palette ?? []).slice(0, 2).map((c, i) => <i key={i} style={{ background: c }} />)}</span>
					</button>
				))}
			</span>
			<Col>
				<button className="wide" aria-haspopup="menu" onClick={(e) => openMenu(e, [
					...fonts.map((p) => ({ label: p.head === p.body ? p.head : `${p.head} · ${p.body}`, checked: curFont === fontPairCss(p).trim(), run: () => void putVariant("font", fontPairCss(p)) })),
					"-" as const,
					{ label: t("vaReset"), disabled: !curFont, run: () => void putVariant("font", null) },
				])}><Icon d="M3 12.5L7 3.5l4 9M4.7 9.5h4.6M11.5 12.5h3" />{t("vaFonts")}<Caret /></button>
				<button className="wide" aria-haspopup="menu" onClick={(e) => openMenu(e, [
					...BG_STYLES.map((b) => ({ label: `${t("vaBg")} ${b.id}${b.dark ? ` (${t("vaDark")})` : ""}`, checked: curBg === bgCss(b).trim(), run: () => void putVariant("bg", bgCss(b)) })),
					"-" as const,
					{ label: t("vaReset"), disabled: !curBg, run: () => void putVariant("bg", null) },
				])}><Icon><rect x="2" y="3" width="12" height="10" rx="1" /><path d="M2 9l12-4" /></Icon>{t("vaBgStyles")}<Caret /></button>
				<button className="wide" disabled={!cur && !curFont && !curBg} onClick={() => { void (async () => { await putVariant("color", null); await putVariant("font", null); await putVariant("bg", null); })(); }}>
					<Icon d="M3.5 8a4.5 4.5 0 1 0 1.3-3.2M3.5 3v2.5H6" />{t("vaReset")}
				</button>
			</Col>
		</Grp>
	);
}

// ── 슬라이드 크기 ──
const CM = 2.54 / 96;
export const useSizeDlg = create<{ want: SlideSize | "custom" | null; open: (w: SlideSize | "custom" | null) => void }>()((set) => ({ want: null, open: (want) => set({ want }) }));

export function SlideSizeBtn({ t }: Pick<Ctx, "t">) {
	const size = useDeck((s) => s.deck?.size);
	if (remote) return null;
	return (
		<Big icon={<Icon><rect x="1.5" y="4" width="13" height="8" rx="1" /><path d="M4 2.5v3M12 10.5v3" /></Icon>} label={t("szTitle")}
			menu={(e) => openMenu(e, [
				...SIZES.map((s) => ({ label: `${t(`sz_${s.id}` as Key)} · ${(s.w * CM).toFixed(2)} × ${(s.h * CM).toFixed(2)} cm`, checked: size?.w === s.w && size?.h === s.h, run: () => useSizeDlg.getState().open(s) })),
				"-" as const,
				{ label: `${t("szCustom")}…`, run: () => useSizeDlg.getState().open("custom") },
				"-" as const,
				// 지금 쪽만 다른 크기 (2026.12.04). 위 항목들은 덱 전체 크기다
				slideSizeMenu([useDeck.getState().deck?.slides[useDeck.getState().current]?.id ?? ""], t, t("szThisSlide")),
			])} />
	);
}

/** 쪽마다 다른 크기 (2026.12.04 사용자 「각 슬라이드마다 다른 해상도도 지원」): 고른 쪽들만 그 크기로. 내용은 맞춤(줄이거나 키워 가운데)으로 옮긴다.
 *  「덱 크기 따르기」는 쪽의 크기 표시를 걷어 덱 크기로 되돌린다. 쪽 목록 우클릭 · 디자인 › 슬라이드 크기가 같이 쓴다 */
export function slideSizeMenu(ids: string[], t: (k: Key) => string, label = t("szTitle")): MenuItem {
	const st = useDeck.getState(), deck = st.deck;
	if (!deck) return { label, disabled: true };
	const refs = deck.slides.filter((s) => ids.includes(s.id));
	const all = (w: number, h: number) => refs.length > 0 && refs.every((r) => { const z = slideSize(deck, r); return z.w === w && z.h === h; });
	return {
		label,
		disabled: !refs.length,
		sub: [
			{ label: `${t("szDeck")} · ${deck.size.w}×${deck.size.h}`, checked: refs.every((r) => !r.size), run: () => void st.resizeSlides(ids, null, "fit") },
			"-",
			...NEW_SIZES.map((id): MenuItem => {
				const s = sizeOf(id);
				const name = t(`szn_${id}` as Key), ratio = t(`szr_${id}` as Key);
				return { label: name.includes(ratio) ? name : `${name} (${ratio})`, checked: refs.some((r) => r.size) && all(s.w, s.h), run: () => void st.resizeSlides(ids, { w: s.w, h: s.h }, "fit") };
			}),
		],
	};
}

export function SlideSizeDialog() {
	const want = useSizeDlg((s) => s.want);
	return want ? <SizeForm want={want} onClose={() => useSizeDlg.getState().open(null)} /> : null;
}

function SizeForm({ want, onClose }: { want: SlideSize | "custom"; onClose: () => void }) {
	const t = useT();
	const deck = useDeck((s) => s.deck);
	const [w, setW] = useState(() => ((want === "custom" ? deck?.size.w ?? 1280 : want.w) * CM).toFixed(2));
	const [h, setH] = useState(() => ((want === "custom" ? deck?.size.h ?? 720 : want.h) * CM).toFixed(2));
	const [ask, setAsk] = useState(false);
	// 슬라이드 시작 번호 (PowerPoint 같은 창의 「슬라이드 시작 번호」 · 2026.12.02) — deck.json firstNum
	const [first, setFirst] = useState(() => String(deck ? firstNumOf(deck) : 1));
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, []);
	if (!deck) return null;
	// cm → px. 너무 작거나 큰 크기(1cm 아래 · 150cm 위)는 받지 않는다
	const px = (v: string) => Math.round(parseFloat(v.replace(",", ".")) / CM);
	const to = { w: px(w), h: px(h) };
	const firstOk = /^\d{1,4}$/.test(first.trim());
	const ok = to.w >= 38 && to.h >= 38 && to.w <= 5700 && to.h <= 5700 && firstOk;
	const same = to.w === deck.size.w && to.h === deck.size.h;
	const saveFirst = async () => {
		const n = +first.trim();
		if (n !== firstNumOf(deck)) await st().editDeck((d) => ({ ...d, firstNum: n === 1 ? undefined : n }));
	};
	const go = async (mode: "fit" | "max") => {
		if (!ok) return;
		onClose();
		await saveFirst();
		await st().setSlideSize(to, mode);
		if (ask) void st().send(tNow("szAsk").replace("{w}", String(to.w)).replace("{h}", String(to.h)));
	};
	return (
		<div className="hf-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
			<div className="hf-dlg sz-dlg" role="dialog" aria-label={t("szTitle")}>
				<h3>{t("szTitle")}</h3>
				<div className="sz-row">
					<label>{t("szW")}<input className="field mono" value={w} onChange={(e) => setW(e.target.value)} /><span>cm</span></label>
					<label>{t("szH")}<input className="field mono" value={h} onChange={(e) => setH(e.target.value)} /><span>cm</span></label>
					<span className="dim mono">{deck.size.w}×{deck.size.h} → {ok ? `${to.w}×${to.h}` : "?"} px</span>
				</div>
				<div className="sz-row">
					<label>{t("szFirst")}<input className="field mono" type="number" min={0} max={9999} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
				</div>
				{/* 크기가 그대로면 PowerPoint 처럼 「확인」 하나 — 최대화 · 맞춤은 크기를 바꿀 때만 묻는다 */}
				{!same && <p className="dim">{t("szWhy")}</p>}
				{!same && <label className="hf-row"><input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} />{t("szAskLabel")}</label>}
				<div className="hf-acts">
					{same ? <button className="send" disabled={!ok} onClick={() => { onClose(); void saveFirst(); }}>{t("dlgOk")}</button> : <>
						<button className="send" disabled={!ok} onClick={() => void go("max")} title={t("szMaxHint")}>{t("szMax")}</button>
						<button className="send" disabled={!ok} onClick={() => void go("fit")} title={t("szFitHint")}>{t("szFit")}</button>
					</>}
					<button onClick={onClose}>{t("close")}</button>
				</div>
			</div>
		</div>
	);
}

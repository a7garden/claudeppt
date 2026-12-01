// 「보기 › 슬라이드 마스터」 — 덱 전체의 모양(theme.css 의 템플릿 구획)을 화면에서 고친다 (2026.12.01).
//
//   왼쪽     테마 색(텍스트 · 배경 · 강조 · 보조 색 여섯) · 글꼴(제목 · 본문) · 글자 크기와 굵기(표지 제목 · 제목 · 부제목 · 본문 · 캡션) · 여백 · 모서리 · 선 두께
//   오른쪽   레이아웃 넷(제목 슬라이드 · 제목 및 내용 · 콘텐츠 2개 · 구역 머리글)을 고친 값으로 바로 그려 본다 — 쪽 파일은 건드리지 않는다
//   마스터 보기 닫기 = theme.css 에 쓴다 (Ctrl+Z 한 걸음) · 취소 = 버린다
//
// 왜 템플릿 구획만인가: 쪽은 색 · 글꼴 · 글자 크기를 변수와 .t-* 클래스로만 쓴다(테마 규칙). 그 값을 바꾸면 모든 쪽이 따라온다 — PowerPoint 마스터의 「테마 색 · 글꼴 · 배경」과 같은 일이다.
// 아직 없는 것: 마스터 · 레이아웃마다 도형을 그려 넣기, 레이아웃 새로 만들기 · 이름 바꾸기, 템플릿으로 저장 (리본 이식 계획.md)
import { useEffect, useMemo, useState } from "react";
import { api, deckUrl } from "../lib/api";
import { onAppCmd } from "../lib/appCmd";
import { rethemeCss, themeVars } from "../lib/deck";
import { fontIndex } from "../lib/fonts";
import { type Key, tNow, useT } from "../lib/i18n";
import { layoutHtml, type LayoutId, type PhName, PH_PROMPT } from "../lib/layouts";
import { LEVELS, type Level, normalizeTemplate, type Template, templateOf, useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";

export function SlideMaster() {
	const [open, setOpen] = useState(false);
	useEffect(() => onAppCmd("slideMaster", () => setOpen(true)), []);
	return open ? <Master onClose={() => setOpen(false)} /> : null;
}

const PREVIEW: LayoutId[] = ["title", "titleContent", "twoContent", "section"];
const W = 300;

function Master({ onClose }: { onClose: () => void }) {
	const t = useT();
	const id = useDeck((s) => s.id);
	const deck = useDeck((s) => s.deck);
	const [css, setCss] = useState<string | null>(null);
	const [tpl, setTpl] = useState<Template | null>(null);
	const [fonts, setFonts] = useState<string[]>([]);
	// 지금 덱의 값 — 템플릿 값 위에 theme.css 의 변수를 얹는다 (Claude 가 고친 색도 살린다)
	useEffect(() => {
		const { dir, deck } = useDeck.getState();
		if (!deck) return;
		void api.readText(dir, deck.theme || "theme.css").then((c) => {
			setCss(c);
			const base = templateOf(useSettings.getState().s, deck.template);
			setTpl(normalizeTemplate({ ...base, ...themeVars(c), name: base.name }));
		});
		void fontIndex().then((faces) => setFonts([...new Set(faces.map((f) => f.family.find((x) => /^[\x20-\x7e]+$/.test(x)) || f.family[0]).filter(Boolean))].sort()));
	}, []);
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, []);
	const next = useMemo(() => (css && tpl ? rethemeCss(css, tpl) : null), [css, tpl]);
	if (!deck || !tpl || !next) return null;
	const set = (p: Partial<Template>) => setTpl({ ...tpl, ...p });
	const setStep = (l: Level, p: Partial<Template["scale"][Level]>) => set({ scale: { ...tpl.scale, [l]: { ...tpl.scale[l], ...p } } });
	const close = async () => {
		if (next !== css) await useDeck.getState().setThemeCss(next);
		onClose();
	};
	const color = (label: Key, v: string, put: (c: string) => void) => (
		<label className="ms-color" title={t(label)}><input type="color" value={v} onChange={(e) => put(e.target.value.toUpperCase())} /><span>{t(label)}</span></label>
	);
	const num = (v: number, put: (n: number) => void, min: number, max: number, step = 1) => (
		<input type="number" className="field" value={v} min={min} max={max} step={step} onChange={(e) => { const n = +e.target.value; if (Number.isFinite(n) && n >= min && n <= max) put(n); }} />
	);
	const sample = (n: PhName) => tNow(`ms_${n}` as Key) || tNow(PH_PROMPT[n] as Key);
	const ratio = deck.size.h / deck.size.w;
	return (
		<div className="master" role="dialog" aria-label={t("msTitle")}>
			<div className="ms-head">
				<b>{t("msTitle")}</b>
				<span className="dim">{t("msHint")}</span>
				<button onClick={onClose}>{t("cancel")}</button>
				<button className="send" onClick={() => void close()}>{t("msClose")}</button>
			</div>
			<div className="ms-body">
				<div className="ms-form">
					<h4>{t("msColors")}</h4>
					<div className="ms-grid">
						{color("msInk", tpl.ink, (c) => set({ ink: c }))}
						{color("msPaper", tpl.paper, (c) => set({ paper: c }))}
						{color("msAccent", tpl.accent, (c) => set({ accent: c }))}
					</div>
					<div className="ms-palette">
						{tpl.palette.map((c, i) => (
							<input key={i} type="color" value={c} title={`${t("msPalette")} ${i + 1}`} aria-label={`${t("msPalette")} ${i + 1}`}
								onChange={(e) => set({ palette: tpl.palette.map((x, k) => (k === i ? e.target.value.toUpperCase() : x)) })} />
						))}
					</div>
					<h4>{t("msFonts")}</h4>
					<datalist id="ms-fonts">{fonts.map((f) => <option key={f} value={f} />)}</datalist>
					<label className="ms-row"><span>{t("msHeadFont")}</span><input className="field" list="ms-fonts" value={tpl.headFont} placeholder={tpl.font} onChange={(e) => set({ headFont: e.target.value })} /></label>
					<label className="ms-row"><span>{t("msBodyFont")}</span><input className="field" list="ms-fonts" value={tpl.font} onChange={(e) => set({ font: e.target.value })} /></label>
					<h4>{t("msSizes")}</h4>
					{LEVELS.map((l) => (
						<div key={l} className="ms-row ms-step">
							<span>{t(`msLv_${l}` as Key)}</span>
							{num(tpl.scale[l].size, (v) => setStep(l, { size: v }), 8, 200)}
							<span className="unit">px</span>
							<select value={tpl.scale[l].weight} onChange={(e) => setStep(l, { weight: +e.target.value })} aria-label={t("msWeight")}>
								{[300, 400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
							</select>
						</div>
					))}
					<h4>{t("msShape")}</h4>
					<div className="ms-row ms-step"><span>{t("msMargin")}</span>{num(tpl.margin, (v) => set({ margin: v }), 0, 200)}<span className="unit">px</span></div>
					<div className="ms-row ms-step"><span>{t("msRadius")}</span>{num(tpl.radius, (v) => set({ radius: v }), 0, 64)}<span className="unit">px</span></div>
					<div className="ms-row ms-step"><span>{t("msStroke")}</span>{num(tpl.stroke, (v) => set({ stroke: v }), 0, 12, 0.5)}<span className="unit">px</span></div>
				</div>
				{/* 미리 보기 — 고친 theme.css 로 레이아웃 넷을 그린다. 스크립트 없는 쪽 그림이라 sandbox 를 비운다 */}
				<div className="ms-prev">
					{PREVIEW.map((l) => {
						const sec = layoutHtml(l, sample).replace(/(<div [^>]*data-ph="(\w+)"[^>]*>)<\/div>/g, (_, open: string, n: string) => `${open}${sample(n as PhName)}</div>`);
						const doc = `<!doctype html><html><head><meta charset="utf-8"><base href="${deckUrl(id, "")}"><style>${next}</style></head><body>${sec}</body></html>`;
						return (
							<figure key={l}>
								<div className="ms-frame" style={{ width: W, height: W * ratio }}>
									<iframe sandbox="" srcDoc={doc} title={t(`lay_${l}` as Key)} width={deck.size.w} height={deck.size.h}
										style={{ transform: `scale(${W / deck.size.w})`, transformOrigin: "0 0", width: deck.size.w, height: deck.size.h, border: 0 }} />
								</div>
								<figcaption>{t(`lay_${l}` as Key)}</figcaption>
							</figure>
						);
					})}
				</div>
			</div>
		</div>
	);
}

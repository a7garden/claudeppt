// 슬라이드 쇼 중 도구 — PowerPoint 쇼 왼쪽 아래의 흐린 단추 줄과 그 기능 (2026.12.01)
//
// 목차
//   useShowTools   쇼 동안의 도구 상태: 고른 도구 · 펜 색 · 쪽마다의 잉크 · 잉크 보임 · 단추 보임 · 검은/흰 화면 · 모든 슬라이드 보기 · 레이저 자리 · 확대
//                  쇼를 열 때 비우고(start), 닫을 때 잉크가 있으면 남길지 묻는다(finish → keepAsk)
//   InkSvg         잉크 · 레이저 점 그리기 (쇼 · 보는 사람 화면이 함께 쓴다)
//   InkLayer       쇼의 지금 쪽 위 판 — 펜 · 형광펜 · 지우개 · 레이저 · 확대 도구일 때만 누르기를 받는다 (화살표면 지나가 쇼가 넘긴다)
//   ShowToolbar    이전 · 다음 · 펜 메뉴 · 모든 슬라이드 보기 · 확대 · 더 보기(검은 화면 · 흰 화면 · 쇼 마침). 발표자 보기는 아래 띠에 같은 단추를 둔다
//   ShowScreen     검은 화면 · 흰 화면 (B · W). 누르면 돌아온다
//   ShowGrid       모든 슬라이드 보기 (G) — 누르면 그 쪽으로
//   InkKeep        쇼를 마친 뒤 「잉크 주석을 유지하시겠습니까?」 — 유지면 쪽마다 그림 하나로 넣는다 (되돌리기 한 칸씩)
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { addPoint, eraseAt, HL, inkHtml, PEN, PEN_COLORS, type ShowTool, type Stroke, strokePath } from "../lib/ink";
import { useT } from "../lib/i18n";
import { slideSize } from "../lib/deck";
import { useDeck } from "../lib/store";
import { SlideFrame } from "./Workspace";

type Screen = "black" | "white" | null;
interface ToolState {
	tool: ShowTool;
	color: string;
	ink: Record<string, Stroke[]>;
	inkOn: boolean;
	uiOn: boolean;
	screen: Screen;
	grid: boolean;
	laser: [number, number] | null;
	zoom: [number, number] | null;
	keepAsk: Record<string, Stroke[]> | null;
	set: (p: Partial<ToolState>) => void;
	setInk: (id: string, list: Stroke[]) => void;
	start: (color?: string) => void;
	finish: () => void;
}

export const useShowTools = create<ToolState>()((set, get) => ({
	tool: "arrow", color: PEN.color, ink: {}, inkOn: true, uiOn: true, screen: null, grid: false, laser: null, zoom: null, keepAsk: null,
	set: (p) => set(p),
	setInk: (id, list) => set({ ink: { ...get().ink, [id]: list } }),
	// 쇼를 열 때 — 펜 색은 「슬라이드 쇼 설정」의 펜 색을 받을 수 있다
	start: (color) => set({ tool: "arrow", color: color || PEN.color, ink: {}, inkOn: true, uiOn: true, screen: null, grid: false, laser: null, zoom: null }),
	finish: () => {
		const ink = Object.fromEntries(Object.entries(get().ink).filter(([, v]) => v.length));
		set({ tool: "arrow", ink: {}, screen: null, grid: false, laser: null, zoom: null, keepAsk: Object.keys(ink).length ? ink : null });
	},
}));

/** 잉크 · 레이저 점 — 쪽 좌표(w × h)의 SVG. 쇼와 보는 사람 화면이 같은 것을 그린다 */
export function InkSvg({ w, h, strokes, live, laser, laserColor }: { w: number; h: number; strokes: Stroke[]; live?: Stroke | null; laser?: [number, number] | null; laserColor?: string }) {
	return (
		<svg className="show-ink-svg" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
			{[...strokes, ...(live ? [live] : [])].map((s, i) => (
				<path key={i} d={strokePath(s)} fill="none" stroke={s.color} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={s.tool === "hl" ? HL.alpha : undefined} />
			))}
			{laser && <circle cx={laser[0]} cy={laser[1]} r={7} fill={laserColor || "#ff0000"} className="show-laser" />}
		</svg>
	);
}

const NO_STROKES: Stroke[] = [];

/** 지금 쪽 위 판. 도구가 화살표면 누르기를 지나가게 둔다(쇼가 다음으로 넘긴다).
 *  onChange — 잉크 · 레이저가 바뀔 때마다 (보는 사람 화면에 보낸다) */
export function InkLayer({ slideId, w, h, laserColor, onChange }: { slideId: string; w: number; h: number; laserColor?: string; onChange: (ink: Stroke[], laser: [number, number] | null) => void }) {
	const tool = useShowTools((s) => s.tool);
	const color = useShowTools((s) => s.color);
	const inkOn = useShowTools((s) => s.inkOn);
	const laser = useShowTools((s) => s.laser);
	const set = useShowTools((s) => s.set);
	const setInk = useShowTools((s) => s.setInk);
	// 잉크가 없는 쪽에 매번 새 배열을 돌려주면, 레이저가 움직일 때마다 이 판이 잉크까지 다시 그린다
	const strokes = useShowTools((s) => s.ink[slideId] ?? NO_STROKES);
	const [live, setLive] = useState<Stroke | null>(null);
	const active = tool !== "arrow";
	const at = (e: React.PointerEvent): [number, number] => {
		const r = (e.currentTarget as Element).getBoundingClientRect();
		return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h];
	};
	const down = (e: React.PointerEvent) => {
		if (!active || e.button !== 0) return;
		e.stopPropagation();
		(e.currentTarget as Element).setPointerCapture?.(e.pointerId);
		const [x, y] = at(e);
		if (tool === "zoom") {
			// 확대 — 누른 곳을 두 배로. 확대 중 다시 누르면 돌아온다 (PowerPoint 「슬라이드 확대」)
			const z = useShowTools.getState().zoom;
			return set({ zoom: z ? null : [x, y], tool: z ? "arrow" : "zoom" });
		}
		if (tool === "eraser") return erase(x, y);
		if (tool === "pen" || tool === "hl") {
			const s: Stroke = tool === "hl" ? { tool: "hl", color: HL.color, w: HL.w, pts: [] } : { tool: "pen", color, w: PEN.w, pts: [] };
			addPoint(s, x, y);
			setLive({ ...s });
		}
	};
	const erase = (x: number, y: number) => {
		const next = eraseAt(useShowTools.getState().ink[slideId] || [], x, y, 12);
		if (next !== strokes) { setInk(slideId, next); onChange(next, laser); }
	};
	const move = (e: React.PointerEvent) => {
		if (!active) return;
		const [x, y] = at(e);
		if (tool === "laser") { set({ laser: [x, y] }); onChange(strokes, [x, y]); return; }
		if (!e.buttons) return;
		if (tool === "eraser") return erase(x, y);
		if (live && addPoint(live, x, y)) setLive({ ...live, pts: live.pts });
	};
	const up = () => {
		if (!live) return;
		const next = [...strokes, live];
		setInk(slideId, next);
		setLive(null);
		onChange(next, laser);
	};
	return (
		<div className={"show-ink" + (active ? " on tool-" + tool : "")}
			onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
			onPointerLeave={() => { if (tool === "laser") { set({ laser: null }); onChange(strokes, null); } }}
			onClick={(e) => { if (active) e.stopPropagation(); }}>
			{inkOn && <InkSvg w={w} h={h} strokes={strokes} live={live} laser={tool === "laser" ? laser : null} laserColor={laserColor} />}
		</div>
	);
}

const Ico = ({ d, children }: { d?: string; children?: React.ReactNode }) => <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>{d ? <path d={d} /> : children}</svg>;

/** 쇼 단추 줄. faint 면 PowerPoint 쇼처럼 왼쪽 아래에 흐리게 두고 올리면 또렷해진다 */
export function ShowToolbar({ go, close, faint }: { go: (d: number) => void; close: () => void; faint?: boolean }) {
	const t = useT();
	const tool = useShowTools((s) => s.tool);
	const color = useShowTools((s) => s.color);
	const uiOn = useShowTools((s) => s.uiOn);
	const screen = useShowTools((s) => s.screen);
	const set = useShowTools((s) => s.set);
	const [menu, setMenu] = useState<"" | "pen" | "more">("");
	if (faint && !uiOn) return null;
	const pick = (tool: ShowTool) => { set({ tool, laser: null, zoom: tool === "zoom" ? useShowTools.getState().zoom : null }); setMenu(""); };
	const stop = (e: React.SyntheticEvent) => e.stopPropagation();
	return (
		<div className={"show-tools" + (faint ? " faint" : "")} onClick={stop} onPointerDown={stop} onContextMenu={stop} role="toolbar" aria-label={t("stTools")}>
			<button onClick={() => go(-1)} title={t("pvPrev")} aria-label={t("pvPrev")}><Ico d="M10 3.5L5.5 8l4.5 4.5" /></button>
			<button onClick={() => go(1)} title={t("pvNextBtn")} aria-label={t("pvNextBtn")}><Ico d="M6 3.5L10.5 8 6 12.5" /></button>
			<span className="st-wrap">
				<button aria-pressed={tool === "pen" || tool === "hl" || tool === "eraser" || tool === "laser"} aria-haspopup="menu" aria-expanded={menu === "pen"}
					onClick={() => setMenu(menu === "pen" ? "" : "pen")} title={t("stPenMenu")} aria-label={t("stPenMenu")}>
					<Ico d="M3 13l1-3.5L11 2.5l2.5 2.5L6.5 12zM9.5 4l2.5 2.5" />
				</button>
				{menu === "pen" && (
					<div className="st-menu" role="menu">
						<button role="menuitemradio" aria-checked={tool === "laser"} onClick={() => pick("laser")}>{t("stLaser")}<kbd>Ctrl+L</kbd></button>
						<button role="menuitemradio" aria-checked={tool === "pen"} onClick={() => pick("pen")}>{t("stPen")}<kbd>Ctrl+P</kbd></button>
						<button role="menuitemradio" aria-checked={tool === "hl"} onClick={() => pick("hl")}>{t("stHl")}<kbd>Ctrl+I</kbd></button>
						<button role="menuitemradio" aria-checked={tool === "eraser"} onClick={() => pick("eraser")}>{t("stEraser")}<kbd>Ctrl+E</kbd></button>
						<button role="menuitem" onClick={() => { clearInk(); setMenu(""); }}>{t("stClear")}<kbd>E</kbd></button>
						<div className="st-colors" role="group" aria-label={t("stInkColor")}>
							{PEN_COLORS.map((c) => <button key={c} aria-label={c} aria-pressed={c === color} style={{ background: c }} onClick={() => { set({ color: c, tool: "pen" }); setMenu(""); }} />)}
						</div>
						<button role="menuitemradio" aria-checked={tool === "arrow"} onClick={() => pick("arrow")}>{t("stArrow")}<kbd>Ctrl+A</kbd></button>
					</div>
				)}
			</span>
			<button onClick={() => set({ grid: true })} title={`${t("stGrid")} (G)`} aria-label={t("stGrid")}>
				<Ico><rect x="2" y="2.5" width="5" height="4.5" rx=".5" /><rect x="9" y="2.5" width="5" height="4.5" rx=".5" /><rect x="2" y="9" width="5" height="4.5" rx=".5" /><rect x="9" y="9" width="5" height="4.5" rx=".5" /></Ico>
			</button>
			<button aria-pressed={tool === "zoom"} onClick={() => (tool === "zoom" ? set({ tool: "arrow", zoom: null }) : pick("zoom"))} title={t("stZoom")} aria-label={t("stZoom")}>
				<Ico><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5l3 3M5 7h4M7 5v4" /></Ico>
			</button>
			<span className="st-wrap">
				<button aria-haspopup="menu" aria-expanded={menu === "more"} onClick={() => setMenu(menu === "more" ? "" : "more")} title={t("stMore")} aria-label={t("stMore")}>
					<Ico d="M3.5 8h.01M8 8h.01M12.5 8h.01" />
				</button>
				{menu === "more" && (
					<div className="st-menu" role="menu">
						<button role="menuitemcheckbox" aria-checked={screen === "black"} onClick={() => { set({ screen: screen === "black" ? null : "black" }); setMenu(""); }}>{t("stBlack")}<kbd>B</kbd></button>
						<button role="menuitemcheckbox" aria-checked={screen === "white"} onClick={() => { set({ screen: screen === "white" ? null : "white" }); setMenu(""); }}>{t("stWhite")}<kbd>W</kbd></button>
						<button role="menuitemcheckbox" aria-checked={!useShowTools.getState().inkOn} onClick={() => { set({ inkOn: !useShowTools.getState().inkOn }); setMenu(""); }}>{t("stHideInk")}<kbd>Ctrl+M</kbd></button>
						<button role="menuitem" onClick={() => { setMenu(""); close(); }}>{t("pvEnd")}<kbd>Esc</kbd></button>
					</div>
				)}
			</span>
		</div>
	);
}

/** 지금 쪽의 잉크를 모두 지운다 (E) */
export function clearInk() {
	const st = useDeck.getState(), id = st.deck?.slides[st.current]?.id;
	if (id) useShowTools.getState().setInk(id, []);
}

/** 검은 화면 · 흰 화면 — 누르면 돌아온다 */
export function ShowScreen() {
	const screen = useShowTools((s) => s.screen);
	const set = useShowTools((s) => s.set);
	if (!screen) return null;
	return <div className={"show-screen " + screen} onClick={(e) => { e.stopPropagation(); set({ screen: null }); }} />;
}

/** 모든 슬라이드 보기의 칸 — 화면 근처에 들어온 쪽만 창을 띄운다. 쪽마다 창을 한꺼번에 띄우면 큰 덱에서 쇼가 멈춘다 */
function GridThumb({ file, rev, w, h, width }: { file: string; rev: number; w: number; h: number; width: number }) {
	const ref = useRef<HTMLSpanElement>(null);
	const [on, setOn] = useState(false);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { root: el.closest(".show-grid"), rootMargin: "240px" });
		io.observe(el);
		return () => io.disconnect();
	}, []);
	return (
		<span ref={ref} className="sg-thumb" style={{ width, height: (width * h) / w }}>
			{on && <SlideFrame quiet file={file} rev={rev} w={w} h={h} width={width} />}
			<i className="sg-cover" />
		</span>
	);
}

/** 모든 슬라이드 보기 — 숨긴 슬라이드는 흐리게. 누르면 그 쪽으로 가고 닫힌다 */
export function ShowGrid({ onPick }: { onPick: (i: number) => void }) {
	const t = useT();
	const grid = useShowTools((s) => s.grid);
	const set = useShowTools((s) => s.set);
	const deck = useDeck((s) => s.deck);
	const current = useDeck((s) => s.current);
	const rev = useDeck((s) => s.rev);
	if (!grid || !deck) return null;
	const tw = 220;
	return (
		<div className="show-grid" role="dialog" aria-label={t("stGrid")} onClick={(e) => { e.stopPropagation(); set({ grid: false }); }} onContextMenu={(e) => e.stopPropagation()}>
			<div className="sg-list">
				{deck.slides.map((s, i) => (
					<button key={s.id} className={"sg-item" + (i === current ? " on" : "") + (s.skip ? " skip" : "")} onClick={(e) => { e.stopPropagation(); set({ grid: false }); onPick(i); }}>
						<GridThumb file={s.file} rev={rev[s.id] || 0} w={slideSize(deck, s).w} h={slideSize(deck, s).h} width={tw} />
						<span className="sg-no mono">{i + 1}{s.title ? ` · ${s.title}` : ""}</span>
					</button>
				))}
			</div>
		</div>
	);
}

/** 쇼를 마친 뒤 — 잉크를 남길지 묻는다. 남기면 쪽마다 잉크 그림 하나를 쪽 HTML 에 넣는다 */
export function InkKeep() {
	const t = useT();
	const ask = useShowTools((s) => s.keepAsk);
	const set = useShowTools((s) => s.set);
	if (!ask) return null;
	const keep = async () => {
		set({ keepAsk: null });
		const st = useDeck.getState();
		for (const [id, list] of Object.entries(ask)) {
			const html = inkHtml(list);
			if (html && st.deck?.slides.some((s) => s.id === id)) await st.applyDirect(id, [], { t: "append", html });
		}
	};
	return (
		<div className="ink-keep" role="alertdialog" aria-label={t("stKeepAsk")}>
			<p>{t("stKeepAsk")}</p>
			<div className="acts">
				<button onClick={() => set({ keepAsk: null })}>{t("stDiscard")}</button>
				<button className="send" autoFocus onClick={() => void keep()}>{t("stKeep")}</button>
			</div>
		</div>
	);
}

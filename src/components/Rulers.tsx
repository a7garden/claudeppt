// 무대의 눈금자 · 눈금선 · 안내선 (PowerPoint 「보기 › 표시」) — 2026.12.01. 상태와 셈은 lib/grid.ts
//
// 목차
//   useSnapSync   슬라이드 창(rt.js)에 붙을 눈금 간격 · 안내선을 알린다 — 창이 새로 읽힐 때와 설정 · 안내선이 바뀔 때
//   StageGuides   쪽과 같은 자리에 겹치는 판 하나: 눈금선(누르기는 통과) · 안내선(끌어 옮기기 · 쪽 밖으로 끌어 지우기) · 눈금자(끌어 새 안내선)
//                 눈금자는 무대가 굴러도(확대) 무대 위 · 왼쪽 끝에 붙어 있다. 숫자는 쪽 가운데에서 잰 cm (PowerPoint 와 같다)
//                 Ctrl 을 누른 채 끌면 안내선을 복사한다 · 안내선을 우클릭하면 삭제 · 더하기 (PowerPoint 와 같다 · 2026.12.04)
//   addGuide · gridKey · guideItems   안내선 더하기 · Alt+F9 안내선 · Shift+F9 눈금선 · 우클릭 「눈금 및 안내선」 하위 메뉴
//                 리본 「보기 › 눈금 및 안내선」 · 무대 빈 곳 우클릭 · 안내선 우클릭이 같은 항목을 쓴다 (2026.12.04)
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGuides } from "../lib/checkView";
import { CM, clampGuide, freeSpot, GRID_STEPS, guideList, ticks, useGrid } from "../lib/grid";
import { tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";
import { slideSize } from "../lib/deck";
import { useDeck } from "../lib/store";
import { type MenuItem, openMenu } from "./ContextMenu";

/** 안내선 하나를 더한다. at 은 쪽 px 자리(없으면 쪽 가운데). 같은 자리에 있으면 1cm 비껴 둔다. 꺼져 있으면 함께 켠다 */
export function addGuide(axis: "x" | "y", at?: number) {
	const st = useDeck.getState(), d = st.deck;
	if (!d) return;
	// 지금 쪽의 크기 (쪽마다 다른 크기 · 2026.12.04)
	const z = slideSize(d, d.slides[st.current]);
	const g = guideList(d.guides, z.w, z.h);
	const len = axis === "x" ? z.w : z.h;
	useGuides.getState().set(true);
	st.setGuides({ ...g, [axis]: [...g[axis], freeSpot(g[axis], at ?? len / 2, len)] });
}

/** Alt+F9 안내선 · Shift+F9 눈금선 켜고 끄기 (PowerPoint 와 같다). 앱 화면과 슬라이드 창(rt.js 가 넘긴 키)이 함께 쓴다 */
export function gridKey(alt: boolean, shift: boolean): boolean {
	if (alt && !shift) { const g = useGuides.getState(); g.set(!g.on); return true; }
	if (shift && !alt) { const g = useGrid.getState(); g.set({ grid: !g.grid }); return true; }
	return false;
}

/** 「눈금 및 안내선」 항목. at 은 우클릭한 쪽 자리(새 안내선을 거기에). steps 면 눈금 간격도 (리본 메뉴) */
export function guideItems(t: (k: Key) => string, at?: { x: number; y: number } | null, steps = false): MenuItem[] {
	const grid = useGrid.getState(), on = useGuides.getState().on;
	const { deck: d, current } = useDeck.getState();
	const z = d && slideSize(d, d.slides[current]);
	const g = d && z ? guideList(d.guides, z.w, z.h) : { x: [], y: [] };
	return [
		{ label: t("rbGridlines"), kbd: "Shift+F9", checked: grid.grid, run: () => grid.set({ grid: !grid.grid }) },
		{ label: t("rbGuides"), kbd: "Alt+F9", checked: on, run: () => useGuides.getState().set(!on) },
		{ label: t("rbRuler"), checked: grid.ruler, run: () => grid.set({ ruler: !grid.ruler }) },
		"-",
		...(steps ? [...GRID_STEPS.map((v) => ({ label: t("rbGridStep").replace("{v}", String(v)), checked: grid.step === v, run: () => grid.set({ step: v }) })), "-" as const] : []),
		{ label: t("rbSnapGrid"), checked: grid.snap, run: () => grid.set({ snap: !grid.snap }) },
		"-",
		{ label: t("rbGuideAddV"), run: () => addGuide("x", at?.x) },
		{ label: t("rbGuideAddH"), run: () => addGuide("y", at?.y) },
		{ label: t("rbGuidesClear"), danger: true, disabled: !g.x.length && !g.y.length, run: () => useDeck.getState().setGuides({ x: [], y: [] }) },
	];
}

/** 붙을 자리를 슬라이드 창에 — 안내선은 보일 때만, 눈금은 「개체를 눈금에 맞춤」일 때만 붙는다 */
export function useSnapSync(win: React.MutableRefObject<Window | null>) {
	const on = useGuides((s) => s.on);
	const snap = useGrid((s) => s.snap);
	const step = useGrid((s) => s.step);
	const guides = useDeck((s) => s.deck?.guides);
	const size = useDeck((s) => s.deck?.size);
	const send = useCallback((w: Window | null) => {
		tell(w, { t: "snap", grid: snap ? step * CM : 0, guides: on && size ? guideList(guides, size.w, size.h) : { x: [], y: [] } });
	}, [on, snap, step, guides, size]);
	useEffect(() => { send(win.current); }, [send]);
	return send;
}

/** 쪽 위 겹침판 — left · top 은 무대 안 쪽 자리, scale 은 배율. readOnly 면 안내선을 옮기지 않는다 (지난 판 · 비교) */
export function StageGuides({ w, h, scale, left, top, readOnly }: { w: number; h: number; scale: number; left: number; top: number; readOnly: boolean }) {
	const t = useT();
	const ruler = useGrid((s) => s.ruler);
	const grid = useGrid((s) => s.grid);
	const step = useGrid((s) => s.step);
	const shown = useGuides((s) => s.on);
	const saved = useDeck((s) => s.deck?.guides);
	const ref = useRef<HTMLDivElement>(null);
	// 끄는 중인 안내선 — 놓을 때 덱에 쓴다. i 가 null 이면 눈금자에서 새로 꺼낸 것
	const [drag, setDrag] = useState<{ axis: "x" | "y"; i: number | null; v: number; from?: number } | null>(null);
	// 확대해서 무대가 구르면 눈금자를 무대 끝에 붙여 둔다
	const [scroll, setScroll] = useState({ x: 0, y: 0 });
	useLayoutEffect(() => {
		const c = ref.current?.parentElement;
		if (!c) return;
		const f = () => setScroll({ x: c.scrollLeft, y: c.scrollTop });
		f();
		c.addEventListener("scroll", f);
		return () => c.removeEventListener("scroll", f);
	}, []);
	const g = guideList(saved, w, h);
	/** 화면 자리 → 쪽 px (축마다) */
	const at = (e: { clientX: number; clientY: number }, axis: "x" | "y") => {
		const r = ref.current!.getBoundingClientRect();
		return axis === "x" ? (e.clientX - r.left) / scale : (e.clientY - r.top) / scale;
	};
	const start = (e: React.PointerEvent, axis: "x" | "y", i: number | null) => {
		if (readOnly || e.button !== 0) return;
		e.preventDefault();
		e.stopPropagation();
		// Ctrl 을 누른 채 끌면 복사. 본래 선은 두고 새 선을 꺼낸다 (PowerPoint 와 같다). from 은 복사를 끌기 전 자리
		const v = at(e, axis);
		setDrag({ axis, i: e.ctrlKey ? null : i, v, from: e.ctrlKey && i != null ? g[axis][i] : undefined });
		// 눈금자에서 꺼내면 안내선을 함께 보인다 — 꺼져 있으면 만든 안내선이 바로 사라진다
		if (!shown) useGuides.getState().set(true);
	};
	// 끄는 동안은 창 전체를 덮는 판이 받는다 — 2026.12.01 : 누른 요소 · 창에서 받았더니 손이 슬라이드 창(iframe) 위로 가면
	// 움직임 · 놓기가 그 창으로 가서 선이 손에 붙어 남았다. 판은 body 에 둔다(무대의 변형 · 넘침 자르기에 갇히지 않게)
	const live = useRef(drag);
	live.current = drag;
	const dragging = drag != null;
	const move = (e: React.PointerEvent) => { const d = live.current; if (d) setDrag({ ...d, v: at(e, d.axis) }); };
	const up = () => {
		const d = live.current;
		setDrag(null);
		if (!d) return;
		const len = d.axis === "x" ? w : h;
		const v = clampGuide(d.v, len);
		// 제자리에 놓았거나 새 것을 쪽 밖에 놓았으면 쓰지 않는다 (되돌리기 칸을 만들지 않는다)
		if (d.i != null && v === g[d.axis][d.i]) return;
		if (d.i == null && v == null) return;
		// Ctrl+누르기만 했으면(복사를 제자리에 놓음) 쓰지 않는다. 쓰면 되돌리기 칸이 생기고 만진 적 없는 덱에 가운데 안내선이 저장된다
		if (d.from != null && v != null && Math.abs(v - d.from) < 1) return;
		const list = g[d.axis].filter((_, k) => k !== d.i);
		if (v != null) list.push(v);
		useDeck.getState().setGuides({ ...g, [d.axis]: list });
	};
	useEffect(() => {
		if (!dragging) return;
		const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setDrag(null); };
		addEventListener("keydown", esc);
		return () => removeEventListener("keydown", esc);
	}, [dragging]);
	const cm = (v: number, len: number) => `${(Math.round(((v - len / 2) / CM) * 100) / 100).toFixed(2)} cm`;
	const W = w * scale, H = h * scale;
	const stepPx = step * CM * scale;
	const lines = (axis: "x" | "y") => g[axis].map((v, i) => (drag && drag.axis === axis && drag.i === i ? null : (
		<div key={axis + i} className={"guide-line " + axis} style={axis === "x" ? { left: v * scale } : { top: v * scale }}
			title={readOnly ? undefined : `${cm(v, axis === "x" ? w : h)} · ${t("guideLineHint")}`}
			onPointerDown={(e) => start(e, axis, i)}
			onContextMenu={readOnly ? undefined : (e) => {
				// 이 안내선 삭제 · 그 자리 옆에 같은 방향 하나 더 · 다른 방향 (PowerPoint 안내선 우클릭)
				const p = { x: axis === "x" ? v : at(e, "x"), y: axis === "y" ? v : at(e, "y") };
				openMenu(e, [
					{ label: t("guideDelete"), danger: true, run: () => useDeck.getState().setGuides({ ...g, [axis]: g[axis].filter((_, k) => k !== i) }) },
					"-",
					{ label: t("rbGuideAddV"), run: () => addGuide("x", p.x) },
					{ label: t("rbGuideAddH"), run: () => addGuide("y", p.y) },
				]);
			}} />
	)));
	return (
		<div ref={ref} className="stage-guides" style={{ left, top, width: W, height: H }}>
			{grid && (
				<div className="grid-lines" aria-hidden style={{
					backgroundSize: `${stepPx}px ${stepPx}px`,
					// 눈금은 쪽 가운데에서 간격마다 — 무늬의 시작을 가운데에 맞춘다
					backgroundPosition: `${(W / 2) % stepPx}px ${(H / 2) % stepPx}px`,
				}} />
			)}
			{shown && lines("x")}
			{shown && lines("y")}
			{drag && (
				<div className={"guide-line " + drag.axis + " live" + (clampGuide(drag.v, drag.axis === "x" ? w : h) == null ? " out" : "")}
					style={drag.axis === "x" ? { left: drag.v * scale } : { top: drag.v * scale }}>
					<span className="guide-tag mono">{clampGuide(drag.v, drag.axis === "x" ? w : h) == null ? t("guideRemove") : cm(drag.v, drag.axis === "x" ? w : h)}</span>
				</div>
			)}
			{drag && createPortal(
				<div className={"guide-cover " + drag.axis} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} />, document.body)}
			{ruler && (
				<>
					{/* 위 눈금자 — 끌어 내리면 가로 안내선 · 왼쪽 눈금자 — 끌어 오면 세로 안내선 */}
					<div className="ruler top" style={{ left: -left, top: -top + scroll.y, width: `calc(100% + ${left * 2}px)` }}
						onPointerDown={(e) => start(e, "y", null)} title={readOnly ? undefined : t("rulerHintTop")}>
						{ticks(w, scale).map((k) => (
							<i key={k.at} className={k.label != null ? "major" : undefined} style={{ left: left + k.at * scale }}>{k.label != null && <span>{k.label}</span>}</i>
						))}
					</div>
					<div className="ruler left" style={{ top: -top, left: -left + scroll.x, height: `calc(100% + ${top * 2}px)` }}
						onPointerDown={(e) => start(e, "x", null)} title={readOnly ? undefined : t("rulerHintLeft")}>
						{ticks(h, scale).map((k) => (
							<i key={k.at} className={k.label != null ? "major" : undefined} style={{ top: top + k.at * scale }}>{k.label != null && <span>{k.label}</span>}</i>
						))}
					</div>
				</>
			)}
		</div>
	);
}


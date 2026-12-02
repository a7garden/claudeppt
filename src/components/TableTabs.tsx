// 표를 고르면 서는 두 탭 — PowerPoint 「테이블 디자인」 · 「레이아웃」 (2026.12.01).
// 명령은 모두 슬라이드 창(rt.js tableOp → tableSet)에 { 이름: 값 } 으로 보낸다. 칸 서식은 「레이아웃 › 선택」 범위(셀 · 행 · 열 · 표)에 닿는다.
//
// 목차
//   usePen             테두리 그리기의 펜(스타일 · 두께 · 색) — 테두리 메뉴가 이 펜으로 긋는다. 이 창에서만 기억한다
//   StyleTile          표 스타일 미리 보기 한 칸 — tableStyle.ts 규칙을 작은 5×4 표로
//   TableDesignTab     표 스타일 옵션 · 표 스타일(갤러리 · 음영 · 테두리 · 효과) · 테두리 그리기(펜 · 표 그리기 · 지우개: rt.js tdraw)
//   setTblGrid         눈금선 보기 — 이 PC 에 기억하고(grid.ts) 열린 쪽 창들에 알린다
//   TableLayoutTab     표(선택 · 눈금선 보기) · 행 및 열 · 병합(셀 병합 · 셀 분할) · 셀 크기 · 맞춤(텍스트 방향 · 셀 여백) · 표 크기
import { useState } from "react";
import { create } from "zustand";
import { tell } from "../lib/frames";
import { useGrid } from "../lib/grid";
import type { Key } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { CM, DEFAULT_OPTS, TBL_COLORS, TBL_DIRS, TBL_KINDS, TBL_OPTS, TBL_PADS, type TblColor, type TblDir, type TblKind, type TblOpt, type TblPad, tblCellStyle, tblRules } from "../lib/tableStyle";
import { openMenu } from "./ContextMenu";
import { Big, Col, ColorPop, type Ctx, Field, Grp, hold, Icon, Line, Pop } from "./Ribbon";

/** 펜 — PowerPoint 「테두리 그리기」의 펜 스타일 · 두께 · 색. 테두리 메뉴의 선이 이것이다 */
const usePen = create<{ style: "solid" | "dashed" | "dotted"; w: number; color: string; set: (p: Partial<{ style: "solid" | "dashed" | "dotted"; w: number; color: string }>) => void }>()((set) => ({
	style: "solid", w: 1, color: "var(--ink, #1a1a1a)", set: (p) => set(p),
}));
/** 펜 두께 (pt) — PowerPoint 목록. 쪽 1px = 0.75pt */
const PEN_PT = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];
/** 슬라이드 창에 보낼 펜 — 두께는 쪽 px */
const penPx = (p: { style: string; w: number; color: string }) => ({ w: p.w / 0.75, style: p.style, color: p.color });

/** 눈금선 보기 — 보는 사람의 취향이라 이 PC 에 기억한다(grid.ts). 쪽 창은 다시 읽힐 때 mode 로도 받는다 (Workspace.tsx) */
export function setTblGrid(on: boolean) {
	useGrid.getState().set({ tblGrid: on });
	for (const w of useDeck.getState().frames) tell(w, { t: "tblGrid", on });
}
const BORDERS: [string, Key, string][] = [
	["bottom", "bd_bottom", "M2.5 13.5h11"], ["top", "bd_top", "M2.5 2.5h11"], ["left", "bd_left", "M2.5 2.5v11"], ["right", "bd_right", "M13.5 2.5v11"],
	["none", "bd_none", "M2.5 2.5h11v11h-11z"], ["all", "bd_all", "M2.5 2.5h11v11h-11zM2.5 8h11M8 2.5v11"], ["outside", "bd_outside", "M2.5 2.5h11v11h-11z"],
	["inside", "bd_inside", "M2.5 8h11M8 2.5v11"], ["insideH", "bd_insideH", "M2.5 8h11"], ["insideV", "bd_insideV", "M8 2.5v11"],
];
const cm = (px: number) => (Math.round(px * (2.54 / 96) * 100) / 100).toFixed(2);
const pxOf = (text: string) => { const v = parseFloat(text.replace(",", ".")); return v > 0 && v < 100 ? v * CM : null; };

/** 표 스타일 미리 보기 — 테마 변수를 판에 깔고(var(--accent) 가 덱 색이 되게) 규칙을 작은 칸에 그대로 */
function StyleTile({ id, opts, vars, on, title, onPick }: { id: string; opts: TblOpt[]; vars: Record<string, string>; on: boolean; title: string; onPick: () => void }) {
	const rules = tblRules(id);
	if (!rules) return null;
	const rows = 5, cols = 4;
	return (
		<button className={"tbl-tile" + (on ? " on" : "")} role="option" aria-selected={on} title={title} onMouseDown={hold} onClick={onPick} style={vars as React.CSSProperties}>
			{Array.from({ length: rows }, (_, r) => (
				<span key={r} className="tr">
					{Array.from({ length: cols }, (_, c) => {
						const st = tblCellStyle(rules, opts, { r, c, r2: r, c2: c, rows, cols });
						// 미리 보기는 칠과 선만 — 글자 굵기 · 색은 그리지 않는다
						return <span key={c} className="td" style={{ background: st.background, borderTop: st["border-top"] ?? st.border, borderBottom: st["border-bottom"] ?? st.border, borderLeft: st.border, borderRight: st.border }} />;
					})}
				</span>
			))}
		</button>
	);
}

const kindKey = (k: TblKind) => `tk_${k}` as Key;
const styleTitle = (t: Ctx["t"], id: string) => {
	const [k, c] = id.split(":") as [TblKind, TblColor];
	return k === "none" ? t(kindKey(k)) : `${t(kindKey(k))} - ${t("tcAccent").replace("{n}", String(TBL_COLORS.indexOf(c) + 1))}`;
};

export function TableDesignTab({ t, info, send, vars }: Ctx) {
	const tb = info?.tbl;
	const cell = !!tb?.cell;
	const opts = (tb?.opts ?? DEFAULT_OPTS) as TblOpt[];
	const pen = usePen();
	// 스타일을 입히면 규칙을 함께 보낸다 — 슬라이드 창은 규칙을 모른다 (규칙은 tableStyle.ts 한 곳)
	const applyStyle = (id: string, o = opts) => send("tbl", { style: { id, rules: tblRules(id) }, opts: o });
	const toggle = (k: TblOpt) => {
		const o = opts.includes(k) ? opts.filter((x) => x !== k) : [...opts, k];
		if (tb?.style && tblRules(tb.style)) applyStyle(tb.style, o);
		else send("tbl", { opts: o });
	};
	const quick = TBL_COLORS.map((c) => `medium2:${c}`);
	const border = (which: string) => send("tbl", { borders: { which, ...penPx(pen) } });
	// 표 그리기 · 지우개 — 누르면 들고, 들고 있을 때 다시 누르면 놓는다 (Esc · 표 밖을 눌러도 놓는다)
	const draw = (kind: "draw" | "erase") => send("tblDraw", tb?.draw === kind ? null : { kind, pen: penPx(pen) });
	// 펜 스타일 · 두께 · 색을 고르면 표 그리기를 든다 — PowerPoint 와 같다. 표를 고르지 않았으면 펜만 바꾼다
	const setPen = (p: Partial<{ style: "solid" | "dashed" | "dotted"; w: number; color: string }>) => {
		pen.set(p);
		if (tb) send("tblDraw", { kind: "draw", pen: penPx({ ...pen, ...p }) });
	};
	return (
		<>
			<Grp label={t("rbTblStyleOpts")}>
				<Col>
					{TBL_OPTS.slice(0, 3).map((k) => <label key={k} className="rb-check"><input type="checkbox" checked={opts.includes(k)} disabled={!tb} onChange={() => toggle(k)} />{t(`opt_${k}` as Key)}</label>)}
				</Col>
				<Col>
					{TBL_OPTS.slice(3).map((k) => <label key={k} className="rb-check"><input type="checkbox" checked={opts.includes(k)} disabled={!tb} onChange={() => toggle(k)} />{t(`opt_${k}` as Key)}</label>)}
				</Col>
			</Grp>
			<Grp label={t("rbTblStyles")}>
				<span className="tbl-tiles" role="listbox" aria-label={t("rbTblStyles")}>
					{quick.map((id) => <StyleTile key={id} id={id} opts={opts} vars={vars} on={tb?.style === id} title={styleTitle(t, id)} onPick={() => applyStyle(id)} />)}
				</span>
				<Pop label={t("rbTblMore")} disabled={!tb} icon={<Icon d="M4 6l4 4 4-4" />} className="tbl-more">
					{(close) => (
						<div className="tbl-gallery">
							{TBL_KINDS.map((k) => (
								<section key={k}>
									<h4>{t(kindKey(k))}</h4>
									<div className="tbl-tiles">
										{(k === "none" ? ["none"] : TBL_COLORS.map((c) => `${k}:${c}`)).map((id) => (
											<StyleTile key={id} id={id} opts={opts} vars={vars} on={tb?.style === id} title={styleTitle(t, id)} onPick={() => { applyStyle(id); close(); }} />
										))}
									</div>
								</section>
							))}
						</div>
					)}
				</Pop>
				<Col>
					<ColorPop label={t("rbShading")} current={null} disabled={!cell} vars={vars} onPick={(v) => send("tbl", { shade: v })} onNone={() => send("tbl", { shade: "" })}>
						<Icon d="M3 9l5-5 5 5-5 5zM12.5 11.5c0 1 .7 1.5 1 1.5" /><span className="rb-bigtext">{t("rbShading")}</span>
					</ColorPop>
					<button className="wide" disabled={!cell} onMouseDown={hold} title={t("rbTblBorder")}
						onClick={(e) => openMenu(e, BORDERS.map(([w, k]) => ({ label: t(k), run: () => border(w) })))}>
						<Icon d="M2.5 2.5h11v11h-11zM2.5 8h11M8 2.5v11" />{t("rbTblBorder")}
					</button>
					<button className="wide" disabled={!tb} aria-pressed={!!tb?.shadow} onMouseDown={hold} onClick={() => send("tbl", { shadow: !tb?.shadow })} title={t("rbTblShadow")}>
						<Icon><rect x="2.5" y="2.5" width="9" height="9" rx="1" /><path d="M13.5 5v8.5H5" /></Icon>{t("rbTblShadow")}
					</button>
				</Col>
			</Grp>
			<Grp label={t("rbDrawBorders")}>
				<Col>
					<button className="wide" onMouseDown={hold} title={t("rbPenStyle")}
						onClick={(e) => openMenu(e, ([["solid", "rbSolid"], ["dashed", "rbDashed"], ["dotted", "rbDotted"]] as const).map(([v, k]) => ({ label: t(k), checked: pen.style === v, run: () => setPen({ style: v }) })))}>
						<svg width="34" height="10" aria-hidden><line x1="1" y1="5" x2="33" y2="5" stroke="currentColor" strokeWidth="1.5" strokeDasharray={pen.style === "dashed" ? "5 3" : pen.style === "dotted" ? "1.5 2" : undefined} /></svg>{t("rbPenStyle")}
					</button>
					<button className="wide" onMouseDown={hold} title={t("rbPenWeight")}
						onClick={(e) => openMenu(e, PEN_PT.map((v) => ({ label: `${v}pt`, checked: pen.w === v, run: () => setPen({ w: v }) })))}>
						<span className="mono">{pen.w}pt</span>{t("rbPenWeight")}
					</button>
					<ColorPop label={t("rbPenColor")} current={null} disabled={false} vars={vars} onPick={(v) => setPen({ color: v })}>
						<Icon d="M3 13l2-5 6-6 3 3-6 6zM3 13l5-2" /><span className="rb-bigtext">{t("rbPenColor")}</span>
					</ColorPop>
				</Col>
				<Big icon={<Icon d="M2.5 2.5h11v11h-11zM2.5 8h5M8 2.5v4M9 13.5l1-3 4.5-4.5 2 2L12 12.5z" />} label={t("rbDrawTable")} title={t("rbDrawTableHint")} disabled={!tb} pressed={tb?.draw === "draw"} onClick={() => draw("draw")} />
				<Big icon={<Icon d="M3 11.5l6.5-6.5 4.5 4.5-4 4H6.5zM6.5 13.5h7.5M6 8.5l4.5 4.5" />} label={t("rbTblEraser")} title={t("rbTblEraserHint")} disabled={!tb} pressed={tb?.draw === "erase"} onClick={() => draw("erase")} />
			</Grp>
		</>
	);
}

/** 셀 분할 — 행 수 · 열 수 (PowerPoint 「셀 분할」 창) */
function SplitPop({ t, disabled, send }: Pick<Ctx, "t" | "send"> & { disabled: boolean }) {
	const [rc, setRc] = useState({ r: 1, c: 2 });
	return (
		<Pop label={t("rbSplit")} big={t("rbSplit")} disabled={disabled} icon={<Icon d="M2.5 4.5h11v7h-11zM8 4.5v7" />}>
			{(close) => (
				<div className="rb-form">
					<label>{t("rbSplitCols")}<input type="number" min={1} max={20} value={rc.c} onChange={(e) => setRc({ ...rc, c: +e.target.value })} /></label>
					<label>{t("rbSplitRows")}<input type="number" min={1} max={20} value={rc.r} onChange={(e) => setRc({ ...rc, r: +e.target.value })} /></label>
					<button className="send" onClick={() => { send("tbl", { split: rc }); close(); }}>{t("rbOk")}</button>
				</div>
			)}
		</Pop>
	);
}

/** 사용자 지정 여백 — 위 · 아래 · 왼쪽 · 오른쪽 (cm) */
function PadPop({ t, pad, disabled, send }: Pick<Ctx, "t" | "send"> & { pad: number[]; disabled: boolean }) {
	const [v, setV] = useState<string[]>([]);
	const cur = v.length ? v : pad.map(cm);
	const ok = () => send("tbl", { pad: cur.map((x) => (parseFloat(x.replace(",", ".")) || 0) * CM) });
	const names: Key[] = ["padTop", "padRight", "padBottom", "padLeft"];
	return (
		<Pop label={t("pad_custom")} disabled={disabled} icon={<Icon d="M2.5 2.5h11v11h-11zM5 5h6v6H5z" />} wide={t("pad_custom")}>
			{(close) => (
				<div className="rb-form">
					{names.map((k, i) => (
						<label key={k}>{t(k)}<input value={cur[i]} onChange={(e) => { const n = [...cur]; n[i] = e.target.value; setV(n); }} /><span className="unit">cm</span></label>
					))}
					<button className="send" onClick={() => { ok(); setV([]); close(); }}>{t("rbOk")}</button>
				</div>
			)}
		</Pop>
	);
}

// 텍스트 방향 — 표 칸과 글상자 · 도형(Ribbon TextDirBtn)이 같은 넷 · 같은 그림을 쓴다
export const TEXT_DIRS: [TblDir, Key, string][] = [
	["horz", "td_horz", "M3 5h10M3 8h10M3 11h6"], ["vert", "td_vert", "M11 3v10M8 3v10M5 3v6"],
	["vert270", "td_vert270", "M5 13V3M8 13V3M11 13V7"], ["stack", "td_stack", "M8 3v2M8 7v2M8 11v2"],
];

export function TableLayoutTab({ t, info, send }: Ctx) {
	const tb = info?.tbl;
	const gridOn = useGrid((s) => s.tblGrid);
	const c = tb?.cell;
	const cell = !!c;
	const [lock, setLock] = useState(false);
	const b = (how: string, k: Key, d: string) => (
		<button className="wide" disabled={!cell} onMouseDown={hold} onClick={() => send("tbl", how)} title={t(k)}><Icon d={d} />{t(k)}</button>
	);
	const size = (k: "w" | "h", text: string) => {
		const v = pxOf(text);
		if (!v || !tb) return;
		const ratio = tb.h / tb.w;
		send("tbl", { size: k === "w" ? { w: v, ...(lock ? { h: v * ratio } : {}) } : { h: v, ...(lock ? { w: v / ratio } : {}) } });
	};
	const SCOPES: [string, Key][] = [["cell", "sel_cell"], ["col", "sel_col"], ["row", "sel_row"], ["table", "sel_table"]];
	return (
		<>
			<Grp label={t("rbTable")}>
				<Big icon={<Icon d="M2.5 2.5h11v11h-11zM2.5 8h11M8 2.5v11M3 3l4 4" />} label={t("rbSelect")} disabled={!tb}
					menu={(e) => openMenu(e, SCOPES.map(([v, k]) => ({ label: t(k), checked: tb?.scope === v, disabled: v !== "table" && !cell, run: () => send("tbl", { select: v }) })))} />
				{/* 눈금선 보기 — 테두리가 없는 칸 경계를 편집 화면에만 점선으로. 쇼 · 내보내기 · 인쇄에는 나오지 않는다 (2026.12.02) */}
				<Big icon={<Icon><path d="M2.5 2.5h11v11h-11zM2.5 8h11M8 2.5v11" strokeDasharray="1.6 1.4" /></Icon>} label={t("rbTblGridlines")} title={t("rbTblGridlinesHint")} pressed={gridOn} onClick={() => setTblGrid(!gridOn)} />
			</Grp>
			<Grp label={t("rbRowsCols")}>
				<Big icon={<Icon d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9" />} label={t("rbDelete")} disabled={!tb}
					menu={(e) => openMenu(e, [
						{ label: t("rbColDel"), disabled: !cell, run: () => send("tbl", "colDel") },
						{ label: t("rbRowDel"), disabled: !cell, run: () => send("tbl", "rowDel") },
						{ label: t("rbTableDel"), run: () => send("tbl", "del") },
					])} />
				<Col>
					{b("rowAbove", "rbRowAbove", "M2.5 8.5h11v5h-11zM8 2v4.5M6 4.5h4")}
					{b("rowBelow", "rbRowBelow", "M2.5 2.5h11v5h-11zM8 9.5V14M6 11.5h4")}
				</Col>
				<Col>
					{b("colLeft", "rbColLeft", "M8.5 2.5h5v11h-5zM2 8h4.5M4.25 6v4")}
					{b("colRight", "rbColRight", "M2.5 2.5h5v11h-5zM9.5 8H14M11.75 6v4")}
				</Col>
			</Grp>
			<Grp label={t("rbMerge")}>
				<Col>
					{b("mergeRight", "rbMergeRight", "M2.5 4.5h11v7h-11zM6 8h4M8.5 6.5L10 8l-1.5 1.5")}
					{b("mergeDown", "rbMergeDown", "M4.5 2.5h7v11h-7zM8 6v4M6.5 8.5L8 10l1.5-1.5")}
				</Col>
				{/* 합친 칸이면 PowerPoint 처럼 원래 칸으로 나누고, 아니면 행 · 열 수를 묻는다 */}
				{c?.merged
					? <Big icon={<Icon d="M2.5 4.5h11v7h-11zM8 4.5v7" />} label={t("rbSplit")} onClick={() => send("tbl", "split")} />
					: <SplitPop t={t} send={send} disabled={!cell} />}
			</Grp>
			<Grp label={t("rbCellSize")} stack>
				<Line>
					<label className="rb-dim" title={t("rbHeight")}><Icon d="M8 2.5v11M5.5 4.5L8 2l2.5 2.5M5.5 11.5L8 14l2.5-2.5" /><Field value={c ? cm(c.rowH) : ""} commit={(x) => { const v = pxOf(x); if (v) send("tbl", { rowH: v }); }} label={t("rbHeight")} disabled={!cell} mono /><span className="unit">cm</span></label>
					<button className="wide" disabled={!tb} onMouseDown={hold} onClick={() => send("tbl", { distRows: true })} title={t("rbDistRows")}><Icon d="M2.5 3h11M2.5 8h11M2.5 13h11" />{t("rbDistRows")}</button>
				</Line>
				<Line>
					<label className="rb-dim" title={t("rbWidth")}><Icon d="M2.5 8h11M4.5 5.5L2 8l2.5 2.5M11.5 5.5L14 8l-2.5 2.5" /><Field value={c ? cm(c.colW) : ""} commit={(x) => { const v = pxOf(x); if (v) send("tbl", { colW: v }); }} label={t("rbWidth")} disabled={!cell} mono /><span className="unit">cm</span></label>
					<button className="wide" disabled={!tb} onMouseDown={hold} onClick={() => send("tbl", { distCols: true })} title={t("rbDistCols")}><Icon d="M3 2.5v11M8 2.5v11M13 2.5v11" />{t("rbDistCols")}</button>
				</Line>
			</Grp>
			<Grp label={t("rbAlign")} stack>
				<Line>
					{([["left", "rbLeft", "M2.5 4h11M2.5 7h7M2.5 10h11M2.5 13h7"], ["center", "rbCenter", "M2.5 4h11M4.5 7h7M2.5 10h11M4.5 13h7"], ["right", "rbRight", "M2.5 4h11M6.5 7h7M2.5 10h11M6.5 13h7"]] as const).map(([v, k, d]) => (
						<button key={v} disabled={!cell} aria-pressed={c?.align === v} onMouseDown={hold} onClick={() => send("tbl", { align: v })} title={t(k)} aria-label={t(k)}><Icon d={d} /></button>
					))}
					<button className="wide" disabled={!cell} onMouseDown={hold} title={t("rbTextDir")}
						onClick={(e) => openMenu(e, TEXT_DIRS.map(([v, k]) => ({ label: t(k), checked: c?.dir === v, run: () => send("tbl", { dir: TBL_DIRS[v].css }) })))}>
						<Icon d={TEXT_DIRS.find(([v]) => v === (c?.dir ?? "horz"))![2]} />{t("rbTextDir")}
					</button>
				</Line>
				<Line>
					{([["top", "rbTop", "M2.5 2.5h11M5 6h6M5 9h6"], ["middle", "rbMiddle", "M5 5h6M2.5 8h11M5 11h6"], ["bottom", "rbBottom", "M5 7h6M5 10h6M2.5 13.5h11"]] as const).map(([v, k, d]) => (
						<button key={v} disabled={!cell} aria-pressed={c?.valign === v} onMouseDown={hold} onClick={() => send("tbl", { valign: v })} title={t(k)} aria-label={t(k)}><Icon d={d} /></button>
					))}
					<button className="wide" disabled={!cell} onMouseDown={hold} title={t("rbCellMargins")}
						onClick={(e) => openMenu(e, (Object.keys(TBL_PADS) as TblPad[]).map((k) => ({ label: t(`pad_${k}` as Key), checked: !!c && TBL_PADS[k].every((x, i) => Math.abs(x - c.pad[i]) < 0.6), run: () => send("tbl", { pad: [...TBL_PADS[k]] }) })))}>
						<Icon d="M2.5 2.5h11v11h-11zM5 5h6v6H5z" />{t("rbCellMargins")}
					</button>
					<PadPop t={t} send={send} pad={c?.pad ?? [...TBL_PADS.normal]} disabled={!cell} />
				</Line>
			</Grp>
			<Grp label={t("rbTblSize")} stack>
				<Line>
					<label className="rb-dim" title={t("rbHeight")}><Icon d="M8 2.5v11M5.5 4.5L8 2l2.5 2.5M5.5 11.5L8 14l2.5-2.5" /><Field value={tb ? cm(tb.h) : ""} commit={(x) => size("h", x)} label={t("rbHeight")} disabled={!tb} mono /><span className="unit">cm</span></label>
				</Line>
				<Line>
					<label className="rb-dim" title={t("rbWidth")}><Icon d="M2.5 8h11M4.5 5.5L2 8l2.5 2.5M11.5 5.5L14 8l-2.5 2.5" /><Field value={tb ? cm(tb.w) : ""} commit={(x) => size("w", x)} label={t("rbWidth")} disabled={!tb} mono /><span className="unit">cm</span></label>
					<label className="rb-check" title={t("rbLockRatio")}><input type="checkbox" checked={lock} disabled={!tb} onChange={(e) => setLock(e.target.checked)} />{t("rbLockRatio")}</label>
				</Line>
			</Grp>
		</>
	);
}

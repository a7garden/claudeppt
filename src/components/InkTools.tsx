// 리본 「그리기」의 잉크 도구 · 「삽입 › 아이콘」 (2026.12.01)
//
// 목차
//   InkGroups   그리기 도구(선택 · 올가미 선택 · 지우개 · 펜 · 연필 · 형광펜) · 변환(잉크를 도형으로 · 잉크를 수식으로). 펜 · 연필 · 형광펜은 누르면 쥐고, ▾ 로 색 · 두께
//               지우개는 누르면 마지막에 고른 지우개를 쥐고, ▾ 로 획 지우개 · 점 지우개를 고른다 (2026.12.02)
//   IconPop     아이콘 고르기 — 찾기 칸 · 묶음별 격자. 아이콘 자료(icons.ts, 약 130KB)는 처음 열 때 읽는다 (시작 청크를 가볍게)
//
// 2026.12.01 : 「그리기」의 도구는 Claude 에게 가리키는 의견 표시뿐이었다(쪽에 남지 않는다). PowerPoint 의 그리기 탭은 쪽에 남는 잉크다 —
//              잉크 도구를 앞에 두고, 의견 표시는 따로 「Claude 의견 표시」 묶음으로 남긴다 (둘을 섞으면 무엇이 쪽에 남는지 헷갈린다)
import { useEffect, useMemo, useState } from "react";
import { tell } from "../lib/frames";
import { type Key } from "../lib/i18n";
import { HL_COLORS, HL_WIDTHS, type InkKind, type InkTool, PEN_COLORS, PEN_WIDTHS, useInk } from "../lib/slideInk";
import { useDeck } from "../lib/store";
import { Big, type Ctx, Grp, hold, Icon, Pop } from "./Ribbon";

/** 잉크 도구를 쥔다 — 슬라이드 창이 편집 모드여야 받으므로 고르기 도구로 먼저 돌린다. 같은 것을 다시 누르면 내려놓는다 */
function choose(k: InkTool | null) {
	const ink = useInk.getState();
	if (useDeck.getState().tool !== "select") useDeck.getState().setTool("select");
	ink.setTool(k && ink.tool === k ? null : k);
}

const PEN_ICON: Record<InkKind, string> = {
	pen: "M3 13l1-3.5 7-7 2.5 2.5-7 7zM10 4l2.5 2.5",
	pencil: "M3 13l.8-3 6.7-6.7 2.2 2.2L6 12.2zM9.5 4.3l2.2 2.2M3.8 10l2.2 2.2",
	highlighter: "M4 13.5h3l6-6-3-3-6 6zM9 5.5l3 3M2.5 13.5h3",
};
/** 펜 · 연필 · 형광펜 단추 — 위는 쥐기, 아래 ▾ 는 색 · 두께 */
function PenPop({ t, k }: Pick<Ctx, "t"> & { k: InkKind }) {
	const pen = useInk((s) => s[k]);
	const on = useInk((s) => s.tool === k);
	const setPen = useInk((s) => s.setPen);
	const hl = k === "highlighter";
	const colors = hl ? HL_COLORS : PEN_COLORS, widths = hl ? HL_WIDTHS : PEN_WIDTHS;
	const label = t(k === "pen" ? "rbInkPen" : k === "pencil" ? "rbInkPencil" : "rbInkHl");
	return (
		<span className={"rb-ink" + (on ? " on" : "")}>
			<Pop label={`${label} · ${t("rbInkOpts")}`} big={label} split={() => choose(k)} className="rb-ink-menu"
				icon={<Icon><path d={PEN_ICON[k]} /><path d="M2.5 15h11" stroke={pen.color} strokeWidth={hl ? 3 : 2} strokeOpacity={hl ? 0.6 : 1} strokeDasharray={k === "pencil" ? "1.5 1" : undefined} /></Icon>}>
				{(close) => (
					<>
						<h4>{t("rbInkColor")}</h4>
						<div className="rb-ink-colors">
							{colors.map((c) => (
								<button key={c} onMouseDown={hold} aria-pressed={pen.color === c} title={c} style={{ background: c }}
									onClick={() => { setPen(k, { color: c }); if (useInk.getState().tool !== k) choose(k); close(); }} />
							))}
						</div>
						<h4>{t("rbInkWidth")}</h4>
						<div className="rb-ink-widths">
							{widths.map((w) => (
								<button key={w} onMouseDown={hold} aria-pressed={pen.width === w} title={`${Math.round((w / 3.78) * 100) / 100} mm`}
									onClick={() => { setPen(k, { width: w }); if (useInk.getState().tool !== k) choose(k); close(); }}>
									<i style={{ height: Math.min(w, 16), background: pen.color, opacity: hl ? 0.6 : k === "pencil" ? 0.8 : 1 }} />
								</button>
							))}
						</div>
					</>
				)}
			</Pop>
		</span>
	);
}

/** 지우개 단추 — 위는 마지막에 고른 지우개를 쥐고, 아래 ▾ 는 획 지우개 · 점 지우개 (PowerPoint 「지우개」 갈래) */
function EraserPop({ t }: Pick<Ctx, "t">) {
	const tool = useInk((s) => s.tool);
	const kind = useInk((s) => s.eraser);
	const on = tool === "eraser" || tool === "pointEraser";
	const kinds: ["eraser" | "pointEraser", Key, Key][] = [["eraser", "rbEraserStroke", "rbEraserHint"], ["pointEraser", "rbEraserPoint", "rbEraserPointHint"]];
	return (
		<span className={"rb-ink" + (on ? " on" : "")}>
			<Pop label={t("rbEraserKinds")} big={t("rbEraser")} split={() => choose(kind)} className="rb-ink-menu rb-erasers"
				icon={<Icon><path d="M6 13.5l-3-3 7-7 4 4-5.5 5.5H13.5" /><path d="M5.5 8l3.5 3.5" />{kind === "pointEraser" && <circle cx="13" cy="3" r="1.3" />}</Icon>}>
				{(close) => kinds.map(([k, name, hint]) => (
					<button key={k} onMouseDown={hold} aria-pressed={kind === k} title={t(hint)} onClick={() => { if (useInk.getState().tool !== k) choose(k); close(); }}>{t(name)}</button>
				))}
			</Pop>
		</span>
	);
}

export function InkGroups({ t, info, win }: Ctx) {
	const tool = useInk((s) => s.tool);
	const shapes = useInk((s) => s.shapes);
	const setShapes = useInk((s) => s.setShapes);
	const deckTool = useDeck((s) => s.tool);
	return (
		<>
			<Grp label={t("rbInkTools")}>
				<Big icon={<Icon d="M3.5 2.5l9 5-4 1.2-1.6 4.3z" />} label={t("toolSelect")} title={`${t("toolSelect")} (Esc)`} pressed={!tool && deckTool === "select"} onClick={() => choose(null)} />
				<Big icon={<Icon><path d="M4 9.5C2 7 4 3 8 3s6 2.5 5 5-5 3-7 2" strokeDasharray="2 1.5" /><path d="M6 10l-1.5 4" /></Icon>} label={t("rbLasso")} title={t("rbLassoHint")} pressed={tool === "lasso"} onClick={() => choose("lasso")} />
				<EraserPop t={t} />
				<PenPop t={t} k="pen" />
				<PenPop t={t} k="pencil" />
				<PenPop t={t} k="highlighter" />
			</Grp>
			<Grp label={t("rbConvert")}>
				<Big icon={<Icon><path d="M2.5 11c1.5-4 3-6 4.5-6" /><rect x="9" y="3" width="5" height="5" rx=".5" /><circle cx="11.5" cy="12" r="2.2" /></Icon>} label={t("rbInkToShape")} title={t("rbInkToShapeHint")}
					pressed={shapes} onClick={() => setShapes(!shapes)} />
				{/* 고른 잉크를 그림으로 Claude 에게 읽혀 수식으로 바꾼다 — 고른 것에 잉크가 있어야 선다 (InkMath.tsx) */}
				<Big icon={<Icon><path d="M2.5 10c1-3 2-4 3-1.5S8 11 9 7" /><path d="M10.5 4.5h4M12.5 2.5v4M10.5 11h4M10.5 13h4" /></Icon>} label={t("rbInkToMath")} title={t(info?.inks ? "rbInkToMathHint" : "rbInkToMathPick")}
					disabled={!info?.inks} onClick={() => tell(win.current, { t: "cmd", cmd: "inkImage" })} />
			</Grp>
		</>
	);
}

type IconRow = [string, string, string, string, string];

/** 「삽입 › 아이콘」 — 고르면 쪽 가운데에 넣는다. 색은 테마 강조색이고, 도형 채우기로 바꾼다 */
export function IconPop({ t, win, onDone }: Pick<Ctx, "t" | "win" | "onDone">) {
	return (
		<Pop label={t("rbIconsHint")} big={t("rbIcons")} className="rb-icons-menu"
			icon={<Icon><circle cx="5" cy="5" r="2.5" /><rect x="9" y="2.5" width="5" height="5" rx="1" /><path d="M5 9l2.5 4.5h-5zM9 11.5h5M11.5 9v5" /></Icon>}>
			{(close) => <IconGrid t={t} pick={(html) => { tell(win.current, { t: "cmd", cmd: "icon", v: html }); close(); onDone(); }} />}
		</Pop>
	);
}

function IconGrid({ t, pick }: Pick<Ctx, "t"> & { pick: (html: string) => void }) {
	const [mod, setMod] = useState<typeof import("../lib/icons") | null>(null);
	const [q, setQ] = useState("");
	useEffect(() => { void import("../lib/icons").then(setMod); }, []);
	const list = useMemo(() => (mod ? mod.findIcons(q.trim()) : []), [mod, q]);
	const groups = useMemo(() => {
		const m = new Map<string, IconRow[]>();
		for (const r of list as IconRow[]) m.set(r[0], [...(m.get(r[0]) || []), r]);
		return [...m];
	}, [list]);
	return (
		<div className="rb-icons">
			<input className="field" autoFocus placeholder={t("rbIconsFind")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("rbIconsFind")} />
			<div className="rb-icons-list">
				{!mod && <span className="rb-empty">…</span>}
				{mod && !list.length && <span className="rb-empty">{t("rbIconsNone")}</span>}
				{groups.map(([g, rows]) => (
					<section key={g}>
						<h4>{g}</h4>
						<div className="rb-icons-grid">
							{rows.map(([, name, ko, , inner]) => (
								<button key={name} title={`${ko.split(" ")[0]} · ${name}`} onMouseDown={hold} onClick={() => pick(mod!.iconSvg(name, inner))}>
									<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: inner }} />
								</button>
							))}
						</div>
					</section>
				))}
			</div>
			<p className="rb-icons-credit">{t("rbIconsCredit" as Key)}</p>
		</div>
	);
}

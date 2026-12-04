// 도형 서식 창: PowerPoint 「도형 서식」 작업 창 · Figma 오른쪽 속성 패널 (2026.12.04).
// 무대 오른쪽에 붙어 고른 개체의 모양 · 채우기 · 선 · 효과 · 크기와 위치를 한 곳에서 바꾼다. 선택 창 · 애니메이션 창과 같은 자리 · 꼴이다.
// 값은 리본과 같은 명령(rt.js cmd)이라 되돌리기 · 여러 개 고르기도 리본과 같다.
// 밀대는 끄는 동안 화면만 바꾸고(cmd live) 손을 뗄 때 한 번 쓴다. 매번 쓰면 되돌리기가 끈 걸음만큼 쌓이고 쪽 그림이 끊긴다
//
// 목차
//   useFmtPane   창 열림 (이 PC 에 기억)
//   Slider       밀대 + 값 칸. 값은 끝(max)에 대한 % 로 보인다
//   FmtPane      모양(조절값 · 모서리 둥글기 · 모양 변경 · 점 편집) · 채우기(색 · 투명도) · 선(색 · 너비 · 대시) · 효과 · 크기 및 위치
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";
import { parseLen } from "../lib/units";
import { cmdTo, type Ctx, DimFields, EditShapePop, EffectsPop, Field, FillPop, hold, OutlinePop, QuickStylePop, type SelInfo, useThemeVars } from "./Ribbon";

const OPEN_KEY = "decko.fmtPane";
export const useFmtPane = create<{ open: boolean; setOpen: (v: boolean) => void }>()((set) => ({
	open: (() => { try { return localStorage.getItem(OPEN_KEY) === "1"; } catch { return false; } })(),
	setOpen: (open) => {
		set({ open });
		try { localStorage.setItem(OPEN_KEY, open ? "1" : "0"); } catch {}
	},
}));

const CM = 2.54 / 96;
const Ico = ({ d }: { d: string }) => <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d={d} /></svg>;

/** 조절점 이름: rt.js ADJ_H 의 손잡이 차례. 모서리 둥글기(radius)는 네모 · 그림 */
const ADJ_NAMES: Record<string, Key[]> = {
	radius: ["fpRadius"],
	triangle: ["fpApex"],
	parallelogram: ["fpSlant"],
	trapezoid: ["fpSlant"],
	hexagon: ["fpCorner"],
	chevron: ["fpPoint"],
	homePlate: ["fpPoint"],
	rightArrow: ["fpShaft", "fpHead"],
	leftArrow: ["fpShaft", "fpHead"],
	upArrow: ["fpShaft", "fpHead"],
	downArrow: ["fpShaft", "fpHead"],
};

/** 밀대 + % 칸. value · max 는 원래 단위(조절값 · px), 보이는 것과 live · commit 이 받는 것은 max 에 대한 %.
 *  끄는 동안 live 를, 손을 떼거나 칸에 치면 commit 을 부른다. 끌다가 처음 값에 놓으면 restore 로 화면만 처음 값으로 돌린다
 *  (끄는 동안 화면에는 반올림한 값이 들어가 있어 그대로 두면 파일 · 내보내기와 어긋난다) */
function Slider({ label, value, max, live, commit, restore, disabled }: {
	label: string; value: number; max: number; live: (p: number) => void; commit: (p: number) => void; restore: () => void; disabled?: boolean;
}) {
	const pct = (v: number) => (max > 0 ? Math.round((v / max) * 100) : 0);
	const [p, setP] = useState(pct(value));
	const dragging = useRef(false);
	// 끄는 중에는 돌아오는 값(sel 알림)으로 밀대를 되돌리지 않는다: 끄는 동안 rt.js 는 원본에 쓰지 않아 옛 값이 온다
	useEffect(() => { if (!dragging.current) setP(pct(value)); }, [value, max]);
	const end = () => {
		if (!dragging.current) return;
		dragging.current = false;
		if (p !== pct(value)) commit(p);
		else restore();
	};
	return (
		<div className="fp-row">
			<span className="fp-lbl">{label}</span>
			<input type="range" min={0} max={100} step={1} value={p} disabled={disabled} aria-label={label}
				onChange={(e) => { dragging.current = true; const v = +e.target.value; setP(v); live(v); }}
				onPointerUp={end} onKeyUp={end} onBlur={end} />
			<span className="fp-num">
				<Field value={String(p)} label={label} disabled={disabled} mono step={1} min={0}
					commit={(x) => { const v = Math.min(100, Math.max(0, Math.round(parseFloat(x.replace(",", "."))))); if (Number.isFinite(v) && v !== pct(value)) commit(v); }} />
				<span className="unit">%</span>
			</span>
		</div>
	);
}

/** 한 묶음: 머리를 눌러 접고 편다 (PowerPoint 서식 창 · Figma 속성 패널과 같다). 접은 것은 이 PC 에 기억 */
const FOLD_KEY = "decko.fmtPane.fold";
function Sect({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
	const [shut, setShut] = useState(() => { try { return (JSON.parse(localStorage.getItem(FOLD_KEY) || "[]") as string[]).includes(id); } catch { return false; } });
	const flip = () => {
		const v = !shut;
		setShut(v);
		try {
			const all = new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || "[]") as string[]);
			if (v) all.add(id); else all.delete(id);
			localStorage.setItem(FOLD_KEY, JSON.stringify([...all]));
		} catch {}
	};
	return (
		<section className={"fp-sect" + (shut ? " shut" : "")}>
			<button className="fp-head" onClick={flip} aria-expanded={!shut}><Ico d="M6 4l4 4-4 4" />{title}</button>
			{!shut && <div className="fp-in">{children}</div>}
		</section>
	);
}

export function FmtPane({ win, info }: { win: React.MutableRefObject<Window | null>; info: SelInfo | null }) {
	const t = useT();
	const setOpen = useFmtPane((s) => s.setOpen);
	const vars = useThemeVars();
	const [mark, setMark] = useState("#FFFF00");
	const send = (cmd: string, v?: unknown) => cmdTo(win, cmd, v);
	/** 끄는 동안: 화면만 (rt.js LIVE) */
	const live = (cmd: string, v: unknown, done?: boolean) => tell(win.current, { t: "cmd", cmd, v, live: true, ...(done ? { done } : {}) });
	const c: Ctx = { t, info, send, vars, mark, setMark, insert: () => {}, placing: null, win, onDone: () => {} };
	// 글상자 안 글을 고치는 중에도 상자 서식은 바꿀 수 있다. 표 · 차트 · 영상 · 수식은 제 탭이 맡는다
	const shape = !!info && !info.tbl && !info.chart && !info.media && !info.cell && info.eq == null;
	const lineW = info?.line ? Math.round(info.line.w * 0.75 * 100) / 100 : 0;
	const cm = (px?: number) => (px == null ? "" : (Math.round(px * CM * 100) / 100).toFixed(2));
	const pos = (k: "x" | "y", text: string) => {
		const v = parseLen(text) ?? NaN, cur = info?.[k];
		if (Number.isFinite(v) && v > -100 && v < 200 && cur != null && Math.abs(v / CM - cur) >= 0.5) send("pos", { [k]: v / CM });
	};
	const adj = info?.adj;
	const names = adj ? ADJ_NAMES[adj.kind] || [] : [];
	return (
		<aside className="anim-pane fmt-pane" aria-label={t("fpTitle")}>
			<div className="ap-head">
				<b>{info?.image ? t("fpPicTitle") : t("fpTitle")}</b>
				<button className="x" onClick={() => setOpen(false)} title={t("close")} aria-label={t("close")}><Ico d="M4 4l8 8M12 4l-8 8" /></button>
			</div>
			{!info && <p className="ap-empty">{t("fpEmpty")}</p>}
			{info && !shape && <p className="ap-empty">{t("fpOther")}</p>}
			{info && shape && (
				<div className="ribbon fp-body">
					{/* 모양: 조절점과 같은 값. 노란 점을 끌어도 되고 여기서 밀어도 된다 */}
					<Sect id="shape" title={t("fpShape")}>
						{adj && adj.a.map((v, i) => (
							// 꼴이 바뀌어도 칸을 새로 만들지 않는다 (key 는 차례만): 칸에 치다 다른 도형을 누르면 칸의 Field 가 친 값을 칸을 연 도형에 입힌다
							<Slider key={i} label={t(names[i] || "fpAdjust")} value={v} max={adj.max[i]}
								live={(p) => live("adj", { i, p })} commit={(p) => send("adj", { i, p })} restore={() => live("adj", { i, v }, true)} />
						))}
						{/* 글을 고치는 동안은 조절값을 보내지 않는다(rt.js adjInfo). 없다고 말하지 않는다 */}
						{!adj && !info.editing && info.count === 1 && !info.arrow && <p className="fp-note">{t("fpNoAdjust")}</p>}
						{!info.image && !info.arrow && (
							<div className="fp-row fp-tools">
								<EditShapePop {...c} />
							</div>
						)}
					</Sect>
					<Sect id="fill" title={t("fpFill")}>
						{!info.arrow && (
							<div className="fp-row">
								<span className="fp-lbl">{t("fpColor")}</span>
								<span className="fp-tools"><FillPop {...c} /><QuickStylePop {...c} /></span>
							</div>
						)}
						<Slider label={t("rbOpacity")} value={100 - info.opacity} max={100}
							live={(p) => live("opacity", 100 - p)} commit={(p) => send("opacity", 100 - p)} restore={() => live("opacity", info.opacity, true)} />
					</Sect>
					<Sect id="line" title={t("fpLine")}>
						<div className="fp-row">
							<span className="fp-lbl">{t("fpColor")}</span>
							<span className="fp-tools">
								<OutlinePop {...c} />
								{!info.arrow && <button className="fp-btn" aria-pressed={!info.line} onMouseDown={hold} onClick={() => send("line", { none: true })}>{t("rbNone")}</button>}
							</span>
						</div>
						<div className="fp-row">
							<span className="fp-lbl">{t("fpWidth")}</span>
							<span className="fp-num">
								<Field value={info.line || info.arrow ? String(lineW) : ""} placeholder="0" label={t("fpWidth")} mono step={0.25} min={0}
									commit={(x) => { const pt = parseFloat(x.replace(",", ".")); if (Number.isFinite(pt) && pt > 0 && Math.abs(pt - lineW) > 0.01) send("line", { width: Math.round((pt / 0.75) * 100) / 100 }); }} />
								<span className="unit">pt</span>
							</span>
						</div>
						<div className="fp-row">
							<span className="fp-lbl">{t("rbDash")}</span>
							<span className="fp-seg" role="group" aria-label={t("rbDash")}>
								{([["solid", "rbSolid"], ["dashed", "rbDashed"], ["dotted", "rbDotted"]] as const).map(([v, k]) => (
									<button key={v} aria-pressed={(!!info.line || info.arrow) && (info.dash || "solid") === v} onMouseDown={hold} onClick={() => send("line", { dash: v })} title={t(k)} aria-label={t(k)}>
										<span style={{ borderTopStyle: v }} />
									</button>
								))}
							</span>
						</div>
					</Sect>
					<Sect id="fx" title={t("fpEffects")}>
						<div className="fp-row">
							<span className="fp-lbl">{t("rbShadow")}</span>
							<span className="fp-tools">
								<button className="fp-btn" role="switch" aria-checked={info.shadow} onMouseDown={hold} onClick={() => send("shadow", !info.shadow)}>{info.shadow ? t("fpOn") : t("fpOff")}</button>
								<EffectsPop {...c} />
							</span>
						</div>
					</Sect>
					<Sect id="size" title={t("fpSizePos")}>
						<div className="fp-grid">
							<DimFields t={t} info={info} send={send} />
							{(["x", "y"] as const).map((k) => (
								<label key={k} className="rb-dim" title={t(k === "x" ? "rbPosX" : "rbPosY")}>
									<span aria-hidden>{k === "x" ? "X" : "Y"}</span>
									<Field value={cm(info[k])} commit={(v) => pos(k, v)} label={t(k === "x" ? "rbPosX" : "rbPosY")} disabled={!info.box} mono step={0.1} />
									<span className="unit">cm</span>
								</label>
							))}
							<label className="rb-dim" title={t("rbAngle")}>
								<span aria-hidden>⟳</span>
								<Field value={String(info.rot)} label={t("rbAngle")} disabled={!info.turn} mono step={1}
									commit={(text) => { const v = parseFloat(text.replace(",", ".")); if (Number.isFinite(v) && Math.round(((v % 360) + 360) % 360) !== info.rot) send("rotateTo", Math.round(v * 10) / 10); }} />
								<span className="unit">°</span>
							</label>
						</div>
					</Sect>
				</div>
			)}
		</aside>
	);
}

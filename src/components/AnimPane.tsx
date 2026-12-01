// 애니메이션 창 — PowerPoint 「애니메이션 › 고급 애니메이션 › 애니메이션 창」 (2026.12.01).
// 무대 오른쪽에 붙어 지금 쪽의 효과를 차례대로 늘어놓는다. 목록은 슬라이드 창(rt.js postAnimList)이 편집 모드에서 바뀔 때마다 알려 준다.
//
// 목차
//   useAnimPane   창 열림(이 PC 에 기억) · 지금 쪽의 효과 목록
//   AnimPane      줄마다 차례 번호 · 시작 그림 · 효과 갈래 색 · 효과 이름 · 개체 이름.
//                 누르면 그 개체와 효과를 고른다 · 끌어 놓으면 차례를 옮긴다 · 「재생」은 고른 효과부터 · 줄의 ✕ 는 그 효과를 없앤다
import { useState } from "react";
import { create } from "zustand";
import { animClass, type AnimBy, type AnimKind, type AnimStart } from "../lib/deck";
import { tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";

export interface AnimRow { path: number[]; slot: number; kind: AnimKind; start: AnimStart; by: AnimBy; no: number; label: string; on: boolean }

const OPEN_KEY = "claudeppt.animPane";
export const useAnimPane = create<{ open: boolean; list: AnimRow[]; setOpen: (v: boolean) => void }>()((set) => ({
	open: (() => { try { return localStorage.getItem(OPEN_KEY) === "1"; } catch { return false; } })(),
	list: [],
	setOpen: (open) => {
		set({ open });
		try { localStorage.setItem(OPEN_KEY, open ? "1" : "0"); } catch {}
	},
}));

const Ico = ({ d }: { d: string }) => <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d={d} /></svg>;
/** 시작 그림 — PowerPoint 창처럼 클릭할 때는 마우스, 다음에는 시계, 함께는 비운다 */
const START_ICON: Record<AnimStart, string> = { click: "M8 2.5v4M5 4.5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z", after: "M8 4.5V8l2.5 1.5M13.5 8a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z", with: "" };

export function AnimPane({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const list = useAnimPane((s) => s.list);
	const setOpen = useAnimPane((s) => s.setOpen);
	const [drag, setDrag] = useState<number | null>(null);
	const [over, setOver] = useState<number | null>(null);
	const on = list.find((r) => r.on);
	const at = (r: AnimRow) => ({ path: r.path, slot: r.slot });
	const pick = (r: AnimRow) => tell(win.current, { t: "animPick", ...at(r) });
	const drop = (to: number) => {
		if (drag != null && drag !== to) tell(win.current, { t: "cmd", cmd: "anim", v: { at: at(list[drag]), moveTo: to } });
		setDrag(null);
		setOver(null);
	};
	return (
		<aside className="anim-pane" aria-label={t("rbAnimPane")}>
			<div className="ap-head">
				<b>{t("rbAnimPane")}</b>
				<button onClick={() => tell(win.current, { t: "animPreview", from: on ? at(on) : undefined })} disabled={!list.length} title={on ? t("apPlayFrom") : t("apPlayAll")}>
					<Ico d="M5 3.5l7 4.5-7 4.5z" />{on ? t("apPlayFrom") : t("apPlayAll")}
				</button>
				<button className="x" onClick={() => setOpen(false)} title={t("close")} aria-label={t("close")}><Ico d="M4 4l8 8M12 4l-8 8" /></button>
			</div>
			{!list.length && <p className="ap-empty">{t("apEmpty")}</p>}
			<ol className="ap-list" onDragOver={(e) => e.preventDefault()}>
				{list.map((r, i) => (
					<li key={`${r.path.join(".")}:${r.slot}`} className={(r.on ? "on" : "") + (over === i ? " over" : "")} draggable
						onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; }}
						onDragOver={(e) => { e.preventDefault(); setOver(i); }}
						onDrop={(e) => { e.preventDefault(); drop(i); }}
						onDragEnd={() => { setDrag(null); setOver(null); }}
						onClick={() => pick(r)} title={r.label}>
						{/* 번호는 클릭 묶음의 첫 줄에만 — PowerPoint 창과 같다 */}
						<span className="no mono">{i === 0 || list[i - 1].no !== r.no ? r.no : ""}</span>
						<span className="st">{START_ICON[r.start] && <Ico d={START_ICON[r.start]} />}</span>
						<i className={"cls " + animClass(r.kind)} aria-hidden />
						<span className="nm">{t(`an_${r.kind}` as Key)}{r.by === "p" ? ` · ${t("apByP")}` : ""}</span>
						<span className="lbl">{r.label}</span>
						<button className="del" onClick={(e) => { e.stopPropagation(); tell(win.current, { t: "cmd", cmd: "anim", v: { at: at(r), kind: null } }); }}
							title={t("apRemove")} aria-label={t("apRemove")}><Ico d="M4 4l8 8M12 4l-8 8" /></button>
					</li>
				))}
			</ol>
		</aside>
	);
}

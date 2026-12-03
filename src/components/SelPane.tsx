// 선택 창 — PowerPoint 「홈 › 정렬 › 선택 창」 (2026.12.01). 무대 오른쪽에 붙어 지금 쪽의 개체를 맨 위부터 늘어놓는다.
// 목록은 슬라이드 창(rt.js postObjs)이 편집 모드에서 바뀔 때마다 알려 준다. 애니메이션 창(AnimPane)과 같은 자리 · 꼴이다.
//
// 목차
//   useSelPane   창 열림(이 PC 에 기억) · 지금 쪽의 개체 목록
//   SelPane      줄마다 이름 · 눈(숨기기). 누르면 고르기(Ctrl · Shift 는 더하기) · 올리면 쪽에서 그 개체에 테 · 두 번 누르면 이름 바꾸기 ·
//                끌어 놓으면 그 줄 위 · 아래로 옮긴다(다른 묶음 안으로 넣기 · 밖으로 빼기도) · 머리의 모두 표시 · 모두 숨기기 · 앞으로 · 뒤로
//   펼침 · 접기   쪽의 실제 짜임대로 덩이 안의 덩이를 들여 보인다 (Figma 레이어 창과 같은 꼴 · 2026.12.02 #176).
//                쪽 전체를 덮는 틀과 고른 것을 품은 줄은 처음부터 펼친다. 손으로 펼치고 접은 것은 쪽을 다시 읽어도 지킨다
//   SelTrail     상태 표시줄의 계층 경로 막대 — 고른 개체의 윗 개체들. 누르면 그 단계를 고른다 (2026.12.03)
import { useMemo, useState } from "react";
import { create } from "zustand";
import { tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";

/** name 은 붙인 이름 · 글이 있으면 그 글, 없으면 종류 + 번호. 여러 개체를 품은 상자는 짜임 + 첫 글(of) (rt.js objName) */
/** kids 는 그 안의 덩이 수 (펼칠 수 있는가) · frame 은 쪽 전체를 덮는 틀 (처음부터 펼친다) */
export interface ObjRow { path: number[]; name: string | { kind: string; i: number; of?: string }; named: boolean; hidden: boolean; on: boolean; abs: boolean; depth: number; group: boolean; kids?: number; frame?: boolean }

const OPEN_KEY = "claudeppt.selPane";
export const useSelPane = create<{ open: boolean; list: ObjRow[]; setOpen: (v: boolean) => void }>()((set) => ({
	open: (() => { try { return localStorage.getItem(OPEN_KEY) === "1"; } catch { return false; } })(),
	list: [],
	setOpen: (open) => {
		set({ open });
		try { localStorage.setItem(OPEN_KEY, open ? "1" : "0"); } catch {}
	},
}));

const Ico = ({ d }: { d: string }) => <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d={d} /></svg>;
const EYE = "M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z";
const EYE_OFF = "M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8M3 13L13 3";
const KEY = (r: ObjRow) => r.path.join(".");

/** 개체 이름 — 붙인 이름 · 글, 없으면 「도형 3」 (선택 창 · 경로 막대 · 우클릭 「개체 선택」이 함께 쓴다) */
export const objLabel = (name: ObjRow["name"], t: ReturnType<typeof useT>) => (typeof name === "string" ? name : name.of ? `${t(`obj_${name.kind}` as Key)} · ${name.of}` : `${t(`obj_${name.kind}` as Key)} ${name.i}`);
/** 쪽에서 그 개체에 옅은 테를 그린다 (null 이면 걷는다 · rt.js paneHover) */
export const hoverObj = (win: Window | null, path: number[] | null) => tell(win, { t: "paneHover", path });

/** 계층 경로 막대 — 고른 개체의 윗 개체들을 「격자 › 카드 › 제목」으로. 누르면 그 단계를 고르고, 올리면 쪽에서 그 개체에 테 (2026.12.03)
 *  두 번 누르기 · Esc 로 한 단계씩 오가던 것을 한 번에 건너뛴다. 지금 어느 단계에 있는지도 늘 보인다 (Figma · VS Code 경로 막대) */
export function SelTrail({ win, trail }: { win: React.MutableRefObject<Window | null>; trail: { path: number[]; name: ObjRow["name"] }[] }) {
	const t = useT();
	return (
		<nav className="sel-trail" aria-label={t("selTrail")} onMouseLeave={() => hoverObj(win.current, null)}>
			{trail.map((c, i) => {
				const name = objLabel(c.name, t), last = i === trail.length - 1;
				return (
					<span key={c.path.join(".")} className="crumb">
						{i > 0 && <i aria-hidden>›</i>}
						<button type="button" aria-current={last ? "true" : undefined} title={t("selTrailPick").replace("{name}", name)}
							onMouseEnter={() => hoverObj(win.current, last ? null : c.path)}
							onClick={() => { hoverObj(win.current, null); tell(win.current, { t: "panePick", path: c.path }); }}>{name}</button>
					</span>
				);
			})}
		</nav>
	);
}

/** 보일 줄 — 접힌 줄 아래는 뺀다. 고른 것을 품은 줄 · 틀은 손으로 접지 않았으면 펼친다 (목록은 앞 줄이 부모인 앞차례) */
export function visibleRows(list: ObjRow[], open: Record<string, boolean>) {
	const hasOn = new Set<string>();
	const chain: ObjRow[] = [];
	for (const r of list) {
		chain.length = r.depth;
		if (r.on) for (const a of chain) hasOn.add(KEY(a));
		chain[r.depth] = r;
	}
	const out: { r: ObjRow; i: number; shut: boolean }[] = [];
	let hideBelow = Infinity;
	list.forEach((r, i) => {
		if (r.depth > hideBelow) return;
		hideBelow = Infinity;
		const k = KEY(r), shut = !!r.kids && !(open[k] ?? (r.frame || hasOn.has(k)));
		out.push({ r, i, shut });
		if (shut) hideBelow = r.depth;
	});
	return out;
}

export function SelPane({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const list = useSelPane((s) => s.list);
	const setOpen = useSelPane((s) => s.setOpen);
	const [drag, setDrag] = useState<number | null>(null);
	// 끌어 놓을 자리 — 그 줄의 위(i) · 아래(below)
	const [over, setOver] = useState<{ i: number; below: boolean } | null>(null);
	const [naming, setNaming] = useState<number | null>(null);
	// 손으로 펼치고 접은 줄 (길 → 펼침). 길은 쪽이 바뀌면 다른 요소를 가리킬 수 있지만 펼침만 어긋날 뿐이다
	const [open, setOpen2] = useState<Record<string, boolean>>({});
	const rows = useMemo(() => visibleRows(list, open), [list, open]);
	const send = (v: unknown) => tell(win.current, { t: "cmd", cmd: "pane", v });
	const nameOf = (r: ObjRow) => objLabel(r.name, t);
	/** 끈 줄을 그 자리에 놓을 수 있는가 — 제 안(자손)에는 넣지 못한다 */
	const canDrop = (from: ObjRow, to: ObjRow) => from !== to && !KEY(to).startsWith(KEY(from) + ".");
	const drop = () => {
		if (drag != null && over && canDrop(list[drag], list[over.i])) send({ move: { path: list[drag].path, over: list[over.i].path, below: over.below } });
		setDrag(null);
		setOver(null);
	};
	/** 그 줄을 펼치거나(on) 접는다 */
	const toggle = (r: ObjRow, on: boolean) => setOpen2((o) => ({ ...o, [KEY(r)]: on }));
	const anyOn = list.some((r) => r.on);
	return (
		<aside className="anim-pane sel-pane" aria-label={t("rbSelPane")}>
			<div className="ap-head">
				<b>{t("rbSelPane")}</b>
				<button className="x" onClick={() => setOpen(false)} title={t("close")} aria-label={t("close")}><Ico d="M4 4l8 8M12 4l-8 8" /></button>
			</div>
			<div className="sp-bar">
				<button onClick={() => send({ hideAll: false })} disabled={!list.some((r) => r.hidden)}>{t("spShowAll")}</button>
				<button onClick={() => send({ hideAll: true })} disabled={!list.some((r) => !r.hidden)}>{t("spHideAll")}</button>
				<i />
				{/* 앞으로 · 뒤로 — 고른 개체를 한 칸 (홈 › 정렬 과 같은 명령) */}
				<button onClick={() => tell(win.current, { t: "cmd", cmd: "arrange", v: "forward" })} disabled={!anyOn} title={t("rbForward")} aria-label={t("rbForward")}><Ico d="M8 12.5v-9M4.5 7L8 3.5 11.5 7" /></button>
				<button onClick={() => tell(win.current, { t: "cmd", cmd: "arrange", v: "backward" })} disabled={!anyOn} title={t("rbBackward")} aria-label={t("rbBackward")}><Ico d="M8 3.5v9M4.5 9L8 12.5 11.5 9" /></button>
			</div>
			{!list.length && <p className="ap-empty">{t("spEmpty")}</p>}
			<ol className="ap-list sp-list" onDragOver={(e) => e.preventDefault()} onMouseLeave={() => hoverObj(win.current, null)}>
				{rows.map(({ r, i, shut }) => (
					<li key={KEY(r)} className={(r.on ? "on" : "") + (r.hidden ? " off" : "") + (over?.i === i ? (over.below ? " under" : " over") : "")} style={{ paddingLeft: 4 + r.depth * 14 }}
						draggable={naming !== i}
						onMouseEnter={() => hoverObj(win.current, r.on || r.hidden ? null : r.path)}
						onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; }}
						onDragOver={(e) => {
							e.preventDefault();
							if (drag == null || !canDrop(list[drag], r)) return setOver(null);
							const b = e.currentTarget.getBoundingClientRect(), below = e.clientY > b.top + b.height / 2;
							if (over?.i !== i || over.below !== below) setOver({ i, below });
						}}
						onDrop={(e) => { e.preventDefault(); drop(); }}
						onDragEnd={() => { setDrag(null); setOver(null); }}
						onClick={(e) => tell(win.current, { t: "panePick", path: r.path, add: e.ctrlKey || e.shiftKey })}
						onDoubleClick={() => setNaming(i)} title={nameOf(r)}>
						{r.kids
							? <button className={"tw" + (shut ? "" : " open")} onClick={(e) => { e.stopPropagation(); toggle(r, shut); }} onDoubleClick={(e) => e.stopPropagation()}
								title={shut ? t("spExpand") : t("spCollapse")} aria-label={shut ? t("spExpand") : t("spCollapse")} aria-expanded={!shut}>
								<Ico d="M6 4l4 4-4 4" />
							</button>
							: <i />}
						{naming === i
							? <input className="sp-name" autoFocus defaultValue={nameOf(r)} aria-label={t("spRename")}
								onClick={(e) => e.stopPropagation()}
								onKeyDown={(e) => {
									if (e.key === "Enter") (e.target as HTMLInputElement).blur();
									if (e.key === "Escape") { (e.target as HTMLInputElement).dataset.cancel = "1"; (e.target as HTMLInputElement).blur(); }
									e.stopPropagation();
								}}
								onBlur={(e) => {
									const v = e.target.value.trim();
									// 지우거나 처음 보인 이름 그대로면 붙인 이름을 걷는다 — 글 · 종류로 다시 보인다
									if (!e.target.dataset.cancel && v !== nameOf(r)) send({ name: { path: r.path, name: v } });
									setNaming(null);
								}} />
							: <span className={"lbl" + (r.named ? " named" : "")}>{nameOf(r)}</span>}
						<button className={"eye" + (r.hidden ? " shut" : "")} onClick={(e) => { e.stopPropagation(); send({ hide: { path: r.path, on: !r.hidden } }); }}
							title={r.hidden ? t("spShow") : t("spHide")} aria-label={r.hidden ? t("spShow") : t("spHide")} aria-pressed={r.hidden}>
							<Ico d={r.hidden ? EYE_OFF : EYE} />
						</button>
					</li>
				))}
			</ol>
		</aside>
	);
}

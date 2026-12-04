// 리본의 덱 · 보기 탭 — 그리기 · 디자인 · 전환 · 슬라이드 쇼 · 검토 · 보기 (PowerPoint 탭 차례).
// 고른 요소의 서식을 다루는 탭(홈 · 삽입 · 도형 서식 · 표)과 단추 · 묶음 부품은 Ribbon.tsx 에 있다.
// 여기 탭은 슬라이드 창(rt.js)에 명령을 보내지 않는다 — deck.json · theme.css · 앱의 다른 창을 다룬다. 애니메이션 탭만 다르다(아래).
// 「파일」은 두지 않는다 (2026.12.02 걷었다) — Ribbon.tsx MAIN 주석.
//
// 목차
//   DrawTab         그리기 — 그리기 도구(선택 · 올가미 · 지우개 · 펜 · 형광펜) · 변환(잉크를 도형으로): 쪽에 남는 잉크 (InkTools.tsx)
//   MARK_TOOLS      의견 도구 목록(핀 · 펜 · 화살표) — 무대 도구 띠와 검토 탭이 같이 쓴다
//   DesignTab       테마(템플릿을 이 덱에) · 페이지 설정 · 배경 서식(지금 슬라이드 · 모든 슬라이드)
//   TransitionsTab  미리 보기 · 이 슬라이드로 전환(없음 · 밝기 변화 · 밀어내기 · 닦아내기 · 나누기 · 덮기 · 확대/축소) · 기간 · 모두 적용 · 마우스를 클릭할 때 · 다음 시간 후
//   AnimationsTab   미리 보기 · 효과 갤러리(나타내기 · 강조 · 끝내기 갈래) · 효과 옵션(방향 · 시퀀스) · 고급 애니메이션(애니메이션 추가 · 애니메이션 창)
//                   · 시작 · 재생 시간 · 지연 · 순서 바꾸기. 이 탭만 고른 개체에 명령을 보낸다(rt.js animCmd) — 효과는 개체의 속성이다
//   PlaybackTab     (비디오 · 오디오를 골랐을 때) 재생 미리 듣기 · 볼륨 · 시작(클릭할 때 · 자동 실행) · 쇼 동안 숨기기 · 반복 재생
//   ShowTab         처음부터 · 현재 슬라이드부터 · 슬라이드 숨기기 · 발표자 보기 사용
//   ReviewTab       맞춤법(Claude) · 점검 · 번역(Claude · TranslatePop) · Claude 의견 표시(핀 · 펜 · 화살표: 쪽에 남지 않고 Claude 에게 가리킨다) · 스케치 · 슬라이드 상태 · 비교 · 변경 기록
//   ViewTab         기본 · 개요 · 이어 보기 · 읽기용 보기 · 슬라이드 마스터 · 눈금자 · 눈금선 · 안내선(눈금 간격 · 눈금에 맞춤 · 안내선 더하기) · 안내선 · 발표자 메모 · 확대/축소 · 창에 맞춤
//
// 2026.11.30 : 처음 만들었다. 무엇이 아직 없는지는 design/파워포인트 이식/리본 이식 계획.md
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { api } from "../lib/api";
import { appCmd } from "../lib/appCmd";
import { useGuides } from "../lib/checkView";
import { useGrid } from "../lib/grid";
import { guideItems } from "./Rulers";
import { statusItems } from "../lib/slideStatus";
import { pickedIds } from "../lib/railSel";
import { ANIM_DIRS, ANIM_GROUPS, type AnimClass, animClass, type AnimKind, type AnimStart, TRANSITION_DIRS, TRANSITION_DUR, TRANSITIONS, type Transition, type TransitionKind, trDir } from "../lib/deck";
import { ask, tell } from "../lib/frames";
import { type Key, tNow } from "../lib/i18n";
import type { Tool } from "../lib/markup";
import { useSettings } from "../lib/settings";
import { applyOpText, type Op } from "../lib/edits";
import { useDeck } from "../lib/store";
import { remote } from "../lib/transport";
import { useAnimPane } from "./AnimPane";
import { openMenu } from "./ContextMenu";
import { useFind } from "./Find";
import { InkGroups } from "./InkTools";
import { useInk } from "../lib/slideInk";
import { setViewMode } from "./Sections";
import { SlideSizeBtn, VariantsGrp } from "./DesignTools";
import { useShowSetup } from "./ShowSetup";
import { Big, Caret, Col, ColorPop, type Ctx, Field, Grp, Icon, Line, Pop } from "./Ribbon";
import { useOutline } from "./Outline";
import { previewTransition, startReading, startShow, useView } from "./Show";

const st = () => useDeck.getState();

/** 그리기 — 쪽에 남는 잉크만 (InkTools.tsx, PowerPoint 그리기 탭과 같다).
 *  2026.12.01 : Claude 의견 표시(펜 · 화살표 · 사각형 · 스케치)를 검토 탭으로 옮겼다 — 잉크 펜 · 의견 펜 · 스케치 펜이 한 탭에 있어
 *  어느 펜이 쪽에 남고 어느 펜이 Claude 에게 가는지 헷갈렸다. PowerPoint 도 메모는 검토 탭에 둔다 */
export function DrawTab(c: Ctx) {
	return <InkGroups {...c} />;
}

/** 의견 도구 — 무대 도구 띠(Workspace StageTools) · 검토 탭이 같은 목록을 쓴다. [도구 · 이름 · 단축키 · 아이콘] */
export const MARK_TOOLS: [Tool, Key, string, React.ReactNode][] = [
	["pin", "toolPin", "1", <><path d="M8 14.5s-4.5-4.3-4.5-7.7a4.5 4.5 0 019 0c0 3.4-4.5 7.7-4.5 7.7z" /><circle cx="8" cy="6.8" r="1.6" /></>],
	["pen", "toolPen", "2", <path d="M2.5 11.5c2-4 3.5-6 5-6s.5 4 2 4 2-3 4-6" />],
	["arrow", "toolArrow", "3", <path d="M3 13L13 3M7 3h6v6" />],
	// 메모 — 나만 보는 메모 핀 (2026.12.03)
	["memo", "toolMemo", "4", <path d="M3 2.5h10v7.5l-3.5 3.5H3zM9.5 13.5V10H13M5.5 6h5M5.5 8.5h3" />],
];
/** 스케치 아이콘 — 검토 탭 · 요청칸이 같이 쓴다 */
export const SKETCH_ICON = <><rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M4.5 10.5c1.5-3 2.5-4 3.5-4s.5 2.5 1.5 2.5 1.5-1.5 2.5-3" /></>;

/** 검토 › Claude 의견 — 핀 · 펜 · 화살표와 스케치. 스케치는 의견 표시가 아니라 그림을 그려 요청에 붙이는 일이라 묶음을 나눈다 */
function MarkGroups({ t }: { t: Ctx["t"] }) {
	const tool = useDeck((s) => s.tool);
	const setTool = useDeck((s) => s.setTool);
	const inkOn = useInk((s) => !!s.tool);
	const pick = (k: Parameters<typeof setTool>[0]) => { useInk.getState().setTool(null); setTool(k); };
	return (
		<>
			<Grp label={t("rbMarkGrp")}>
				{MARK_TOOLS.map(([k, label, key, icon]) => (
					<Big key={k} icon={<Icon>{icon}</Icon>} label={t(label)} title={`${t(label)} (${key}) · ${t("rbMarkHint")}`} pressed={!inkOn && tool === k} onClick={() => pick(k)} />
				))}
			</Grp>
			<Grp label={t("sketch")}>
				<Big icon={<Icon>{SKETCH_ICON}</Icon>} label={t("sketch")} title={t("sketchOpen")} pressed={!inkOn && tool === "sketch"} onClick={() => pick("sketch")} />
			</Grp>
		</>
	);
}

/** 디자인 — 테마 · 사용자 지정 */
export function DesignTab({ t, vars, win }: Ctx) {
	const templates = useSettings((s) => s.s.templates);
	const using = useDeck((s) => s.deck?.template);
	// 테마 — 설정 「템플릿」의 「이 덱에 적용」과 같다: theme.css 의 색 · 글꼴 변수만 바꾸고 deck.json 에 템플릿을 남긴다(다음 요청부터 그 지침이 실린다)
	const apply = async (id: string) => {
		const { deck, applyTheme, notify } = st();
		const tpl = templates.find((x) => x.id === id);
		if (!deck || !tpl) return;
		try {
			await applyTheme(tpl);
			notify(`${tpl.name || t("untitled")} → ${deck.title}`);
		} catch (e) { notify(String(e), "err"); }
	};
	// 배경 서식 — 쪽 뿌리(.slide)에 바탕 색을 쓴다. 「모두 적용」도 되돌리기 한 걸음 (2026.12.02 · 전에는 쪽마다 한 걸음이었다)
	const background = async (v: string, all: boolean) => {
		// 2026.12.01 : 지금 쪽은 누를 때 읽는다 — 구독하면 쪽을 넘길 때마다 이 탭이 다시 그려졌다 (검토 탭도 같다)
		const { deck, applyDirect, current } = st();
		if (!deck) return;
		const ids = all ? deck.slides.filter((s) => !s.hidden).map((s) => s.id) : [deck.slides[current]?.id].filter(Boolean) as string[];
		const op: Op = { t: "patch", style: { background: v } };
		if (!all) { if (ids[0]) await applyDirect(ids[0], [], op); return; }
		const { dir, writeFiles } = st();
		const files = await Promise.all(deck.slides.filter((s) => ids.includes(s.id)).map(async (s) => {
			const before = await api.readText(dir, s.file).catch(() => null);
			const text = before == null ? null : applyOpText(before, [], op);
			return text == null ? null : { file: s.file, text };
		}));
		await writeFiles(files.filter((f): f is { file: string; text: string } => !!f));
	};
	return (
		<>
			<Grp label={t("rbThemes")}>
				<span className="rb-themes" role="listbox" aria-label={t("rbThemes")}>
					{templates.map((x) => (
						<button key={x.id} role="option" aria-selected={x.id === using} className="rb-theme" onClick={() => void apply(x.id)} title={x.name || t("untitled")}
							style={{ background: x.paper, color: x.ink, fontFamily: x.headFont || x.font }}>
							<b>가Aa</b>
							<span className="bar">{[x.accent, ...x.palette.slice(0, 3)].map((c, i) => <i key={i} style={{ background: c }} />)}</span>
							<span className="n">{x.name || t("untitled")}</span>
						</button>
					))}
				</span>
			</Grp>
			<VariantsGrp t={t} />
			<Grp label={t("rbCustomize")}>
				<SlideSizeBtn t={t} />
				{!remote && <Big icon={<Icon><rect x="2.5" y="3.5" width="11" height="9" rx="1" /><path d="M5 6h6v4H5z" strokeDasharray="1.5 1.2" /></Icon>} label={t("pageSetup")} onClick={() => appCmd("pageSetup")} />}
				<BackgroundPop t={t} vars={vars} win={win} onPick={background} />
			</Grp>
		</>
	);
}

/** 배경 색 — 고르면 지금 슬라이드에, 「모든 슬라이드에 적용」을 켜 두면 모든 슬라이드에.
 *  판을 열 때 지금 쪽의 바탕 색을 슬라이드 창에 물어 그 칸을 표시한다 (2026.12.04 · 전에는 늘 비어 있었다) */
function BackgroundPop({ t, vars, win, onPick }: Pick<Ctx, "t" | "vars" | "win"> & { onPick: (v: string, all: boolean) => void }) {
	const all = useBgAll();
	const [cur, setCur] = useState<string | null>(null);
	// 묻기 전에 비운다. 창이 아직 없거나 답이 늦으면 앞 쪽의 색이 남아 표시됐다
	const look = () => { setCur(null); const w = win.current; if (w) ask<{ hex: string | null }>(w, { t: "slideBg" }, 2000).then((r) => setCur(r.hex), () => setCur(null)); };
	return (
		<span className="rb-bigpop">
			<ColorPop label={t("rbBackground")} current={cur} disabled={false} vars={vars} onOpen={look} onPick={(v) => onPick(v, all.on)} onNone={() => onPick("", all.on)}
				extra={<>
					<label className="rb-check"><input type="checkbox" checked={all.on} onChange={(e) => all.set(e.target.checked)} />{t("rbBgAll")}</label>
					<HideBgCheck t={t} all={all.on} />
				</>}>
				<Icon><rect x="2" y="3" width="12" height="10" rx="1" /><path d="M2.5 10.5l3-3 2.5 2.5 2-2 3.5 3.5" /></Icon>
				<span className="rb-bigtext">{t("rbBackground")}</span>
			</ColorPop>
		</span>
	);
}
/** 「배경 그래픽 숨기기」 (PowerPoint 배경 서식의 같은 칸 · 2026.12.02) — 슬라이드 마스터 · 레이아웃에 그린 것을 이 쪽 뒤에 깔지 않는다.
 *  deck.json 쪽의 hideBg · PPTX 는 showMasterSp="0" (layer.ts). 「모든 슬라이드에 적용」을 켜 두면 모든 쪽에 */
function HideBgCheck({ t, all }: Pick<Ctx, "t"> & { all: boolean }) {
	const on = useDeck((s) => !!s.deck?.slides[s.current]?.hideBg);
	const put = (v: boolean) => {
		const cur = st().current;
		void st().editDeck((d) => ({ ...d, slides: d.slides.map((x, k) => (all || k === cur ? { ...x, hideBg: v || undefined } : x)) }));
	};
	return <label className="rb-check"><input type="checkbox" checked={on} onChange={(e) => put(e.target.checked)} />{t("rbHideBg")}</label>;
}
/** 「모든 슬라이드에 적용」 — 색 판을 닫았다 열어도 남게 판 밖에 둔다 (이 PC · 이 창에서만) */
const useBgAll = create<{ on: boolean; set: (on: boolean) => void }>()((set) => ({ on: false, set: (on) => set({ on }) }));

// 전환 그림 (16×16) — 무엇이 어디서 들어오는지
const TR_ICON: Record<TransitionKind | "none", React.ReactNode> = {
	none: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M5 11l6-6" /></>,
	fade: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M5 6.5h2M5 9.5h2M9 6.5h2M9 9.5h2" strokeDasharray="1 1" /></>,
	push: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M12 8H5M7.5 5.5L5 8l2.5 2.5" /></>,
	wipe: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M8 3.5v9M9.5 6h3M9.5 8h3M9.5 10h3" /></>,
	split: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M2 8h12M8 6.5V5M8 9.5V11" /></>,
	cover: <><rect x="2" y="3.5" width="9" height="7" rx="1" /><rect x="5" y="5.5" width="9" height="7" rx="1" /></>,
	zoom: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><rect x="5.5" y="6" width="5" height="4" rx=".5" /></>,
	uncover: <><rect x="5" y="5.5" width="9" height="7" rx="1" /><rect x="2" y="3.5" width="9" height="7" rx="1" /><path d="M4 7h-1.5" /></>,
	cut: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M8 3.5v9" /></>,
	circle: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><circle cx="8" cy="8" r="2.8" /></>,
	wheel: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M8 8V3.5M8 8l4 3" /></>,
	blinds: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M2 6.5h12M2 9.5h12" /></>,
	morph: <><rect x="2" y="3.5" width="12" height="9" rx="1" /><circle cx="5.5" cy="8" r="1.5" /><rect x="9" y="6" width="3.5" height="4" rx=".5" /><path d="M7.2 8h1.4" strokeDasharray="1 .8" /></>,
};

/** 전환 — 지금 슬라이드의 전환을 고른다. 고르면 바로 미리 보인다 (PowerPoint 와 같다) */
export function TransitionsTab({ t }: Ctx) {
	const cur = useDeck((s) => s.deck?.slides[s.current]);
	const tr = cur?.transition;
	// 효과 「없음」에 시간도 클릭 끄기도 없으면 전환을 아예 걷는다
	const put = (next: Transition | null) => (cur ? st().setTransition([cur.id], next && next.kind === "none" && next.after == null && !next.noClick ? null : next) : Promise.resolve());
	// 넘기기 설정(다음 시간 후 · 마우스를 클릭할 때)은 효과를 바꿔도 남긴다
	const keepAdv = (): Partial<Transition> => ({ ...(tr?.after != null ? { after: tr.after } : {}), ...(tr?.noClick ? { noClick: true as const } : {}) });
	const pick = (k: TransitionKind | null) => {
		// 「없음」 — 넘기기 설정이 있으면 효과만 빼고 그것은 둔다 (PowerPoint 와 같다)
		if (!k) return void put({ kind: "none", dur: 0, ...keepAdv() });
		// 방향은 새 전환도 고를 수 있는 값일 때만 남긴다 — PowerPoint 도 전환을 바꾸면 그 전환의 기본 방향으로 돌아간다
		const keepDir = tr?.dir && TRANSITION_DIRS[k]?.includes(tr.dir) ? { dir: tr.dir } : {};
		void put({ kind: k, dur: tr?.kind === k ? tr.dur : TRANSITION_DUR[k], ...keepDir, ...keepAdv() }).then(previewTransition);
	};
	const dirs = tr ? TRANSITION_DIRS[tr.kind] : undefined;
	const secs = (v: number) => (Math.round(v * 100) / 100).toFixed(2);
	const dur = (text: string) => {
		const v = parseFloat(text.replace(",", "."));
		if (tr && v > 0 && v <= 60) void put({ ...tr, dur: Math.round(v * 100) / 100 });
	};
	const after = (text: string) => {
		const v = parseFloat(text.replace(",", "."));
		if (tr && v >= 0 && v <= 3600) void put({ ...tr, after: Math.round(v * 100) / 100 });
	};
	const applyAll = () => {
		const deck = st().deck;
		if (!deck) return;
		void st().setTransition(deck.slides.map((s) => s.id), tr ?? null).then(() => st().notify(t("rbAppliedAll")));
	};
	return (
		<>
			<Grp label={t("rbPreview")}>
				<Big icon={<Icon><rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="M7 6l3 2-3 2z" /></Icon>} label={t("rbPreview")} disabled={!tr || tr.kind === "none"} onClick={previewTransition} />
			</Grp>
			<Grp label={t("rbTrTo")}>
				<span className="rb-tiles" role="listbox" aria-label={t("rbTrTo")}>
					{([null, ...TRANSITIONS] as (TransitionKind | null)[]).map((k) => (
						<button key={k ?? "none"} role="option" aria-selected={(tr && tr.kind !== "none" ? tr.kind : null) === k} className="rb-tile" onClick={() => pick(k)} title={t(k ? (`tr_${k}` as Key) : "rbTrNone")}>
							<Icon>{TR_ICON[k ?? "none"]}</Icon>
							<span>{t(k ? (`tr_${k}` as Key) : "rbTrNone")}</span>
						</button>
					))}
				</span>
			</Grp>
			{/* 효과 옵션 — 방향 (2026.12.01). 고르면 바로 미리 보인다 */}
			<Grp label={t("rbEffectOpts")}>
				<Big icon={<Icon d="M8 13V3M4.5 6.5L8 3l3.5 3.5M3 13h10" />} label={t("rbEffectOpts")} disabled={!dirs}
					menu={(e) => openMenu(e, (dirs ?? []).map((d) => ({ label: t(`trd_${d}` as Key), checked: (tr && trDir(tr)) === d, run: () => { if (tr) void put({ ...tr, dir: d }).then(previewTransition); } })))} />
			</Grp>
			<Grp label={t("rbTiming")} stack>
				<Line>
					<label className="rb-dim" title={t("rbDuration")}>
						<span>{t("rbDuration")}</span>
						<Field value={tr && tr.kind !== "none" ? secs(tr.dur) : ""} commit={dur} label={t("rbDuration")} disabled={!tr || tr.kind === "none"} mono step={0.25} min={0.01} />
						<span className="unit">{t("rbSec")}</span>
					</label>
					<button className="wide" onClick={applyAll} title={t("rbApplyAllHint")}>
						<Icon><rect x="2" y="2.5" width="5" height="4" rx=".5" /><rect x="9" y="2.5" width="5" height="4" rx=".5" /><rect x="2" y="9.5" width="5" height="4" rx=".5" /><rect x="9" y="9.5" width="5" height="4" rx=".5" /></Icon>{t("rbApplyAll")}
					</button>
				</Line>
				<Line>
					{/* 마우스를 클릭할 때: 끄면 쇼에서 눌러도 쪽을 넘기지 않는다. 키보드 · 「다음 시간 후」로는 넘어가 쇼가 멈추지 않는다 (PowerPoint 와 같다 · 2026.12.04).
					    전에는 늘 켠 채 흐려 두어 누를 수 없는 칸이었다 */}
					<label className="rb-check" title={t("rbOnClickHint")}>
						<input type="checkbox" checked={!tr?.noClick} disabled={!cur}
							onChange={(e) => {
								const { noClick: _, ...rest } = tr ?? { kind: "none" as const, dur: 0 };
								void put(e.target.checked ? rest : { ...rest, noClick: true });
							}} />
						{t("rbOnClick")}
					</label>
					{/* 다음 시간 후 — 전환 효과가 없어도 둘 수 있다 (효과 「없음」 · 시간만). 끄면 시간만 둔 쪽은 전환이 없어진다 */}
					<label className="rb-check" title={t("rbAfter")}>
						<input type="checkbox" checked={tr?.after != null}
							onChange={(e) => {
								const base: Transition = tr ?? { kind: "none", dur: 0 };
								const { after: _, ...rest } = base;
								void put(e.target.checked ? { ...rest, after: 0 } : rest);
							}} />
						{t("rbAfter")}
					</label>
					<span className="rb-dim">
						<Field value={tr?.after != null ? secs(tr.after) : ""} commit={after} label={t("rbAfter")} disabled={tr?.after == null} mono step={0.25} min={0} />
						<span className="unit">{t("rbSec")}</span>
					</span>
				</Line>
			</Grp>
		</>
	);
}

// 애니메이션 그림 (16×16) — PowerPoint 처럼 별 모양에 움직임을 더한다. 갈래 색은 리본 CSS(.rb-tile.entr · emph · exit)가 칠한다
const STAR = "M8 3l1.4 3 3.2.3-2.4 2.1.7 3.1L8 9.9l-2.9 1.6.7-3.1-2.4-2.1 3.2-.3z";
const SMALL = "M8 5.6l.8 1.6 1.7.2-1.3 1.1.4 1.7L8 9.4l-1.6.8.4-1.7-1.3-1.1 1.7-.2z";
const AN_ICON: Record<AnimKind | "none", React.ReactNode> = {
	none: <><path d={STAR} /><path d="M3 13L13 3" /></>,
	appear: <path d={STAR} />,
	fade: <path d={STAR} strokeDasharray="1.4 1.1" />,
	fly: <><path d={STAR} transform="translate(0 -1.5)" /><path d="M8 15v-2.5M5.5 15v-1.5M10.5 15v-1.5" /></>,
	wipe: <><path d={STAR} /><path d="M2 14h12" /><path d="M2 12.5h12" strokeDasharray="1 1" /></>,
	zoom: <><path d={SMALL} /><path d="M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3" /></>,
	float: <><path d={STAR} transform="translate(0 -1.5)" /><path d="M13.5 14V9.5M12 11l1.5-1.5L15 11" /></>,
	pulse: <><path d={SMALL} /><circle cx="8" cy="8" r="6" strokeDasharray="1.5 1.5" /></>,
	spin: <><path d={SMALL} /><path d="M13.5 8a5.5 5.5 0 1 1-2-4.2M11.8 1.8l-.3 2 2 .3" /></>,
	grow: <><path d={SMALL} /><path d={STAR} transform="translate(-2.4 -2.4) scale(1.3)" strokeDasharray="1.2 1" /></>,
	teeter: <><path d={STAR} transform="rotate(-12 8 8)" /><path d="M2 14l2-1M14 14l-2-1" /></>,
	disappear: <><path d={STAR} strokeDasharray="0.8 1.6" /></>,
	"fade-out": <><path d={STAR} strokeDasharray="1.4 1.1" /><path d="M12.5 13.5h2" /></>,
	"fly-out": <><path d={STAR} transform="translate(0 1.5)" /><path d="M8 1v2.5M5.5 1v1.5M10.5 1v1.5" /></>,
	"zoom-out": <><path d={SMALL} /><path d="M5 2.5v2.5H2.5M11 2.5v2.5h2.5M13.5 11H11v2.5M2.5 11H5v2.5" /></>,
	// 이동 경로 — 시작(점) · 길(점선) · 끝 (2026.12.01)
	"path-line": <><circle cx="8" cy="3" r="1.4" /><path d="M8 4.5v8" strokeDasharray="1.5 1.2" /><path d="M6 11l2 2.5 2-2.5" /></>,
	"path-arc": <><circle cx="3" cy="5" r="1.4" /><path d="M3 6.5c0 5 10 5 10 0" strokeDasharray="1.5 1.2" /></>,
	"path-turn": <><circle cx="4" cy="3" r="1.4" /><path d="M4 4.5v4c0 3 2 4 5 4h3" strokeDasharray="1.5 1.2" /><path d="M11 10.5l2 2-2 2" /></>,
	"path-circle": <><circle cx="8" cy="2.5" r="1.4" /><circle cx="8" cy="8.5" r="5" strokeDasharray="1.5 1.2" /></>,
	"path-loop": <><circle cx="2.5" cy="4" r="1.4" /><path d="M3.5 5c5-2 7 4 3.5 5S5 6 13.5 6" strokeDasharray="1.5 1.2" /></>,
	"path-custom": <><circle cx="3" cy="12.5" r="1.4" /><path d="M4 11.5l3-6 2.5 4 3.5-6.5" strokeDasharray="1.5 1.2" /></>,
};
const TRIG_ICON = <><path d="M9 1.5L4 9h4l-1 5.5L12 7H8z" /></>;
const PAINT_ICON = <><path d={STAR} transform="translate(-2 -1.5) scale(.8)" /><path d="M9.5 9.5l4.5 4.5M11 8l3 3" /></>;

const ADD_ICON = <><path d={STAR} transform="translate(-1.5 0)" /><path d="M12.5 10.5v4M10.5 12.5h4" /></>;
const PANE_ICON = <><rect x="2" y="2.5" width="12" height="11" rx="1" /><path d="M9.5 2.5v11M11 5.5h1.5M11 8h1.5M11 10.5h1.5" /></>;

/** 애니메이션 — 고른 개체(여럿이면 모두)의 고른 효과. 효과는 쪽 HTML 의 data-anim 속성에 쓴다(rt.js animCmd).
 *  한 개체에 효과가 여럿이면 리본은 애니메이션 창에서 고른 효과를 다룬다 (요소를 새로 고르면 첫 효과).
 *  탭이 열려 있는 동안 편집 쪽에 효과 차례 번호를 단다 (PowerPoint 와 같다) */
export function AnimationsTab({ t, info, send, win }: Ctx) {
	const setBadges = useView((s) => s.setBadges);
	useEffect(() => { setBadges(true); return () => setBadges(false); }, []);
	const paneOpen = useAnimPane((s) => s.open);
	const setPane = useAnimPane((s) => s.setOpen);
	const a = info?.anim ?? null;
	// 갤러리에 보일 갈래 — 고른 효과의 갈래를 따라가고, 갈래 단추로 바꾼다 (PowerPoint 갤러리를 펼친 것과 같은 고르기)
	const [cls, setCls] = useState<AnimClass>("entr");
	useEffect(() => { if (a) setCls(animClass(a.kind)); }, [a?.kind, a?.slot]);
	const dirs = a ? ANIM_DIRS[a.kind] : undefined;
	const secs = (v: number) => (Math.round(v * 100) / 100).toFixed(2);
	const num = (text: string, put: (v: number) => void) => {
		const v = parseFloat(text.replace(",", "."));
		if (v >= 0 && v <= 60) put(v);
	};
	const still = !a || a.kind === "appear" || a.kind === "disappear";
	const pick = t("rbAnimPick");
	const name = (k: AnimKind | null) => t(k ? (`an_${k}` as Key) : "rbTrNone");
	const CLASSES: [AnimClass, Key][] = [["entr", "anEntr"], ["emph", "anEmph"], ["exit", "anExit"], ["path", "anPath"]];
	// 애니메이션 복사 — 한 번 누르면 한 번, 두 번 누르면 Esc 까지 (PowerPoint 와 같다). 두 번째 누름이 0.4초 안이면 계속 붙이기로
	const paintAt = useRef(0);
	const paint = () => { const now = Date.now(), sticky = now - paintAt.current < 400; paintAt.current = now; send("animPaint", { sticky }); };
	// 트리거 — 쪽의 개체 목록을 슬라이드 창에 물어 메뉴로. 이름 없는 개체를 고르면 이름을 달고 쓴다 (rt.js trigName)
	const trigger = async (e: React.MouseEvent) => {
		const w = win.current;
		if (!w) return;
		// 메뉴 자리는 기다리기 전에 — 기다린 뒤에는 사건이 끝나 있다
		const at = { clientX: e.clientX, clientY: e.clientY, defaultPrevented: false, preventDefault() {} } as unknown as MouseEvent;
		const r = await ask<{ list: { name: string; label: string; path: number[] }[] }>(w, { t: "animNames" }, 1500).catch(() => null);
		const list = r?.list ?? [];
		openMenu(at, [
			{ label: t("rbTrigNone"), checked: !a?.trigger, run: () => send("anim", { trigger: null }) },
			"-",
			...list.map((o) => ({ label: `${t("rbTrigOn")} ${o.label}`, checked: !!o.name && a?.trigger === o.name, run: () => send("anim", { trigger: o.name || { path: o.path } }) })),
		]);
	};
	return (
		<>
			<Grp label={t("rbPreview")}>
				<Big icon={<Icon><path d={STAR} /><path d="M10.5 10.5l3 2-3 2z" /></Icon>} label={t("rbPreview")} title={t("rbAnimPreviewHint")}
					onClick={() => tell(win.current, { t: "animPreview" })} />
			</Grp>
			<Grp label={t("rbAnimGrp")}>
				<span className="rb-cls" role="radiogroup" aria-label={t("rbAnimGrp")}>
					{CLASSES.map(([c, k]) => (
						<button key={c} role="radio" aria-checked={cls === c} className={"rb-clsb " + c} onClick={() => setCls(c)}>{t(k)}</button>
					))}
				</span>
				<span className="rb-tiles" role="listbox" aria-label={t("rbAnimGrp")}>
					{([null, ...ANIM_GROUPS[cls]] as (AnimKind | null)[]).map((k) => (
						<button key={k ?? "none"} role="option" aria-selected={(a?.kind ?? null) === k} className={"rb-tile " + (k ? animClass(k) : "")} disabled={!info}
							onClick={() => send("anim", { kind: k })} title={info ? name(k) : pick}>
							<Icon>{AN_ICON[k ?? "none"]}</Icon>
							<span>{name(k)}</span>
						</button>
					))}
				</span>
			</Grp>
			<Grp label={t("rbEffectOpts")}>
				<Big icon={<Icon d="M8 13V3M4.5 6.5L8 3l3.5 3.5M3 13h10" />} label={t("rbEffectOpts")} disabled={!a}
					menu={(e) => openMenu(e, [
						...(dirs ?? []).map((d) => ({ label: t(`dir_${d}` as Key), checked: a?.dir === d, run: () => send("anim", { dir: d }) })),
						...(dirs ? ["-" as const] : []),
						// 시퀀스 — 단락별로면 안의 문단 · 목록 항목마다 따로 나온다
						{ label: t("seqOne"), checked: a?.by !== "p", run: () => send("anim", { by: "one" }) },
						{ label: t("seqP"), checked: a?.by === "p", run: () => send("anim", { by: "p" }) },
					])} />
			</Grp>
			<Grp label={t("rbAdvAnim")}>
				<Big icon={<Icon>{ADD_ICON}</Icon>} label={t("rbAnimAdd")} title={info ? t("rbAnimAddHint") : pick} disabled={!info}
					menu={(e) => openMenu(e, CLASSES.flatMap(([c], i) => [
						...(i ? ["-" as const] : []),
						...ANIM_GROUPS[c].map((k) => ({ label: `${t(CLASSES[i][1])} · ${name(k)}`, run: () => send("anim", { add: k }) })),
					]))} />
				<Big icon={<Icon>{PANE_ICON}</Icon>} label={t("rbAnimPane")} pressed={paneOpen} onClick={() => setPane(!paneOpen)} />
				<Col>
					<button className="wide" disabled={!a} aria-haspopup="menu" onClick={(e) => void trigger(e)} title={a?.trigger ? `${t("rbTrigger")} · ${a.trigger}` : t("rbTriggerHint")}>
						<Icon>{TRIG_ICON}</Icon>{t("rbTrigger")}<Caret />
					</button>
					<button className="wide" disabled={!a && !info?.animPaint} aria-pressed={!!info?.animPaint} onClick={paint} title={t("rbAnimPaintHint")}>
						<Icon>{PAINT_ICON}</Icon>{t("rbAnimPaint")}
					</button>
				</Col>
			</Grp>
			<Grp label={t("rbTiming")} stack>
				<Line>
					<span className="rb-dim">
						<span>{t("rbAnimStart")}</span>
						<button className="wide rb-drop" disabled={!a} aria-haspopup="menu" title={t("rbAnimStart")}
							onClick={(e) => openMenu(e, (["click", "with", "after"] as AnimStart[]).map((s) => ({ label: t(`st_${s}` as Key), checked: a?.start === s, run: () => send("anim", { start: s }) })))}>
							<span>{a ? t(`st_${a.start}` as Key) : ""}</span><Caret />
						</button>
					</span>
					<label className="rb-dim" title={t("rbAnimDur")}>
						<span>{t("rbAnimDur")}</span>
						<Field value={a && !still ? secs(a.dur) : ""} commit={(x) => num(x, (v) => v > 0 && send("anim", { dur: v }))} label={t("rbAnimDur")} disabled={still} mono step={0.25} min={0.01} />
						<span className="unit">{t("rbSec")}</span>
					</label>
				</Line>
				<Line>
					<label className="rb-dim" title={t("rbDelay")}>
						<span>{t("rbDelay")}</span>
						<Field value={a ? secs(a.delay) : ""} commit={(x) => num(x, (v) => send("anim", { delay: v }))} label={t("rbDelay")} disabled={!a} mono step={0.25} min={0} />
						<span className="unit">{t("rbSec")}</span>
					</label>
					{/* 한 개체에 효과가 여럿이면 몇째 효과를 다루는지 — 애니메이션 창에서 바꾼다 */}
					{a && a.count > 1 && <span className="rb-dim">{t("anNth").replace("{n}", String(a.slot + 1)).replace("{m}", String(a.count))}</span>}
				</Line>
			</Grp>
			<Grp label={t("rbReorder")}>
				<Col>
					<button className="wide" disabled={!a} onClick={() => send("anim", { move: -1 })} title={t("rbMoveEarlier")}><Icon d="M8 12.5v-9M4.5 7L8 3.5 11.5 7" />{t("rbMoveEarlier")}</button>
					<button className="wide" disabled={!a} onClick={() => send("anim", { move: 1 })} title={t("rbMoveLater")}><Icon d="M8 3.5v9M4.5 9L8 12.5 11.5 9" />{t("rbMoveLater")}</button>
				</Col>
			</Grp>
		</>
	);
}

/** 볼륨 — PowerPoint 「볼륨」 목록 */
const VOLUMES: [Key, number][] = [["rbVolLow", 0.33], ["rbVolMid", 0.66], ["rbVolHigh", 1], ["rbVolMute", 0]];

/** 재생 — 비디오 · 오디오를 골랐을 때 서는 탭 (PowerPoint 「재생」). 설정은 그 요소의 속성에 쓴다 (rt.js mediaSet) */
export function PlaybackTab({ t, info, send }: Ctx) {
	const m = info?.media;
	if (!m) return null;
	return (
		<>
			<Grp label={t("rbPreview")}>
				<Big icon={<Icon d="M5 3.5l7 4.5-7 4.5z" />} label={t("rbPlay")} title={t("rbPlayHint")} onClick={() => send("mediaPlay")} />
			</Grp>
			<Grp label={m.kind === "audio" ? t("rbAudioOpts") : t("rbVideoOpts")}>
				<Big icon={<Icon d="M2.5 6h3l4-3v10l-4-3h-3zM11.5 5.5a3.5 3.5 0 0 1 0 5" />} label={t("rbVolume")}
					menu={(e) => openMenu(e, VOLUMES.map(([k, v]) => ({ label: t(k), checked: Math.abs(m.vol - v) < 0.01, run: () => send("mediaSet", { vol: v }) })))} />
				<Col>
					<span className="rb-dim">
						<span>{t("rbAnimStart")}</span>
						<button className="wide rb-drop" aria-haspopup="menu" title={t("rbAnimStart")}
							onClick={(e) => openMenu(e, (["click", "auto"] as const).map((s) => ({ label: t(s === "auto" ? "rbAutoPlay" : "st_click"), checked: m.start === s, run: () => send("mediaSet", { start: s }) })))}>
							<span>{t(m.start === "auto" ? "rbAutoPlay" : "st_click")}</span><Caret />
						</button>
					</span>
					{m.kind === "audio" && <label className="rb-check"><input type="checkbox" checked={m.hide} onChange={(e) => send("mediaSet", { hide: e.target.checked })} />{t("rbHideInShow")}</label>}
					<label className="rb-check"><input type="checkbox" checked={m.loop} onChange={(e) => send("mediaSet", { loop: e.target.checked })} />{t("rbLoop")}</label>
				</Col>
			</Grp>
		</>
	);
}

/** 슬라이드 쇼 */
export function ShowTab({ t }: Ctx) {
	const skip = useDeck((s) => !!s.deck?.slides[s.current]?.skip);
	const customShows = useDeck((s) => s.deck?.customShows);
	const manual = useDeck((s) => !!s.deck?.show?.manual);
	const dlg = (d: "setup" | "custom") => useShowSetup.getState().set({ dialog: d });
	const usePresenter = useView((s) => s.usePresenter);
	const setUsePresenter = useView((s) => s.setUsePresenter);
	const monitor = useView((s) => s.monitor);
	const setMonitor = useView((s) => s.setMonitor);
	// 모니터 목록은 누를 때 읽는다 — 모니터를 꽂고 뺄 수 있다
	const pickMonitor = async (e: React.MouseEvent) => {
		const list = await api.monitorsList().catch(() => []);
		const name = (m: (typeof list)[number], i: number) => `${t("rbMonitorN").replace("{n}", String(i + 1))} · ${m.w}×${m.h}${m.primary ? ` (${t("rbMonitorPrimary")})` : ""}${m.main ? ` · ${t("rbMonitorHere")}` : ""}`;
		openMenu(e, [
			{ label: t("rbMonitorAuto"), checked: monitor === "auto", run: () => setMonitor("auto") },
			{ label: t("rbMonitorPrimary"), checked: monitor === "primary", run: () => setMonitor("primary") },
			...(list.length ? ["-" as const] : []),
			...list.map((m, i) => ({ label: name(m, i), checked: monitor === String(i), disabled: m.main, run: () => setMonitor(String(i)) })),
		]);
	};
	const monitorLabel = monitor === "auto" ? t("rbMonitorAuto") : monitor === "primary" ? t("rbMonitorPrimary") : t("rbMonitorN").replace("{n}", String(+monitor + 1));
	return (
		<>
			<Grp label={t("rbStartShow")}>
				<Big icon={<Icon><rect x="2" y="3" width="12" height="9" rx="1" /><path d="M7 5.5l3 2-3 2zM8 12v2M5.5 14h5" /></Icon>} label={t("rbFromStart")} title={`${t("rbFromStart")} (F5)`} onClick={() => startShow(0)} />
				<Big icon={<Icon><rect x="2" y="3" width="12" height="9" rx="1" /><path d="M7 5.5l3 2-3 2zM4 5v5" /></Icon>} label={t("rbFromHere")} title={`${t("rbFromHere")} (Shift+F5)`} onClick={() => startShow()} />
				{/* 슬라이드 쇼 재구성 — 목록에서 그 쇼를 열고, 맨 아래 「쇼 재구성…」이 창을 연다 */}
				<Big icon={<Icon><rect x="1.5" y="3" width="6" height="5" rx=".5" /><rect x="8.5" y="3" width="6" height="5" rx=".5" /><rect x="5" y="9.5" width="6" height="4.5" rx=".5" /></Icon>} label={t("rbCustomShow")}
					menu={(e) => openMenu(e, [
						...(customShows || []).map((c) => ({ label: c.name, run: () => startShow(0, undefined, { custom: c.name }) })),
						...(customShows?.length ? ["-" as const] : []),
						{ label: t("rbCustomShowEdit"), run: () => dlg("custom") },
					])} />
			</Grp>
			<Grp label={t("rbSetUp")}>
				<Big icon={<Icon><rect x="2" y="3" width="12" height="8.5" rx="1" /><path d="M5 14h6M8 11.5V14M10.5 6.5l1.5 1.5M6 7.2l1.6 1.6 3-3" /></Icon>} label={t("rbShowSetup")} onClick={() => dlg("setup")} />
				<Big icon={<Icon d="M2 8s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4zM3 13L13 3" />} label={t("skipSlide")} pressed={skip} onClick={() => st().toggleSkip(st().current)} />
				<Big icon={<Icon><circle cx="8" cy="8.5" r="5" /><path d="M8 5.5v3l2 1.3M6.5 2h3" /></Icon>} label={t("rbRehearse")} title={t("rbRehearseHint")} onClick={() => startShow(0, false, { rehearse: true })} />
				<Col>
					{/* 시간 사용 — 「슬라이드 쇼 설정 › 화면 전환」의 「설정된 시간 사용」과 같은 값 */}
					<label className="rb-check"><input type="checkbox" checked={!manual} onChange={(e) => void st().editDeck((d) => {
						const show = { ...(d.show || {}), manual: e.target.checked ? undefined : true };
						if (show.manual === undefined) delete show.manual;
						return { ...d, show };
					})} />{t("rbUseTimings")}</label>
				</Col>
			</Grp>
			{/* PowerPoint 「모니터」 묶음 — 발표자 보기를 켜고 모니터가 둘 이상이면 고른 모니터에 보는 사람 화면을 띄운다 (audience.rs) */}
			<Grp label={t("rbMonitors")}>
				<Col>
					{!remote && (
						<span className="rb-dim" title={t("rbMonitorHint")}>
							<span>{t("rbMonitor")}</span>
							<button className="wide rb-drop" aria-haspopup="menu" onClick={(e) => void pickMonitor(e)}><span>{monitorLabel}</span><Caret /></button>
						</span>
					)}
					<label className="rb-check" title={t("rbUsePresenterHint")}><input type="checkbox" checked={usePresenter} onChange={(e) => setUsePresenter(e.target.checked)} />{t("rbUsePresenter")}</label>
				</Col>
			</Grp>
		</>
	);
}

/** 검토 — 맞춤법은 Claude 에게 맡긴다(한글 맞춤법 · 띄어쓰기). 점검 · 변경 기록은 제목 줄의 창을 연다 */
export function ReviewTab({ t, info }: Ctx) {
	const versions = useDeck((s) => s.versions.length);
	const spell = (all: boolean) => void st().send(all ? tNow("rbSpellAll") : `@${st().current + 1} ${tNow("rbSpellOne")}`);
	return (
		<>
			<Grp label={t("rbProofing")}>
				<Big icon={<Icon d="M2.5 11L5 4l2.5 7M3.4 8.7h3.2M9 9.5l2 2 3.5-4.5" />} label={t("rbSpell")} title={t("rbSpellHint")}
					menu={(e) => openMenu(e, [
						{ label: t("rbSpellThis").replace("{n}", String(st().current + 1)), run: () => spell(false) },
						{ label: t("rbSpellEvery").replace("{n}", String(st().deck?.slides.length || 0)), run: () => spell(true) },
					])} />
			</Grp>
			<Grp label={t("rbAccess")}>
				<Big icon={<Icon><circle cx="8" cy="8" r="5.5" /><path d="M5.5 8.2l1.8 1.8 3.4-3.8" /></Icon>} label={t("audit")} onClick={() => appCmd("audit")} />
				{/* 대체 텍스트 (2026.12.01) — 고른 그림 · 도형 · 차트의 설명. PPTX 의 대체 텍스트 · 장식용 표시가 된다 */}
				<Big icon={<Icon><rect x="2" y="3" width="12" height="10" rx="1" /><path d="M4.5 10l2-4 2 4M5.2 8.6h2.6M10 6v4M10 10h2" /></Icon>} label={t("rbAltText")} disabled={!info}
					onClick={() => useFind.getState().show("alt")} />
			</Grp>
			{/* 언어 › 번역 (2026.12.02) — 맞춤법 검사처럼 Claude 에게 맡긴다 */}
			<Grp label={t("rbLanguage")}>
				<TranslatePop t={t} />
			</Grp>
			{/* Claude 의견 — PowerPoint 검토 탭의 「메모」 자리 (2026.12.01 그리기 탭에서 옮겨 왔다) */}
			<MarkGroups t={t} />
			{/* 슬라이드 상태 (작성 중 · 검토 요청 · 확정): Figma 「Ready for dev」. 쪽 목록에서 여러 장 골랐으면 고른 쪽 모두 (2026.12.04 · 전에는 쪽 목록 우클릭 · 상태 표뿐이었다) */}
			<Grp label={t("statusGrp")}>
				<Big icon={<Icon><rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M5 8.2l2 2 4-4.4" /></Icon>} label={t("statusMenu")}
					menu={(e) => openMenu(e, statusItems(pickedIds(), t).sub)} />
			</Grp>
			<Grp label={t("compare")}>
				<Big icon={<Icon><rect x="1.5" y="3.5" width="6" height="9" rx="1" /><rect x="8.5" y="3.5" width="6" height="9" rx="1" /></Icon>} label={t("compare")} title={t("compareHint")} disabled={versions < 2} onClick={() => void st().startCompare()} />
				<Big icon={<Icon><circle cx="8" cy="8" r="5.5" /><path d="M8 5v3.2l2 1.3" /></Icon>} label={t("versions")} onClick={() => appCmd("history")} />
			</Grp>
		</>
	);
}

/** 번역할 언어 단추 — 그 밖의 언어는 칸에 적는다 */
const LANGS: Key[] = ["lang_ko", "lang_en", "lang_ja", "lang_zh"];
/** 번역 — 범위(이 슬라이드 · 모든 슬라이드)와 언어를 골라 Claude 에게 요청 글을 보낸다. 배치 · 서식은 그대로 두고, 글이 늘어 넘치면 자동 맞춤을 쓰라고 함께 적는다 */
function TranslatePop({ t }: Pick<Ctx, "t">) {
	const [all, setAll] = useState(false);
	const [other, setOther] = useState("");
	const go = (lang: string, close: () => void) => {
		const name = lang.trim();
		if (!name) return;
		void st().send(all ? tNow("rbTlAll").replace("{lang}", name) : `@${st().current + 1} ${tNow("rbTlOne").replace("{lang}", name)}`);
		setOther("");
		close();
	};
	return (
		<Pop label={t("rbTranslateHint")} big={t("rbTranslate")} icon={<Icon d="M2.5 3.5h6.5M5.75 2v1.5M3.5 3.5c.6 2.2 2.3 3.8 4.5 4.8M8 3.5c-.6 2.2-2.3 3.8-4.5 4.8M8.5 14l2.75-6.5L14 14M9.4 11.9h3.7" />}>
			{(close) => (
				<div className="rb-tr">
					<h4>{t("rbTlScope")}</h4>
					<label className="rb-check"><input type="radio" name="tr-scope" checked={!all} onChange={() => setAll(false)} />{t("rbTlThis").replace("{n}", String(st().current + 1))}</label>
					<label className="rb-check"><input type="radio" name="tr-scope" checked={all} onChange={() => setAll(true)} />{t("rbTlEvery").replace("{n}", String(st().deck?.slides.length || 0))}</label>
					<h4>{t("rbTlTo")}</h4>
					<div className="rb-row">
						{LANGS.map((k) => <button key={k} className="wide" onClick={() => go(tNow(k), close)}>{t(k)}</button>)}
					</div>
					<div className="rb-row">
						<input value={other} placeholder={t("rbTlOtherPh")} aria-label={t("rbTlOther")} title={t("rbTlOther")}
							onChange={(e) => setOther(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") go(other, close); if (e.key !== "Escape") e.stopPropagation(); }} />
						<button className="wide" disabled={!other.trim()} onClick={() => go(other, close)}>{t("rbTlGo")}</button>
					</div>
				</div>
			)}
		</Pop>
	);
}

// 확대/축소 목록 — PowerPoint 「확대/축소」 창의 값
const ZOOM_LIST = [4, 2, 1, 0.66, 0.5, 0.33];

/** 보기 */
export function ViewTab({ t }: Ctx) {
	const flow = useDeck((s) => s.flow);
	const outline = useOutline((s) => s.on);
	const tone = useView((s) => s.tone);
	const setTone = useView((s) => s.setTone);
	const { zoom, notes, setZoom, toggleNotes } = useView();
	const guides = useGuides();
	const grid = useGrid();
	return (
		<>
			<Grp label={t("rbPresViews")}>
				<Big icon={<Icon><rect x="1.5" y="2.5" width="3.5" height="11" rx=".5" /><rect x="6.5" y="2.5" width="8" height="8" rx=".5" /><path d="M6.5 12.5h8" /></Icon>} label={t("rbNormal")} pressed={!flow && !outline} onClick={() => setViewMode("normal")} />
				<Big icon={<Icon><path d="M2.5 3.5h3M2.5 8h3M2.5 12.5h3M7.5 3.5h6M9.5 6h4M7.5 8h6M9.5 10.5h4M7.5 12.5h6" /></Icon>} label={t("olTitle")} title={t("olHint")} pressed={outline && !flow} onClick={() => setViewMode("outline")} />
				<Big icon={<Icon><rect x="3.5" y="1.5" width="9" height="5.5" rx=".5" /><rect x="3.5" y="9" width="9" height="5.5" rx=".5" /></Icon>} label={t("flow")} title={`${t("flow")} (S)`} pressed={flow} onClick={() => setViewMode("flow")} />
				<Big icon={<Icon><rect x="1.5" y="2.5" width="13" height="10" rx="1" /><path d="M1.5 10.5h13M7 5l2.5 1.5L7 8z" /></Icon>} label={t("rdTitle")} title={t("rdHint")} onClick={startReading} />
			</Grp>
			{/* 마스터 보기 — 덱 전체의 색 · 글꼴 · 글자 크기 · 여백 (SlideMaster.tsx). 공유 덱 창에서는 theme.css 를 쓰지 못한다 */}
			{!remote && (
				<Grp label={t("rbMasterViews")}>
					<Big icon={<Icon><rect x="2" y="2.5" width="12" height="9" rx="1" /><path d="M2 5.5h12M4.5 14h7M8 11.5V14" /></Icon>} label={t("msTitle")} onClick={() => appCmd("slideMaster")} />
				</Grp>
			)}
			{/* 컬러/회색조 — 화면에만 건다. 회색조로 인쇄될 모양을 미리 본다 (2026.12.01 · 흑백은 2026.12.04 뺐다) */}
			<Grp label={t("rbToneGrp")}>
				<Col>
					{(["color", "gray"] as const).map((k) => (
						<label key={k} className="rb-check"><input type="radio" name="rb-tone" checked={tone === k} onChange={() => setTone(k)} />{t(`tone_${k}` as Key)}</label>
					))}
				</Col>
			</Grp>
			<Grp label={t("rbShowGrp")}>
				{/* PowerPoint 「표시」: 눈금자 · 눈금선 · 안내선. 간격 · 맞춤 · 안내선 더하기는 「눈금 및 안내선」 메뉴 (2026.12.01) */}
				<Col>
					<label className="rb-check"><input type="checkbox" checked={grid.ruler} onChange={(e) => grid.set({ ruler: e.target.checked })} />{t("rbRuler")}</label>
					<label className="rb-check"><input type="checkbox" checked={grid.grid} onChange={(e) => grid.set({ grid: e.target.checked })} />{t("rbGridlines")}</label>
					<label className="rb-check"><input type="checkbox" checked={guides.on} onChange={(e) => guides.set(e.target.checked)} />{t("rbGuides")}</label>
				</Col>
				<Col>
					<label className="rb-check"><input type="checkbox" checked={notes} onChange={toggleNotes} />{t("notes")}</label>
					{/* 새 안내선은 쪽 가운데에(이미 있으면 1cm 옆). 거기서 끌어 옮긴다. 무대 빈 곳 우클릭과 같은 항목 (Rulers.tsx guideItems) */}
					<button className="wide" aria-haspopup="menu" title={t("rbGridSet")} onClick={(e) => openMenu(e, guideItems(t, null, true))}><Icon><path d="M2.5 2.5h11v11h-11zM6.2 2.5v11M9.8 2.5v11M2.5 6.2h11M2.5 9.8h11" /></Icon>{t("rbGridSet")}<Caret /></button>
				</Col>
			</Grp>
			<Grp label={t("rbZoomGrp")}>
				<Big icon={<Icon><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5l3 3M5 7h4M7 5v4" /></Icon>} label={t("rbZoomGrp")}
					menu={(e) => openMenu(e, ZOOM_LIST.map((z) => ({ label: `${Math.round(z * 100)}%`, checked: zoom != null && Math.abs(zoom - z) < 0.005, run: () => setZoom(z) })))} />
				<Big icon={<Icon d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />} label={t("rbFit")} title={t("zoomFit")} pressed={zoom == null} onClick={() => setZoom(null)} />
			</Grp>
		</>
	);
}

// Claude 가 지금 손대는 자리를 슬라이드 위에 (상태: lib/live.ts)
//
//   ClaudeMarks   무대 슬라이드 위 — 교정 쪽지. 바뀔 요소를 흐리게 누르고 그 안에 「→ 새 글」이 흘러나온다. 고침마다 차례 번호
//                 (점검 표시와 같은 「테두리 + 번호」 문법). 읽는 동안은 훑는 선, 얹힌 뒤에는 바뀐 요소가 잠깐 빛난다
//   ClaudeStatus  무대 왼쪽 위 한 줄 — 이 쪽의 상태(읽는 중 · 고치는 중 · n곳 고침 · 끝나면 반영 · n곳 바뀜). 다른 쪽을 만지면 그 쪽으로 가는 단추
//   useClaudeRail 쪽 목록 — 번호 칸의 ✻ 와 미리보기 테두리
//
// 2026.12.01 : 보내고 나면 대화 칸의 점 하나뿐이라 슬라이드만 보고는 Claude 가 일하는지 · 어디를 고치는지 알 수 없었다.
//              턴은 작업 사본에서 돌아 무대 쪽은 턴이 끝나야 바뀐다 — 그래서 고치는 동안은 옛 쪽 위에 「여기를 이렇게」를 보이고, 얹힌 뒤 바뀐 자리를 빛낸다.
// 2026.12.01 : 말풍선을 요소 위에 띄웠더니 고치지 않는 이웃 글(카드의 수치)을 덮었다. 새 글은 바뀔 요소 안에 쓰고(어차피 바뀔 자리다),
//              쪽 단위 상태는 슬라이드 밖 무대 머리로 뺐다. 슬라이드 위에는 고치는 자리만 남는다
import { type RefObject, useEffect, useMemo, useState } from "react";
import { ask } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";
import { type Mark, hintsOf, isTheme, typing, useLive } from "../lib/live";
import { useDeck } from "../lib/store";

type Box = { x: number; y: number; w: number; h: number };
const PAD = 4;
/** 쪽지를 요소 안에 쓰기에 요소가 너무 낮으면(한 줄짜리 작은 글) 요소 밑에 단다 */
const NOTE_H = 22;
/** 쪽지 두 줄에 드는 글자 수 — 한글 한 자가 12px 글씨에서 11px 남짓. 영문은 더 들어가 한 줄 반쯤에서 끝난다 */
const perNote = (w: number) => Math.max(16, Math.floor(((w - 32) / 11) * 2));

/** 이 쪽에 걸친 표시 — 이 쪽 파일을 만지는 것과 프레젠테이션 전체 꾸밈(theme.css)을 만지는 것 */
const onFile = (m: Mark, file: string) => m.file === file || isTheme(m.file);
const isEdit = (m: Mark) => m.verb !== "read";

const VERB: Record<Mark["verb"], Key> = { read: "claudeReading", edit: "claudeEditing", write: "claudeWriting" };

export function ClaudeMarks({ file, scale, win, winN }: { file: string; scale: number; win: RefObject<Window | null>; winN: number }) {
	const marks = useLive((s) => s.marks);
	const fresh = useLive((s) => s.fresh.find((f) => f.file === file));
	const here = useMemo(() => marks.filter((m) => onFile(m, file)), [marks, file]);
	const reading = here.some((m) => m.verb === "read" && m.file === file);
	// 차례 번호는 이 턴에서 이 쪽을 고친 차례 — 최근 여덟까지만 그린다 (한 턴에 수십 곳을 고치면 테두리가 쪽을 덮는다)
	const all = here.filter(isEdit);
	const edits = all.slice(-8);
	const base = all.length - edits.length;
	const writing = edits.find((m) => m.verb === "write" && m.file === file);

	// 찾을 묶음 — old_string 이 다 온 고침마다, 그리고 반영 빛. 글이 같으면 다시 묻지 않는다 (new_string 이 흐르는 동안은 그대로)
	const want = useMemo(() => {
		const g: { key: string; texts: string[]; sels: string[] }[] = [];
		for (const m of edits) if (m.verb === "edit" && m.old) g.push({ key: m.id, ...hintsOf(m.old) });
		if (fresh && !fresh.whole) fresh.neu.forEach((n, i) => g.push({ key: "fresh" + i, ...hintsOf(n) }));
		return g.filter((x) => x.texts.length || x.sels.length);
	}, [edits.map((m) => m.id + (m.old ? "+" : "")).join(","), fresh]);
	const wantKey = JSON.stringify(want);
	const [boxes, setBoxes] = useState<Record<string, Box[]>>({});
	// 손으로 옮기고 크기를 바꿔도 무대 창은 다시 읽히지 않는다 (store liveOut) — 쪽 파일이 바뀌면 다시 잰다
	const rev = useDeck((s) => { const sl = s.deck?.slides.find((x) => x.file === file); return sl ? s.rev[sl.id] || 0 : 0; });
	useEffect(() => {
		const w = win.current;
		if (!w || !want.length) return void setBoxes({});
		let live = true;
		ask<{ groups?: Box[][] }>(w, { t: "claudeFind", groups: want.map(({ texts, sels }) => ({ texts, sels })) }, 3000)
			.then((r) => { if (live) setBoxes(Object.fromEntries(want.map((g, i) => [g.key, r.groups?.[i] || []]))); })
			.catch(() => {});
		return () => { live = false; };
	}, [wantKey, winN, rev]);

	if (!reading && !edits.length && !fresh) return null;
	const px = (b: Box) => ({ left: b.x * scale - PAD, top: b.y * scale - PAD, width: b.w * scale + PAD * 2, height: b.h * scale + PAD * 2 });
	// 자리를 못 찾은 고침(서식만 · 아직 old 가 덜 옴)의 쪽지는 쪽 왼쪽 위에 — 하나만
	let loose: Mark | undefined;

	return (
		<div className="claude-marks" aria-hidden>
			{reading && <i className="cl-scan" />}
			{writing && <i className={"cl-whole" + (writing.end ? " done" : " on")} />}
			{fresh?.whole && <i className="cl-whole fresh" />}
			{edits.map((m, k) => {
				const bs = boxes[m.id] || [];
				if (!bs.length) {
					if (!m.end && m.verb === "edit" && typing(m.neu)) loose = m;
					return null;
				}
				return bs.map((b, j) => {
					const p = px(b);
					const low = p.height < NOTE_H + 8;
					// 쪽지 폭 — 요소 안에 머문다(옆 카드를 덮지 않게). 요소가 좁으면(짧은 제목 · 수치) 밖으로 넓힌다.
					// 두 줄까지 접히고, 넘치면 앞을 버린다 (방금 쓴 끝 글자가 늘 보이게)
					const w = p.width >= 192 ? p.width - 12 : 280;
					const typed = m.end ? "" : typing(m.neu, perNote(w));
					return (
						<i key={`${m.id}-${j}`} className={"cl-box" + (m.end ? " done" : " on")} style={p}>
							{j === 0 && <b className="cl-no">{base + k + 1}</b>}
							{j === 0 && typed && (
								<span className={"cl-note" + (low ? " below" : "")} style={{ width: "max-content", maxWidth: w }}>
									<em>→</em>{typed}<i className="cl-caret" />
								</span>
							)}
						</i>
					);
				});
			})}
			{loose && <span className="cl-note loose"><em>→</em>{typing(loose.neu, perNote(360))}<i className="cl-caret" /></span>}
			{fresh && !fresh.whole && fresh.neu.map((_, i) => (boxes["fresh" + i] || []).map((b, j) => <i key={`f${i}-${j}`} className="cl-box fresh" style={px(b)} />))}
		</div>
	);
}

/** 무대 왼쪽 위 한 줄 — 이 쪽에서 Claude 가 하는 일. 보고 있지 않은 쪽을 만지는 중이면 그 쪽으로 가는 단추 */
export function ClaudeStatus({ file }: { file: string }) {
	const t = useT();
	// 고르는 값이 글이라 새 글자가 흐를 때(neu)는 다시 그리지 않는다 — 다만 새로 쓰는 쪽은 그 글을 여기 흘린다
	const key = useLive((s) => {
		const here = s.marks.filter((m) => onFile(m, file));
		const open = [...here].reverse().find((m) => !m.end);
		const done = here.filter((m) => isEdit(m) && m.end && !isTheme(m.file)).length;
		const away = [...s.marks].reverse().find((m) => !m.end && m.file && !onFile(m, file));
		const fr = s.fresh.find((f) => f.file === file);
		if (open) return ["open", open.verb, isTheme(open.file) ? "theme" : "", done, open.verb === "write" ? typing(open.neu, 40) : ""].join("|");
		if (away) return ["away", away.verb, away.file].join("|");
		if (done) return ["done", done].join("|");
		if (fr) return ["fresh", fr.whole ? "whole" : fr.neu.length, fr.at].join("|");
		return "";
	});
	const slides = useDeck((s) => s.deck?.slides);
	if (!key || !slides) return null;
	const [k, a, b, c, d] = key.split("|");
	const who = <b className="cl-who" aria-hidden>✻</b>;
	if (k === "away") {
		const i = slides.findIndex((s) => s.file === b);
		if (i < 0) return null;
		return (
			<button className="claude-status away" onClick={() => useDeck.getState().setCurrent(i)} title={t("claudeGoThere")}>
				{who}<span className="cl-what">{t("claudeAtSlide").replace("{no}", String(i + 1))} {t(VERB[a as Mark["verb"]])}</span><span className="cl-go" aria-hidden>›</span>
			</button>
		);
	}
	const line = k === "open" ? (b === "theme" ? t("claudeTheme") : t(VERB[a as Mark["verb"]]))
		: k === "done" ? t("claudeEdited").replace("{n}", a)
		: k === "fresh" ? (a === "whole" ? t("claudeFreshWhole") : t("claudeFresh").replace("{n}", a))
		: "";
	return (
		<div key={k === "fresh" ? key : k} className={"claude-status " + k} role="status">
			{who}<span className="cl-what">{line}</span>
			{k === "open" && +c > 0 && <span className="cl-sub">{t("claudeEditedSoFar").replace("{n}", c)}</span>}
			{k === "open" && d && <span className="cl-typed">{d}<i className="cl-caret" /></span>}
		</div>
	);
}

export type RailState = "read" | "edit" | "done" | "fresh";
/** 쪽 목록 — 파일마다 지금 상태. 고르는 값이 글이라 흘러오는 글자(neu)가 바뀔 때는 다시 그리지 않는다 */
export function useClaudeRail(): Map<string, RailState> {
	const key = useLive((s) => {
		const out = new Map<string, RailState>();
		const rank: Record<RailState, number> = { fresh: 0, done: 1, read: 2, edit: 3 };
		const put = (f: string | undefined, v: RailState) => { if (f && !isTheme(f) && (!out.has(f) || rank[v] > rank[out.get(f)!])) out.set(f, v); };
		for (const f of s.fresh) put(f.file, "fresh");
		for (const m of s.marks) put(m.file, m.verb === "read" ? "read" : m.end ? "done" : "edit");
		return [...out].map(([f, v]) => `${f}|${v}`).join("\n");
	});
	return useMemo(() => new Map(key ? key.split("\n").map((x) => x.split("|") as [string, RailState]) : []), [key]);
}

export const RAIL_LABEL: Record<RailState, Key> = { read: "claudeReading", edit: "claudeEditing", done: "claudeEditedRail", fresh: "claudeFreshRail" };

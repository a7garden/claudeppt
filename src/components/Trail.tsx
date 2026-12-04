// 작업 과정 — 턴의 요청과 답 사이에 Claude 가 한 일을 시간순으로 그린다 (단계는 trail.ts 가 모은다).
//   도는 중: 끝난 단계는 흐린 줄로 쌓이고, 맨 아래 한 줄이 「지금 하는 일 · 걸린 시간」이다. 생각 중이면 그 아래 생각 글이 세 줄 창으로 흐른다.
//   끝나면: 「생각 6초 · 읽음 4 · 고침 2 · 0:41」 한 줄로 접힌다. 결과(답 · 고친 슬라이드)가 앞에 서고 과정은 펼쳐 본다. 실패한 턴은 펼친 채로 둔다.
// 대상은 파일 이름이 아니라 슬라이드 번호로 — 누르면 그 슬라이드로 간다.
// 2026.12.01 : 보내고 첫 글자가 올 때까지 뛰는 점 하나만 보여, Claude 가 일하는지 멈췄는지 알 수 없었다.
import { memo, useEffect, useState } from "react";
import { slideRefKey, slideRefs } from "../lib/headerFooter";
import { type Key, useT } from "../lib/i18n";
import { useDeck, type Turn } from "../lib/store";
import { type Row, type Verb, clock, openStep, rows, tally, verbOf } from "../lib/trail";

/** 1초마다 다시 그린다 — 도는 턴의 시계만 */
function useNow(on: boolean) {
	const [now, setNow] = useState(Date.now());
	useEffect(() => {
		if (!on) return;
		const k = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(k);
	}, [on]);
	return now;
}

const VERB: Record<Verb, [live: Key | null, done: Key | null]> = {
	read: ["trailRead", "trailReadDone"],
	edit: ["trailEdit", "trailEditDone"],
	find: ["trailFind", "trailFindDone"],
	look: ["trailLook", "trailLookDone"],
	check: ["trailCheck", "trailCheckDone"],
	web: ["trailWeb", "trailWebDone"],
	other: [null, null],
};

export const Trail = memo(function Trail({ turn }: { turn: Turn }) {
	const t = useT();
	const live = turn.status === "running";
	const now = useNow(live);
	// 끝난 턴은 접어 둔다. 실패한 턴은 어디서 막혔는지 보이게 편다
	const [open, setOpen] = useState<boolean | null>(null);
	const shown = open ?? (live || turn.status === "failed");
	const trail = turn.trail;
	if (!trail || (!live && !trail.some((s) => s.k !== "say"))) return null;
	const start = turn.startedAt ?? trail[0]?.at ?? turn.at;
	const took = (turn.endedAt ?? now) - start;
	const sec = (ms: number) => t("trailSec").replace("{n}", String(Math.max(1, Math.round(ms / 1000))));
	const list = rows(trail);
	const cur = openStep(trail);

	if (!live && !shown) {
		const c = tally(trail);
		const bits = [
			c.think >= 1000 ? t("trailThought").replace("{s}", sec(c.think)) : "",
			c.read ? `${t("trailReadDone")} ${c.read}` : "",
			c.edit ? `${t("trailEditDone")} ${c.edit}` : "",
			c.look ? `${t("trailLookDone")} ${c.look}` : "",
			c.fail ? `${t("trailFail")} ${c.fail}` : "",
		].filter(Boolean);
		return (
			<button className="trail-sum" onClick={() => setOpen(true)} aria-expanded={false} title={t("trailShow")}>
				<Chevron />
				<span>{bits.length ? bits.join(" · ") : t("trailSteps")}</span>
				{turn.endedAt && <span className="mono">{clock(took)}</span>}
			</button>
		);
	}

	// 지금 하는 일 — 하는 중인 단계, 없으면 단계 사이(다음 할 일을 정하는 중) · 아직 아무 소식이 없으면 시작하는 중
	const nowLabel = !cur ? (trail.some((s) => s.k !== "phase") ? t("trailNext") : turn.phase || t("trailBoot"))
		: cur.k === "say" ? t("trailWriting")
		: cur.k === "think" ? t("trailThinking")
		: cur.k === "phase" ? cur.label
		: null;
	return (
		<div className="trail" aria-label={t("trailSteps")}>
			{!live && (
				<button className="trail-sum open" onClick={() => setOpen(false)} aria-expanded={true} title={t("trailHide")}>
					<Chevron open /><span>{t("trailSteps")}</span>{turn.endedAt && <span className="mono">{clock(took)}</span>}
				</button>
			)}
			<ol>
				{list.map((r, i) => {
					// 앱이 하던 일(반영 · 표시 그림)은 끝나면 줄에서 뺀다 — 결과는 끝줄 · 답이 말한다
					if (r.k === "phase") return null;
					const isLive = live && r.end == null;
					// 맨 아래 「지금」 줄이 하는 중인 단계를 그리므로 여기서는 끝난 단계만. 도구는 지금 줄에 대상까지 함께 보인다
					if (isLive) return null;
					return <RowView key={i} row={r} sec={sec} />;
				})}
				{live && (
					<li className="now" role="status">
						<i className="mk" aria-hidden />
						{cur?.k === "tool" ? <ToolText row={{ k: "tool", verb: verbOf(cur.name), at: cur.at, files: cur.file ? [cur.file] : [], nos: cur.nos ?? [], note: cur.note, query: cur.query, err: false, n: 1 }} live name={cur.name} /> : (
							<span className="what">
								<b>{nowLabel}</b>
								{cur?.k === "think" && cur.tokens ? <span className="sub">{t("trailTokens").replace("{n}", String(cur.tokens))}</span> : null}
							</span>
						)}
						<span className="clock mono">{clock(took)}</span>
						{cur?.k === "think" && cur.text.trim() && <Thought text={cur.text} live />}
					</li>
				)}
			</ol>
		</div>
	);
});

/** 끝난 단계 한 줄 */
function RowView({ row, sec }: { row: Row; sec: (ms: number) => string }) {
	const t = useT();
	const [open, setOpen] = useState(false);
	if (row.k === "think") {
		const has = !!row.text.trim();
		const label = t("trailThought").replace("{s}", sec((row.end ?? row.at) - row.at));
		return (
			<li className="think">
				<i className="mk" aria-hidden />
				{has ? (
					<button className="what" onClick={() => setOpen(!open)} aria-expanded={open} title={t("trailOpenThought")}>
						<b>{label}</b><Chevron open={open} />
					</button>
				) : <span className="what"><b>{label}</b></span>}
				{open && <Thought text={row.text} />}
			</li>
		);
	}
	if (row.k !== "tool") return null;
	return (
		<li className={row.err ? "fail" : ""}>
			<i className="mk" aria-hidden />
			<ToolText row={row} />
		</li>
	);
}

/** 도구 줄의 글 — 동사 · 대상(슬라이드 칩) · 찾은 말 · 고친 뒤 글 */
function ToolText({ row, live, name }: { row: Extract<Row, { k: "tool" }>; live?: boolean; name?: string }) {
	const t = useT();
	const refs = slideRefs(useDeck((s) => slideRefKey(s.deck)));
	const setCurrent = useDeck((s) => s.setCurrent);
	const keys = VERB[row.verb];
	const key = live ? keys[0] : keys[1];
	const verb = key ? t(key) : name || "";
	// 대상 — 쪽 파일은 슬라이드 번호(누르면 그 쪽으로), 덱 목차 · 공통 서식은 이름, 그 밖은 파일 이름
	// 찾기는 찾은 말이 요점이다 — 찾은 폴더(slides)는 보이지 않는다
	const byFile = (row.verb === "find" ? row.files.filter((f) => refs.some((s) => s.file === f)) : row.files).map((f) => {
		const i = refs.findIndex((s) => s.file === f);
		if (i >= 0) return { key: f, no: i + 1, label: t("slideNo").replace("{n}", String(i + 1)), go: () => setCurrent(i) };
		if (f === "deck.json") return { key: f, label: t("trailDeck") };
		if (f.endsWith(".css")) return { key: f, label: t("trailTheme") };
		return { key: f, label: f.split("/").pop() || f };
	});
	// 턴 도구는 슬라이드 번호로 부른다 (그려 봄 · 점검함). 그 순간의 번호라 지금 목록과 어긋날 수 있어도 대개 같다
	const byNo = row.nos.filter((n) => n >= 1 && n <= refs.length).map((n) => ({ key: "#" + n, no: n, label: t("slideNo").replace("{n}", String(n)), go: () => setCurrent(n - 1) }));
	const targets = [...byFile, ...byNo];
	const more = targets.length > 4 ? targets.length - 4 : 0;
	// 슬라이드가 둘 이상이면 「슬라이드」를 한 번만 쓰고 번호 칩을 늘어놓는다 — 좁은 대화칸에서 「슬라이드 1 슬라이드 2 …」가 줄을 넘겼다
	const many = targets.filter((x) => x.no).length > 1;
	return (
		<span className="what">
			<b>{verb}</b>
			{many && <span className="sub">{t("slides")}</span>}
			{targets.slice(0, 4).map((x) => x.go
				? <button key={x.key} className="tgt" onClick={x.go} title={x.key}>{many ? x.no : x.label}</button>
				: <span key={x.key} className="tgt" title={x.key}>{x.label}</span>)}
			{more > 0 && <span className="sub">+{more}</span>}
			{row.query && <span className="sub q">{row.query}</span>}
			{row.note && <span className="note" title={row.note}>{row.note}</span>}
			{row.n > row.files.length && row.files.length > 0 && <span className="sub">×{row.n}</span>}
			{row.err && <span className="sub bad">{t("trailFail")}</span>}
		</span>
	);
}

/** 생각 글. 도는 중이면 마지막 세 줄만 흐르게(위가 흐려진다), 끝난 것은 펼친 전문 */
function Thought({ text, live }: { text: string; live?: boolean }) {
	return <div className={"thought" + (live ? " live" : "")}><div>{text.trim()}</div></div>;
}

function Chevron({ open }: { open?: boolean }) {
	return (
		<svg className={"chev" + (open ? " open" : "")} width="10" height="10" viewBox="0 0 10 10" aria-hidden>
			<path d="M3.5 2 6.5 5l-3 3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
		</svg>
	);
}

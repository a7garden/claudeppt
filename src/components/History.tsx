// 변경 기록 — 제목 줄의 줄 이름(줄기 · 가지 · 변경 번호)을 누르면 편다. 줄기 · 가지 · 보류의 변경을 그래프 하나로 (branch.rs vcs_graph).
//   갈래로 보기    세로 줄이 줄기 · 가지 · 보류. 갈라진 자리와 합친 자리가 선으로 보인다
//   사람별로 보기  세로 줄이 사람. 담당이 나뉜 덱에서 누가 언제 무엇을 했는지
//   점 색은 사람마다 — 아래 사람 목록을 누르면 그 사람 것만 진하게
//   행을 누르면 그때를 무대에서 보고, 우클릭은 비교 · 되돌리기 · 여기서 가지 만들기 · (가지 · 보류의 끝이면) 그 줄 다루기
//   브랜치 목록   메인에서 열면 그래프 위에 브랜치마다 한 줄 · 열기 · 병합 · 닫기
// 2026.11.30 : 브랜치 열기 · 병합 · 닫기가 그래프에서 그 브랜치 끝 행을 우클릭해야만 나왔다. 브랜치가 있다는 것도, 어디서 다루는지도 보이지 않아
//              메인에서는 목록으로 늘 보인다. 우클릭 메뉴는 그대로 둔다
// 2026.11.27 : 판 목록(목록뿐, 본 줄만)을 이것으로 바꿨다 — 가지 · 보류 · 사람이 섞이면 목록으로는 어느 줄의 일인지 보이지 않는다.
//              「판」은 이제 사용자가 내는 확정본(PPTX)만 뜻한다. 고칠 때마다 쌓이는 것은 「변경」이다
// 2026.12.02 : 「버전 저장」을 내보내기 상자에서 여기로 옮겼다 (VersionForm). 버전은 지금 변경에 이름 · 설명을 붙이는 일이고 PPTX 를 만들지 않는다.
//              이름 · 설명은 열 때 연결된 엔진에 물어 제안을 받는다 (suggest.ts)
import { open as pickDir, save } from "@tauri-apps/plugin-dialog";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Commit, type GraphHead, type GraphNode, join } from "../lib/api";
import { lanes } from "../lib/graph";
import { useT } from "../lib/i18n";
import { useDeck, verOf } from "../lib/store";
import { type NameSuggestion, stopSuggest, suggestVersion } from "../lib/suggest";
import { remote } from "../lib/transport";
import { openMenu } from "./ContextMenu";
import { TrustLine } from "./Trust";

const ROW = 30;
const COL = 14;
/** 사람 색 — 밝은 바탕 · 어두운 바탕 모두에서 점으로 읽히는 중간 밝기, 서로 헷갈리지 않는 색만. 이름 없는 변경(ClaudePPT · 바깥 CLI)은 흐린 색 */
const PEOPLE = ["#3b82f6", "#e5484d", "#12a594", "#e5a000", "#8e4ec6", "#d6409f", "#8d6e4f", "#5b6b7f"];
const NOBODY = "ClaudePPT";

type Graph = { nodes: GraphNode[]; heads: GraphHead[] };
type Ask = { kind: "sian"; from?: string } | { kind: "send" } | { kind: "fetch"; from: string };
/** 넣기 · 줄기 받기가 겹쳤다 — 겹친 곳을 어느 쪽 것으로 할지 사람이 고른다 */
type Clash = { kind: "merge" | "update"; id: string };

export function History({ onClose }: { onClose: () => void }) {
	const t = useT();
	const dir = useDeck((s) => s.dir);
	const line = useDeck((s) => s.line);
	const versions = useDeck((s) => s.versions);
	const sians = useDeck((s) => s.sians);
	const holds = useDeck((s) => s.holds);
	const deck = useDeck((s) => s.deck);
	const preview = useDeck((s) => s.preview);
	const running = useDeck((s) => s.running);
	const [g, setG] = useState<Graph | null>(null);
	const [mode, setMode] = useState<"line" | "people">("line");
	const [who, setWho] = useState<string | null>(null);
	const [ask, setAsk] = useState<Ask | null>(null);
	const [name, setName] = useState("");
	const [clash, setClash] = useState<Clash | null>(null);
	const [busy, setBusy] = useState(false);
	const [dropSure, setDropSure] = useState<string | null>(null);
	const [ver, setVer] = useState(false);
	const releases = useDeck((s) => s.releases);
	const ref = useRef<HTMLDivElement>(null);
	const main = line?.main ?? dir;
	const head = versions[0];
	const st = useDeck.getState();

	useEffect(() => {
		let live = true;
		// 공유 덱 창(팀원)은 그래프를 읽지 못한다 — 덱 주인이 올려 준 줄기의 변경 목록으로 한 줄만 그린다
		const flat = (): Graph => ({
			nodes: versions.map((c, i) => ({ hash: c.hash, short: c.short, parents: versions[i + 1] ? [versions[i + 1].hash] : [], author: c.author, date: c.date, subject: c.subject, tags: c.tags })),
			heads: head ? [{ kind: "main", id: "main", name: "main", hash: head.hash }] : [],
		});
		if (remote) setG(flat());
		else api.graph(main, 300).then((x) => { if (live) setG(x); }, () => { if (live) setG(flat()); });
		return () => { live = false; };
	}, [main, head?.hash, sians.map((x) => x.hash).join(), holds.length]);
	useEffect(() => {
		const k = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".stamp, .ctx")) onClose(); };
		const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
		addEventListener("mousedown", k);
		addEventListener("keydown", esc);
		return () => { removeEventListener("mousedown", k); removeEventListener("keydown", esc); };
	}, [onClose]);

	const nodes = g?.nodes ?? [];
	const people = useMemo(() => {
		const n = new Map<string, number>();
		for (const x of nodes) n.set(x.author, (n.get(x.author) ?? 0) + 1);
		return [...n].sort((a, b) => b[1] - a[1]).map(([p]) => p);
	}, [nodes]);
	// 색은 이름의 가나다 차례로 — 많이 한 차례로 매기면 변경이 쌓일 때마다 같은 사람의 색이 바뀌었고, 이름 해시는 비슷한 색끼리 겹쳤다 (2026.11.27 화면 확인).
	// 그래프는 줄기 · 가지 · 보류를 다 담아 어느 줄에서 열어도 사람이 같으므로 색도 같다
	const named = useMemo(() => people.filter((x) => x !== NOBODY).sort((a, b) => a.localeCompare(b)), [people]);
	const color = (p: string) => (p === NOBODY ? "var(--faint)" : PEOPLE[named.indexOf(p) % PEOPLE.length]);
	const lay = useMemo(() => {
		if (mode === "line") return lanes(nodes, g?.heads ?? []);
		const col = new Map(nodes.map((n) => [n.hash, people.indexOf(n.author)]));
		return { col, kind: new Map(), cols: Math.max(1, people.length) };
	}, [nodes, g, mode, people]);
	const row = useMemo(() => new Map(nodes.map((n, i) => [n.hash, i])), [nodes]);
	const x = (c: number) => 9 + c * COL;
	const y = (r: number) => r * ROW + ROW / 2;
	const width = x(lay.cols - 1) + 9;
	const headsAt = useMemo(() => {
		const m = new Map<string, GraphHead[]>();
		for (const h of g?.heads ?? []) m.set(h.hash, [...(m.get(h.hash) ?? []), h]);
		return m;
	}, [g]);
	const onLine = (hash: string) => versions.find((c) => c.hash === hash);
	const asCommit = (n: GraphNode): Commit => onLine(n.hash) ?? { n: 0, hash: n.hash, short: n.short, date: n.date, subject: n.subject, tags: n.tags, author: n.author };
	const pick = (n: GraphNode) => st.setPreview(n.hash === head?.hash || preview?.hash === n.hash ? null : asCommit(n));
	const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };

	const merge = (id: string, prefer?: "theirs") => run(async () => {
		const ok = await st.mergeSian(id, prefer);
		setClash(ok ? null : { kind: "merge", id });
	});
	const update = (prefer?: "theirs" | "ours") => run(async () => {
		const ok = await st.updateSian(prefer);
		setClash(ok ? null : { kind: "update", id: line?.sian ?? "" });
	});
	const menu = (e: React.MouseEvent, n: GraphNode) => {
		const c = onLine(n.hash);
		const hs = headsAt.get(n.hash) ?? [];
		// 예전 버전은 PPTX 를 함께 만들었다 — 그 파일이 있는 폴더
		const relFile = releases.find((r) => n.tags.includes(r.tag))?.file;
		openMenu(e, [
			{ label: t("viewVersion"), run: () => pick(n), disabled: n.hash === head?.hash },
			{ label: t("compareWith"), run: () => { onClose(); st.startCompare(asCommit(n)); }, disabled: n.hash === head?.hash },
			...(c ? [
				{ label: t("restore"), run: () => st.restore(c), disabled: c === head || !!running || remote },
				{ label: t("mentionVersion"), run: () => { onClose(); st.mentionVersion(c.n); }, disabled: c === head },
			] : []),
			...(relFile && !remote ? [{ label: t("versionFile"), run: () => void api.reveal(join(dir, relFile)) }] : []),
			...(remote ? [] : ["-" as const, { label: t("sianFromHere"), run: () => { setName(""); setAsk({ kind: "sian", from: n.hash }); } }]),
			...(remote ? [] : hs.flatMap((h) => h.kind === "sian" ? ["-" as const,
				{ label: t("sianOpen").replace("{name}", h.name), run: () => { onClose(); st.openSian(h.id); }, disabled: line?.sian === h.id },
				{ label: t("sianMerge"), run: () => merge(h.id) },
				{ label: t("sianDrop"), run: () => st.dropSian(h.id), danger: true },
			] : h.kind === "hold" ? ["-" as const,
				{ label: t("heldRetry"), run: () => st.holdRetry(h.id) },
				{ label: t("heldTake"), run: () => st.holdTake(h.id) },
				{ label: t("heldDrop"), run: () => st.holdDrop(h.id), danger: true },
			] : [])),
		]);
	};
	const submit = () => run(async () => {
		const a = ask!;
		setAsk(null);
		if (a.kind === "sian") { onClose(); await st.newSian(name.trim() || t("sianUntitled"), a.from); }
		else if (a.kind === "send") await st.sendToOrigin(name.trim() || t("sianUntitled"));
		else await st.fetchFork(a.from, name.trim() || t("sianUntitled"));
	});
	const more = (e: React.MouseEvent) => openMenu(e, [
		{ label: t("forkMake"), run: async () => {
			const dest = await save({ title: t("forkMake"), defaultPath: `${useDeck.getState().deck?.title ?? "deck"} ${t("forkSuffix")}` });
			if (dest) { onClose(); await st.forkDeck(dest); }
		} },
		{ label: t("forkSend"), run: () => { setName(""); setAsk({ kind: "send" }); }, disabled: !line?.origin },
		{ label: t("forkFetch"), run: async () => {
			const from = await pickDir({ directory: true, title: t("forkFetch") });
			if (typeof from === "string") { setName(""); setAsk({ kind: "fetch", from }); }
		} },
	]);
	const sian = line?.sian ? sians.find((s) => s.id === line.sian) : null;
	/** 충돌한 파일을 슬라이드 번호로 — 파일 이름(slides/03-a.html)은 사람이 읽는 말이 아니다 */
	const heldWhere = (files: string[]) => files.map((f) => {
		const no = (deck?.slides.findIndex((s) => s.file === f) ?? -1) + 1;
		return no ? t("slideNo").replace("{n}", String(no)) : f.split("/").pop();
	}).join(" · ");

	return (
		<div className="pop history" ref={ref} role="dialog" aria-label={t("versions")}>
			<div className="hist-head">
				<div className="seg" role="radiogroup" aria-label={t("histView")}>
					<button role="radio" aria-checked={mode === "line"} onClick={() => setMode("line")}>{t("histByLine")}</button>
					<button role="radio" aria-checked={mode === "people"} onClick={() => setMode("people")}>{t("histByPeople")}</button>
				</div>
				{/* 직전 변경과 지금 — 2026.11.30 : 무대 위에 늘 떠 있던 「비교」를 여기로 옮겼다. 다른 시점은 행 우클릭 「지금과 비교」 */}
				<button className="cmp" disabled={st.versions.length < 2 || !!st.busy} onClick={() => { onClose(); st.startCompare(); }} title={`${t("compareHint")} (C)`}>{t("compareLast")}<kbd>C</kbd></button>
				{/* 버전 저장 — 브랜치 만들기 앞. 지금 변경에 이름을 붙이는 일이라 가장 자주 쓴다 */}
				{!remote && !line?.sian && <button className="send" disabled={busy || !!st.busy || !head} aria-expanded={ver} onClick={() => setVer(!ver)} title={t("versionSaveHint")}>{t("versionSave")}</button>}
				{!remote && <button className="cmp" disabled={busy} onClick={() => { setName(""); setAsk({ kind: "sian" }); }} title={t("sianNewHint")}>{t("sianNew")}</button>}
				{!remote && <button className="more" disabled={busy} onClick={more} aria-label={t("forkMenu")} title={t("forkMenu")}>⋯</button>}
			</div>

			{ver && <VersionForm onDone={() => setVer(false)} />}
			{!remote && !line?.sian && main && <TrustLine dir={main} />}
			{!remote && !line?.sian && sians.length > 0 && (
				<section className="hist-lines" aria-label={t("sianList")}>
					{sians.map((b) => (
						<div key={b.id} className="hist-line">
							<span className="nm" title={b.by ? `${b.name} · ${b.by}` : b.name}>{b.name}</span>
							<span className="dim">{t("sianLineCounts").replace("{a}", String(b.ahead)).replace("{b}", String(b.behind))}</span>
							<button disabled={busy} onClick={() => { onClose(); st.openSian(b.id); }}>{t("open")}</button>
							<button className="send" disabled={busy || !b.ahead} onClick={() => merge(b.id)} title={t("sianMergeHint")}>{t("sianMerge")}</button>
							<button className="x" disabled={busy} onClick={() => st.dropSian(b.id)} title={t("sianDropHint")} aria-label={`${t("sianDrop")}: ${b.name}`}>×</button>
						</div>
					))}
				</section>
			)}
			{line?.sian && (
				<section className="hist-sian">
					<p><b>{t("sianNow").replace("{name}", line.name ?? line.sian)}</b> {sian ? t("sianCounts").replace("{a}", String(sian.ahead)).replace("{b}", String(sian.behind)) : ""}</p>
					{!remote && (
						<div className="acts">
							<button disabled={busy || !sian?.behind} onClick={() => update()} title={t("sianUpdateHint")}>{t("sianUpdate")}</button>
							<button className="send" disabled={busy || !sian?.ahead} onClick={() => merge(line.sian!)} title={t("sianMergeHint")}>{t("sianMerge")}</button>
							<button disabled={busy} onClick={() => { onClose(); st.openMain(); }}>{t("sianBack")}</button>
						</div>
					)}
				</section>
			)}
			{clash && (
				<section className="hist-clash" role="alert">
					<p>{t(clash.kind === "merge" ? "sianClashMerge" : "sianClashUpdate")}</p>
					<div className="acts">
						{clash.kind === "merge"
							? <button disabled={busy} onClick={() => merge(clash.id, "theirs")}>{t("sianPreferSian")}</button>
							: <>
								<button disabled={busy} onClick={() => update("theirs")}>{t("sianPreferMain")}</button>
								<button disabled={busy} onClick={() => update("ours")}>{t("sianPreferMine")}</button>
							</>}
						<button disabled={busy} onClick={() => setClash(null)}>{t("cancel")}</button>
					</div>
				</section>
			)}
			{/* 2026.12.01 : 충돌한 변경은 그래프 행의 작은 표시와 우클릭 메뉴로만 다뤘다 — 있는지도, 무엇을 할지도 보이지 않아 그래프 위에 단추와 함께 낸다 */}
			{!remote && holds.length > 0 && (
				<section className="hist-held" role="alert" aria-label={t("heldTitle")}>
					{holds.map((h) => (
						<div key={h.name} className="it">
							<p><b className="flag">{t("heldTag")}</b><span className="sub" title={h.subject}>{h.subject}</span></p>
							<p className="why">{t("heldBar").replace("{where}", heldWhere(h.conflicts.length ? h.conflicts : h.files))}</p>
							<div className="acts">
								<button disabled={busy} title={t("heldRetryHint")} onClick={() => run(() => st.holdRetry(h.name))}>{t("heldRetry")}</button>
								<button disabled={busy} title={t("heldTakeHint")} onClick={() => run(() => st.holdTake(h.name))}>{t("heldTake")}</button>
								<button className="rm" disabled={busy} onClick={() => (dropSure === h.name ? run(() => st.holdDrop(h.name)) : setDropSure(h.name))}>{t(dropSure === h.name ? "heldDropSure" : "heldDrop")}</button>
							</div>
						</div>
					))}
				</section>
			)}
			{ask && (
				<form className="hist-ask" onSubmit={(e) => { e.preventDefault(); submit(); }}>
					<label>
						<span>{t(ask.kind === "sian" ? "sianNameAsk" : ask.kind === "send" ? "forkSendAsk" : "forkFetchAsk")}</span>
						<input className="field" autoFocus value={name} placeholder={t("sianNamePh")} onChange={(e) => setName(e.target.value)} />
					</label>
					<div className="acts">
						<button type="button" onClick={() => setAsk(null)}>{t("cancel")}</button>
						<button className="send" disabled={busy}>{t(ask.kind === "sian" ? "sianMake" : ask.kind === "send" ? "forkSendGo" : "forkFetchGo")}</button>
					</div>
				</form>
			)}

			<div className="hist-body" role="listbox" aria-label={t("versions")}>
				<div className="hist-rows" style={{ height: nodes.length * ROW }}>
					<svg className="hist-graph" width={width} height={nodes.length * ROW} aria-hidden>
						{mode === "line" && nodes.flatMap((n, i) => n.parents.map((p, k) => {
							const c1 = lay.col.get(n.hash) ?? 0, r2 = row.get(p), c2 = r2 == null ? c1 : lay.col.get(p) ?? 0;
							const x1 = x(c1), y1 = y(i), x2 = x(c2), y2 = r2 == null ? nodes.length * ROW : y(r2);
							const kind = lay.kind.get(k === 0 ? c1 : c2);
							const d = c1 === c2 ? `M${x1} ${y1}V${y2}` : k === 0 ? `M${x1} ${y1}V${y2 - ROW / 2}Q${x1} ${y2} ${x2} ${y2}` : `M${x1} ${y1}Q${x2} ${y1} ${x2} ${y1 + ROW / 2}V${y2}`;
							return <path key={n.hash + p} d={d} className={"edge " + (kind ?? "main")} />;
						}))}
						{mode === "people" && people.map((p, c) => {
							const rs = nodes.map((n, i) => (n.author === p ? i : -1)).filter((i) => i >= 0);
							return rs.length > 1 ? <path key={p} d={`M${x(c)} ${y(rs[0])}V${y(rs.at(-1)!)}`} className="edge person" /> : null;
						})}
						{nodes.map((n, i) => {
							const c = lay.col.get(n.hash) ?? 0;
							const hold = (headsAt.get(n.hash) ?? []).some((h) => h.kind === "hold") || lay.kind.get(c) === "hold";
							return <circle key={n.hash} cx={x(c)} cy={y(i)} r={n.hash === head?.hash ? 5.5 : 4.5} fill={color(n.author)} className={(hold ? "held " : "") + (who && who !== n.author ? "dim" : "")} />;
						})}
					</svg>
					{nodes.map((n, i) => {
						const on = preview ? preview.hash === n.hash : n.hash === head?.hash;
						const c = onLine(n.hash);
						const hs = headsAt.get(n.hash) ?? [];
						const rel = n.tags.find((x) => /^r\d+$/.test(x));
						const held = hs.some((h) => h.kind === "hold");
						return (
							<button key={n.hash} role="option" aria-selected={on} className={"hist-row" + (on ? " on" : "") + (held ? " held" : "") + (who && who !== n.author ? " dim" : "")}
								style={{ top: i * ROW, height: ROW, paddingLeft: width + 6 }} onClick={() => pick(n)} onContextMenu={(e) => menu(e, n)}>
								<span className="no">{c ? `#${c.n}` : n.short}</span>
								<span className="s">
									{hs.map((h) => <i key={h.kind + h.id} className={"tag " + h.kind}>{h.kind === "main" ? t("mainLine") : h.kind === "sian" ? h.name : t("heldTag")}</i>)}
									{n.hash === head?.hash && <i className="tag now">{t("histNow")}</i>}
									{rel && <i className="rtag">{verOf(rel)}</i>}
									<span className="sub">{n.subject}</span>
								</span>
								<span className="d">{n.author !== NOBODY ? `${n.author} · ` : ""}{n.date.slice(5, 16)}</span>
							</button>
						);
					})}
				</div>
				{!nodes.length && <p className="dim hist-empty">{t("histEmpty")}</p>}
			</div>

			{people.length > 0 && (
				<div className="hist-people" role="group" aria-label={t("histPeople")}>
					{people.map((p) => (
						<button key={p} aria-pressed={who === p} onClick={() => setWho(who === p ? null : p)}>
							<i style={{ background: color(p) }} />{p === NOBODY ? t("histNobody") : p}<span className="dim">{nodes.filter((n) => n.author === p).length}</span>
						</button>
					))}
				</div>
			)}
		</div>
	);
}

/** 마지막 버전 뒤에 변경(#n)을 남긴 요청들 — 버전 설명의 처음 글 · 제안의 재료 */
const sinceOf = (s: ReturnType<typeof useDeck.getState>) => {
	const last = s.releases[s.releases.length - 1];
	return s.turns.filter((x) => x.version && x.request && (!last || x.version.n > last.n));
};

/** 버전 저장 — 지금 변경에 이름 · 설명을 붙인다 (Google 문서 「현재 버전 이름 지정」).
 *  열면 연결된 엔진에 이름 · 설명을 묻는다. 이름 제안은 자리 글로 보이고 Tab 이나 「제안 넣기」로 받는다.
 *  설명은 그동안의 요청 목록으로 먼저 채우고, 손대지 않았으면 제안이 오는 대로 바꾼다 */
function VersionForm({ onDone }: { onDone: () => void }) {
	const t = useT();
	const releases = useDeck((s) => s.releases);
	const head = useDeck((s) => s.versions[0]);
	const since = useMemo(() => sinceOf(useDeck.getState()), []);
	const [name, setName] = useState("");
	const [notes, setNotes] = useState(() => since.map((x) => "- " + x.request.replace(/\s+/g, " ").slice(0, 80)).join("\n"));
	const touched = useRef(false);
	const [sug, setSug] = useState<NameSuggestion | null>(null);
	const [asking, setAsking] = useState(false);
	const [failed, setFailed] = useState(false);
	const ask = () => {
		const s = useDeck.getState();
		if (!s.deck) return;
		setAsking(true);
		setFailed(false);
		suggestVersion({ title: s.deck.title, slides: s.deck.slides.map((x) => x.title || "").filter(Boolean), requests: since.map((x) => x.request), prev: s.releases.map((r) => r.name) })
			.then((x) => { setSug(x); if (!touched.current && x.notes) setNotes(x.notes); }, (e) => { if (String(e) !== "Error: stopped") setFailed(true); })
			.finally(() => setAsking(false));
	};
	useEffect(() => { ask(); return stopSuggest; }, []);
	const next = `v${releases.length + 1}`;
	const last = releases[releases.length - 1];
	const save = () => {
		stopSuggest();
		onDone();
		void useDeck.getState().release(name.trim() || sug?.name || "", notes);
	};
	return (
		<form className="hist-ver" onSubmit={(e) => { e.preventDefault(); save(); }}>
			<p className="dim">{t("versionOf").replace("{v}", next).replace("{n}", `#${head?.n ?? 0}`)}{last ? ` · ${t("releaseSince").replace("{r}", verOf(last.tag)).replace("{n}", String(since.length))}` : ""}</p>
			<div className="name">
				<input className="field" autoFocus value={name} aria-label={t("name")} spellCheck={false}
					placeholder={sug?.name || (asking ? t("suggestBusy") : t("releaseName"))}
					onChange={(e) => setName(e.target.value)}
					onKeyDown={(e) => { if (e.key === "Tab" && !e.shiftKey && !name && sug) { e.preventDefault(); setName(sug.name); } }} />
				{/* 제안 — 받기(이름 칸이 비었을 때) · 다시 묻기 */}
				{sug && !name
					? <button type="button" className="sug" onClick={() => setName(sug.name)} title={t("suggestTakeHint")}>{t("suggestTake")}<kbd>Tab</kbd></button>
					: <button type="button" className="sug" disabled={asking} onClick={ask} title={t("suggestAgainHint")}>{failed ? t("suggestRetry") : t("suggestAgain")}</button>}
			</div>
			<textarea className="field" rows={3} placeholder={t("versionNote")} value={notes} aria-label={t("versionNote")} onChange={(e) => { touched.current = true; setNotes(e.target.value); }} />
			<div className="acts">
				<button type="button" onClick={() => { stopSuggest(); onDone(); }}>{t("cancel")}</button>
				<button className="send">{t("versionSaveAs").replace("{v}", next)}</button>
			</div>
		</form>
	);
}

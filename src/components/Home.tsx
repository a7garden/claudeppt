// 처음 화면 — 위에 주제 한 줄(쓰면 바로 Claude 가 짓기 시작) · 가져오기 · 열기, 그 아래 최근 프레젠테이션을 첫 쪽 미리보기 카드로 깐다.
// 창에 끌어 놓기는 DropZone(App 에 하나)이 받는다.
// 2026.11.18 : 최근 목록을 오른쪽 글자 줄에서 화면 대부분을 쓰는 카드로 바꿨다 — 가장 잦은 일이 지난 프레젠테이션을 여는 것이고, 프레젠테이션은 모양으로 알아본다.
// 2026.11.26 : 「공유 프레젠테이션 열기」 — 팀원이 보낸 초대 링크를 브라우저 대신 이 앱의 새 창으로 연다 (collab.rs collab_join). 들어간 곳은 아래 「공유 프레젠테이션」에 남는다.
// 2026.11.27 : 최근 프레젠테이션 카드에 관리 메뉴(우클릭 · 카드 위 「⋯」) — 이름 바꾸기 · 탐색기 · CPPT 내보내기 · 목록에서 빼기 · 휴지통. 전에는 열기밖에 없어 지우려면 탐색기로 가야 했다.
// 2026.11.30 : 화면을 「새로 만들기」(위)와 「열기」(아래) 두 덩어리로 나눴다. 가져오기 · 열기 · 공유 단추가 주제 칸 밑 템플릿 고르기와 한 줄에 섞여 있었다.
//   템플릿은 드롭다운 대신 표지 그림으로 고른다 (TplPick.tsx).
// 2026.11.30 : 공유 프레젠테이션(초대 링크 참여 · 참여했던 곳)을 SharedDecks.tsx 의 카드 줄로 옮겼다. 머리 단추는 그 줄의 링크 칸을 펴고 초점을 준다.
// 2026.11.30 : 템플릿 표지 줄을 접어 둔다. 늘 펼쳐 두니 만들지 않을 때도 최근 목록을 300px 가까이 밀어냈다.
//   주제를 적기 시작하면 펴지고(템플릿은 만드는 그 순간에만 필요하다) · 지우면 접힌다. 칩을 누르거나 Esc 로 직접 펴고 접는다.
// 2026.12.02 : 「초대 링크로 참여」를 가운데 대화 상자로(SharedDecks.tsx JoinDialog). 카드 줄을 새로 펴 최근 목록을 밀었고 닫을 길이 없었다.
//   「PPTX 가져오기」를 「가져오기」 메뉴로 넓혔다 — PowerPoint · PDF · HTML · 문서 (flows.ts importAny). 「프레젠테이션 열기」는 무엇을 여는지 몰라 「ClaudePPT 파일 열기」.
// 2026.11.30 : 주제 칸에 자료(그림 · PDF · 글 · Word · 엑셀 · PowerPoint · 한글)를 넣는다 — 「자료 넣기」 단추 · 붙여 넣기 · 창에 끌어 놓기.
//   프레젠테이션 폴더가 아직 없어 attach.ts 의 staged 에 모아 두고, 만들 때 첫 요청에 붙인다 (flows.ts startNew). 주제 없이 자료만 넣어도 시작한다.
// 2026.12.02 : 최근 프레젠테이션 여러 개 고르기 — 「선택」 단추 · Ctrl+누르기로 고르기 모드. 모두 선택(Ctrl+A) · 한꺼번에 휴지통(Delete) · 목록에서 빼기.
//   전에는 카드 메뉴로 하나씩만 지울 수 있어, 쌓인 시험용 프레젠테이션을 치우려면 여러 번 묻고 답해야 했다.
// 2026.12.02 : 카드 메뉴 「새 창에서 열기」 · 가운데 단추로 누르기 — 이 창의 프레젠테이션 · 도는 Claude 는 그대로 두고 다른 프레젠테이션을 새 창에 연다 (windows.ts)
//
//   Home         새로 만들기(주제 · 템플릿) · 열기(가져오기 · 초대 링크 · 공유 프레젠테이션 · 최근) · 카드 관리 메뉴
//   ImportMenu   가져오기 갈래 — 갈래마다 무엇이 되는지 한 줄
//   DeckThumb    최근 카드의 첫 쪽 미리보기
import { ask, open, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, deckUrl, type LibItem } from "../lib/api";
import { readDeck, safeName, writeDeck } from "../lib/deck";
import { SLIDE_SANDBOX } from "../lib/frames";
import { IMPORT_EXT, type ImportKind, importAny, openAny, startNew } from "../lib/flows";
import { useT } from "../lib/i18n";
import { ENGINE_INSTALL, ENGINE_NAME, engineRun, useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";
import { openWindow } from "../lib/windows";
import { TAKE_EXT, useAttach } from "../lib/attach";
import { below, openMenu } from "./ContextMenu";
import type { SettingsTab } from "./Settings";
import SharedDecks, { JoinDialog, useInviteClip, useInvitePaste } from "./SharedDecks";
import TplPick, { TplChip } from "./TplPick";

export default function Home({ onSettings }: { onSettings?: (tab?: SettingsTab) => void }) {
	const t = useT();
	// 고른 엔진(Claude Code · Codex · Gemini)이 있는지 — 설정의 경로(비면 저절로 찾기)로 한 번 본다. 엔진 · 경로를 고치면 다시
	const s = useSettings((x) => x.s);
	const { engine, claudePath } = engineRun(s);
	const [noClaude, setNoClaude] = useState(false);
	useEffect(() => {
		let on = true;
		api.claudeDetect(claudePath, engine).then((d) => on && setNoClaude(!d), () => on && setNoClaude(true));
		return () => { on = false; };
	}, [claudePath, engine]);
	const busy = useDeck((x) => x.busy);
	const [brief, setBrief] = useState("");
	const staged = useAttach((x) => x.staged);
	const ready = !!brief.trim() || staged.length > 0;
	// 템플릿 줄 — null 이면 주제를 따라간다(적으면 펴짐). 칩 · Esc 로 정하면 그 값. 주제가 비거나 새로 적기 시작하면 다시 따라간다
	const [fold, setFold] = useState<boolean | null>(null);
	const shown = fold ?? ready;
	// null — 아직 읽는 중. 읽는 동안 「최근 프레젠테이션이 없습니다」가 잠깐 떴다가 카드로 바뀌며 아래가 밀렸다 — 그동안은 빈 카드 틀(스켈레톤)을 깐다 (2026.12.02)
	const [items, setItems] = useState<LibItem[] | null>(null);
	// 저장 폴더 안의 프레젠테이션 — 폴더를 읽어 늘 다시 뜨므로 「목록에서 빼기」를 주지 않는다 (치우려면 휴지통)
	const [inLib, setInLib] = useState<Set<string>>(new Set());
	// 이름 바꾸는 중인 프레젠테이션 폴더 · 목록 다시 읽기 (이름을 바꾸거나 휴지통으로 보낸 뒤)
	const [renaming, setRenaming] = useState<string | null>(null);
	const [tick, setTick] = useState(0);
	const [working, setWorking] = useState(false);
	// 이번에 만들 프레젠테이션의 템플릿 — 처음엔 설정의 「새 프레젠테이션」 템플릿. 여기서 바꿔도 설정은 그대로 둔다
	const [tpl, setTpl] = useState(s.template);
	// 지운 템플릿을 골라 두었으면 설정의 것으로
	const pick = s.templates.some((x) => x.id === tpl) ? tpl : s.template;
	// 초대 링크 대화 상자 — null 이면 닫힘, 글이 있으면 그 링크로 바로 참여 (입력칸 밖 Ctrl+V)
	const [join, setJoin] = useState<string | null>(null);
	const clip = useInviteClip();
	useInvitePaste(setJoin);
	const [importOpen, setImportOpen] = useState(false);
	// 고른 카드(폴더 경로) — null 이면 고르기 모드가 아니다. 카드를 누르면 열지 않고 고르기만 한다
	const [picked, setPicked] = useState<Set<string> | null>(null);
	const pickOne = (dir: string) => setPicked((p) => { const n = new Set(p ?? []); if (n.has(dir)) n.delete(dir); else n.add(dir); return n; });
	const allPicked = !!items?.length && !!picked && items.every((it) => picked.has(it.dir));

	useEffect(() => {
		(async () => {
			const lib = await api.library(s.library).catch(() => []);
			const extra: LibItem[] = [];
			for (const d of s.recent) {
				if (lib.some((l) => l.dir.toLowerCase() === d.toLowerCase())) continue;
				try { extra.push({ dir: d, deck: JSON.parse(await api.readText(d, "deck.json")), modified: 0 }); } catch {}
			}
			const rank = (d: string) => { const i = s.recent.findIndex((r) => r.toLowerCase() === d.toLowerCase()); return i < 0 ? 999 : i; };
			setInLib(new Set(lib.map((l) => l.dir.toLowerCase())));
			setItems([...lib, ...extra].sort((a, b) => rank(a.dir) - rank(b.dir) || b.modified - a.modified));
		})();
	}, [s.library, s.recent, tick]);

	// 최근 목록에서 뺀다 — 휴지통으로 보낸 프레젠테이션이 「최근」에 남으면 다음 실행에 없는 폴더를 읽으려 한다
	const forget = (dir: string) => forgetAll([dir]);
	const forgetAll = (dirs: string[]) => {
		const out = new Set(dirs.map((d) => d.toLowerCase()));
		useSettings.getState().set((v) => ({ ...v, recent: v.recent.filter((d) => !out.has(d.toLowerCase())) }));
	};
	// 템플릿마다 쓰는 프레젠테이션 수 — 표지 밑에 적어, 늘 쓰던 것을 알아보게 한다
	const used = new Map<string, number>();
	for (const it of items ?? []) if (it.deck?.template) used.set(it.deck.template, (used.get(it.deck.template) || 0) + 1);
	const titleOf = (it: LibItem): string => it.deck?.title || it.dir.split(/[\\/]/).pop()!;
	const rename = async (dir: string, title: string) => {
		setRenaming(null);
		try {
			const d = await readDeck(dir);
			if (!title || title === d.title) return;
			await writeDeck(dir, { ...d, title });
			setTick((n) => n + 1);
		} catch (e) { useDeck.getState().notify(String(e), "err"); }
	};
	const pack = async (it: LibItem) => {
		const p = await save({ defaultPath: safeName(titleOf(it)) + ".cppt", filters: [{ name: "ClaudePPT", extensions: ["cppt"] }] });
		if (!p) return;
		const { notify } = useDeck.getState();
		// 남은 변경을 판으로 남기고 묶는다 — 제목 줄 「내보내기 › CPPT」와 같다
		await api.commit(it.dir, t("direct")).catch(() => {});
		await api.pack(it.dir, p).then(() => notify(p.split(/[\\/]/).pop()!), (e) => notify(String(e), "err"));
	};
	const trash = async (it: LibItem) => {
		if (!(await ask(t("deckTrashAsk").replace("{name}", titleOf(it)), { title: t("deckTrash"), kind: "warning", okLabel: t("deckTrash"), cancelLabel: t("cancel") }))) return;
		try {
			await api.trashDeck(it.dir);
			forget(it.dir);
			setTick((n) => n + 1);
			useDeck.getState().notify(t("deckTrashed"));
		} catch (e) { useDeck.getState().notify(String(e), "err"); }
	};
	// 고른 것을 한꺼번에 휴지통으로 — 한 번만 묻는다. 하나가 실패해도 나머지는 보내고, 실패한 것만 알린다
	const trashPicked = async () => {
		const list = (items ?? []).filter((it) => picked?.has(it.dir));
		if (!list.length) return;
		const msg = list.length === 1 ? t("deckTrashAsk").replace("{name}", titleOf(list[0])) : t("deckTrashManyAsk").replace("{n}", String(list.length));
		if (!(await ask(msg, { title: t("deckTrash"), kind: "warning", okLabel: t("deckTrash"), cancelLabel: t("cancel") }))) return;
		const gone: string[] = [];
		const fail: string[] = [];
		for (const it of list) {
			try { await api.trashDeck(it.dir); gone.push(it.dir); } catch (e) { fail.push(titleOf(it) + ": " + String(e)); }
		}
		forgetAll(gone);
		setPicked(null);
		setTick((n) => n + 1);
		const { notify } = useDeck.getState();
		if (fail.length) notify(fail.join("\n"), "err");
		else notify(t("deckTrashedMany").replace("{n}", String(gone.length)));
	};
	// 고르기 모드의 키 — Ctrl+A 모두 · Delete 휴지통 · Esc 끝내기. 입력칸(주제 · 이름 바꾸기) 안에서는 그대로 둔다
	useEffect(() => {
		if (!picked) return;
		const key = (e: KeyboardEvent) => {
			const el = e.target as HTMLElement;
			if (el.closest("input, textarea, [contenteditable=true]")) return;
			if (e.key === "Escape") { e.preventDefault(); setPicked(null); }
			else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); setPicked(new Set((items ?? []).map((it) => it.dir))); }
			else if (e.key === "Delete" && picked.size) { e.preventDefault(); void trashPicked(); }
		};
		addEventListener("keydown", key);
		return () => removeEventListener("keydown", key);
	});
	const menu = (e: React.MouseEvent | MouseEvent, it: LibItem) => openMenu(e, [
		{ label: t("open"), run: () => openAny(it.dir) },
		{ label: t("winNewHome"), run: () => openWindow(it.dir) },
		{ label: t("deckRename"), kbd: "F2", run: () => setRenaming(it.dir) },
		{ label: t("deckSelect"), run: () => setPicked(new Set([it.dir])) },
		"-",
		{ label: t("deckReveal"), run: () => api.reveal(it.dir) },
		{ label: t("deckPack"), run: () => pack(it) },
		"-",
		...(inLib.has(it.dir.toLowerCase()) ? [] : [{ label: t("deckForget"), run: () => forget(it.dir) }]),
		{ label: t("deckTrash"), danger: true, run: () => trash(it) },
	]);


	const go = async () => {
		if (working) return;
		setWorking(true);
		try { await startNew(brief, pick); } catch (e) { useDeck.getState().notify(String(e), "err"); }
		setWorking(false);
	};
	const pickMaterial = async () => {
		const p = await open({ multiple: true, filters: [{ name: t("attachKinds"), extensions: TAKE_EXT }] });
		const list = Array.isArray(p) ? p : p ? [p] : [];
		if (list.length) useAttach.getState().stage(list);
		document.getElementById("brief")?.focus();
	};
	// 갈래를 주면 그 파일만, 없으면(Ctrl+O) 가져올 수 있는 것 모두. 엔진이 다시 짓는 갈래는 지금 고른 템플릿으로
	const pickImport = async (kind?: ImportKind) => {
		setImportOpen(false);
		const all = Object.values(IMPORT_EXT).flat();
		const p = await open({ filters: kind ? [{ name: t(IMPORT_LABEL[kind]), extensions: [...IMPORT_EXT[kind]] }] : [{ name: t("importAll"), extensions: all }] });
		if (typeof p === "string") importAny(p, pick);
	};
	const pickDeck = async () => {
		const p = await open({ filters: [{ name: "ClaudePPT", extensions: ["cppt", "cpptb", "json"] }], defaultPath: s.library });
		if (typeof p === "string") openAny(p);
	};

	useEffect(() => {
		const k = (e: KeyboardEvent) => {
			if (!e.ctrlKey) return;
			if (e.key.toLowerCase() === "o") { e.preventDefault(); e.shiftKey ? pickDeck() : pickImport(); }
		};
		addEventListener("keydown", k);
		return () => removeEventListener("keydown", k);
	});

	return (
		<main className="home">
			{(working || busy) && <div className="progress-line" />}
			<section className="home-top">
				{/* Claude Code 를 못 찾으면 처음부터 알린다 — 2026.11.27 : 첫 요청을 보내 프레젠테이션이 만들어진 뒤에야 실패로 알았다 */}
				{noClaude && (
					<div className="home-warn" role="alert">
						<span>{engine === "claude" ? t("claudeMissing") : t("engineMissing").replace("{name}", ENGINE_NAME[engine])}</span>
						<button className="ghost" onClick={() => void openUrl(ENGINE_INSTALL[engine]).catch(() => {})}>{t("claudeInstall")}</button>
						{onSettings && <button className="ghost" onClick={() => onSettings("agent")}>{t("settings")}</button>}
					</div>
				)}
				<div className="brief">
					<div className="line">
						<textarea
							id="brief"
							aria-label={t("brief")}
							autoFocus
							rows={1}
							placeholder={t("briefHint")}
							value={brief}
							onChange={(e) => { if (!brief.trim() !== !e.target.value.trim()) setFold(null); setBrief(e.target.value); }}
								// 파일을 붙여 넣으면 자료로 모은다. 글자만 붙이면 그대로 주제 글이다 — 긴 글을 통째로 붙여도 된다
								onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); useAttach.getState().stage(f); } }}
							onKeyDown={(e) => {
								if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); }
								if (e.key === "Escape" && shown) { e.preventDefault(); setFold(false); }
							}}
						/>
						<button className="material" onClick={pickMaterial} title={t("homeAttachHint")}>
							<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><path d="M10.5 4.5 5.4 9.6a1.6 1.6 0 0 0 2.3 2.3l5.4-5.4a3 3 0 0 0-4.3-4.3L3.3 7.7a4.4 4.4 0 0 0 6.2 6.2l4-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
							{t("homeAttach")}
						</button>
						<TplChip tpl={s.templates.find((x) => x.id === pick) || s.templates[0]} open={shown} onToggle={() => setFold(!shown)} />
						<button className="send" onClick={go} disabled={working}>{ready ? t("start") : t("new")}<kbd>↵</kbd></button>
					</div>
					{staged.length > 0 && (
						<div className="attach-row staged" aria-label={t("homeAttach")}>
							{staged.map((x, i) => (
								<span className="att" key={(x.path || x.name) + i}>
									<button title={x.path || x.name} aria-label={x.name} tabIndex={-1}>
										<span className="nm">{x.name.replace(/\.[a-z0-9]+$/i, "")}</span><span className="ext">{(/\.([a-z0-9]+)$/i.exec(x.name)?.[1] || "").toUpperCase()}</span>
									</button>
									<button className="x" onClick={() => useAttach.getState().unstage(i)} aria-label={`${x.name} ${t("delete")}`}>×</button>
								</span>
							))}
						</div>
					)}
				</div>
				{/* 템플릿이 한 벌뿐이어도 펼친다 — 만들 첫 쪽의 모양을 보여 주고, 「파일에서 추가」로 템플릿이 있다는 것을 알린다.
				    접힌 동안은 inert — 숨은 표지에 Tab 이 들어가지 않게 */}
				<div className={"tpl-fold" + (shown ? " on" : "")} id="tpl-fold" inert={!shown}>
					<TplPick templates={s.templates} value={pick} def={s.template} title={brief.trim().split("\n")[0].slice(0, 60)} used={used}
						onPick={setTpl} onManage={onSettings && (() => onSettings("templates"))} />
				</div>
			</section>
			<section className="home-decks" aria-label={t("recentDecks")}>
				{/* 이미 있는 것을 여는 일은 여기에 모은다 — 위는 새로 만들기, 아래는 열기 */}
				{/* 공유 프레젠테이션을 최근 머리 위에 둔다 — 아래에 두면 「최근 프레젠테이션」 제목 밑에 남의 프레젠테이션이 끼어 보였다 */}
				<SharedDecks />
				<div className="open-head">
					<div className="side-head">{t("recentDecks")}<span>{items?.length || ""}</span>
						{!!items?.length && !picked && <button className="ghost deck-select" onClick={() => setPicked(new Set())} title={t("deckSelectHint")}>{t("deckSelect")}</button>}
					</div>
					<div className="home-acts">
						<span className="import-wrap">
							<button onClick={() => setImportOpen(!importOpen)} aria-haspopup="menu" aria-expanded={importOpen} title={t("importHint")}>{t("openPptx")}<kbd>Ctrl O</kbd><span className="caret" aria-hidden>▾</span></button>
							{importOpen && <ImportMenu engine={ENGINE_NAME[engine].split(" ")[0]} onPick={pickImport} onClose={() => setImportOpen(false)} />}
						</span>
						<button onClick={pickDeck} title={t("openDeckHint")}>{t("openDeck")}<kbd>Ctrl ⇧ O</kbd></button>
						{/* 대화 상자로 연다 — 복사해 둔 초대 링크가 있으면 점으로 알린다 */}
						<button className={clip ? "has-clip" : undefined} onClick={() => setJoin("")} aria-haspopup="dialog" title={clip ? t("joinClipNote") : t("joinClipHint")}>
							<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden><path d="M6.5 9.5l3-3M7 4.5l1.2-1.2a2.8 2.8 0 0 1 4 4L11 8.5M9 11.5l-1.2 1.2a2.8 2.8 0 0 1-4-4L5 7.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
							{t("joinShared")}
						</button>
					</div>
				</div>
				{picked && (
					<div className="deck-pickbar" role="toolbar" aria-label={t("deckSelect")}>
						<span className="cnt">{t("deckPicked").replace("{n}", String(picked.size))}</span>
						<button className="ghost" onClick={() => setPicked(allPicked ? new Set() : new Set((items ?? []).map((it) => it.dir)))}>{allPicked ? t("deckPickNone") : t("deckPickAll")}<kbd>Ctrl A</kbd></button>
						<span className="grow" />
						{(items ?? []).some((it) => picked.has(it.dir) && !inLib.has(it.dir.toLowerCase())) && (
							<button className="ghost" onClick={() => { forgetAll([...picked].filter((d) => !inLib.has(d.toLowerCase()))); setPicked(null); }} title={t("deckForgetManyHint")}>{t("deckForget")}</button>
						)}
						<button className="danger" disabled={!picked.size} onClick={() => void trashPicked()}>{t("deckTrash")}<kbd>Delete</kbd></button>
						<button className="ghost" onClick={() => setPicked(null)}>{t("done")}</button>
					</div>
				)}
				{!items ? (
					<div className="decks" aria-busy="true">
						{Array.from({ length: Math.min(6, Math.max(1, s.recent.length)) }, (_, i) => (
							<div className="deck-card skel-card" key={i} aria-hidden><span className="dthumb skel" /><span className="t skel-line" /></div>
						))}
					</div>
				) : items.length === 0 ? (
					<div className="decks-empty">{t("decksEmpty")}</div>
				) : (
					<div className={"decks" + (picked ? " picking" : "")}>
						{items.map((it) => {
							const n = <span className="n">{t("slideCount").replace("{n}", String(it.deck?.slides?.length ?? 0))}</span>;
							return (
								<div className={"deck-item" + (picked?.has(it.dir) ? " picked" : "")} key={it.dir} onContextMenu={(e) => menu(e, it)}>
									{/* 이름 바꾸는 동안은 단추가 아니다 — 단추 안의 입력칸은 누를 때마다 프레젠테이션을 연다 */}
									{renaming === it.dir ? (
										<div className="deck-card">
											<DeckThumb item={it} />
											<input className="t field" autoFocus defaultValue={titleOf(it)} aria-label={t("deckRename")} onFocus={(e) => e.target.select()}
												onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { const el = e.target as HTMLInputElement; el.value = titleOf(it); el.blur(); } }}
												onBlur={(e) => rename(it.dir, e.target.value.trim())} />
											{n}
										</div>
									) : (
										<button className="deck-card" aria-pressed={picked ? picked.has(it.dir) : undefined}
											onClick={(e) => { if (picked || e.ctrlKey || e.metaKey) pickOne(it.dir); else openAny(it.dir); }} onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); openWindow(it.dir); } }} title={it.dir}
											onKeyDown={(e) => { if (e.key === "F2") { e.preventDefault(); setRenaming(it.dir); } }}>
											<DeckThumb item={it} />
											<span className="t">{titleOf(it)}</span>
											{n}
										</button>
									)}
									{picked && <span className="deck-chk" aria-hidden>{picked.has(it.dir) ? "✓" : ""}</span>}
									<button className="more" aria-label={t("deckMenu")} title={t("deckMenu")} onClick={(e) => menu(below(e.currentTarget), it)}>⋯</button>
								</div>
							);
						})}
					</div>
				)}
			</section>
			{join !== null && <JoinDialog initial={join} onClose={() => setJoin(null)} />}
		</main>
	);
}

const IMPORT_LABEL = { pptx: "importPptx", pdf: "importPdf", html: "importHtml", doc: "importDoc" } as const;
const IMPORT_HINT = { pptx: "importPptxHint", pdf: "importPdfHint", html: "importHtmlHint", doc: "importDocHint" } as const;

/** 가져오기 갈래 — 무엇이 되는지 한 줄씩. PPTX 만 그대로 옮기고, 나머지는 엔진이 다시 짓는다는 것을 고르기 전에 알게 한다 */
function ImportMenu({ engine, onPick, onClose }: { engine: string; onPick: (k: ImportKind) => void; onClose: () => void }) {
	const t = useT();
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const k = (e: MouseEvent) => { if (!ref.current?.parentElement?.contains(e.target as Node)) onClose(); };
		const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
		addEventListener("mousedown", k);
		addEventListener("keydown", esc);
		ref.current?.querySelector("button")?.focus();
		return () => { removeEventListener("mousedown", k); removeEventListener("keydown", esc); };
	}, [onClose]);
	return (
		<div className="pop import-pop" role="menu" ref={ref}>
			{(Object.keys(IMPORT_LABEL) as ImportKind[]).map((k) => (
				<button key={k} role="menuitem" onClick={() => onPick(k)}>
					<b>{t(IMPORT_LABEL[k])}<span className="ext">{IMPORT_EXT[k].map((x) => "." + x).join(" ")}</span></b>
					<span>{t(IMPORT_HINT[k]).replace("{engine}", engine)}</span>
				</button>
			))}
		</div>
	);
}

/** 최근 프레젠테이션 카드의 첫 쪽 미리보기. deck:// 은 열어 둔 프로젝트만 내주므로 잠깐 열어 id 를 받고 감시는 바로 끈다
 *  (project_close 는 감시만 끄고 id 는 남긴다). 화면 언저리에 올 때만 띄운다 — 프레젠테이션이 많으면 iframe 이 쌓인다 */
// 2026.11.30 : memo — 주제 칸에 글자를 칠 때마다 최근 카드의 미리보기가 모두 다시 그려졌다. item 은 목록을 다시 읽을 때만 바뀐다
const DeckThumb = memo(function DeckThumb({ item }: { item: LibItem }) {
	const ref = useRef<HTMLSpanElement>(null);
	const [width, setWidth] = useState(0);
	const [near, setNear] = useState(false);
	const [id, setId] = useState<string | null>(null);
	// 첫 쪽이 읽히기 전에는 빈 틀이 물결친다(스켈레톤) — 다 읽히면 살며시 드러난다. 전에는 빈 칸에 쪽이 툭 튀어나왔다 (2026.12.02)
	const [shown, setShown] = useState(false);
	const first = item.deck?.slides?.[0]?.file as string | undefined;
	const size = item.deck?.size || { w: 1280, h: 720 };
	useLayoutEffect(() => {
		const el = ref.current!;
		const ro = new ResizeObserver(() => setWidth(el.clientWidth));
		ro.observe(el);
		const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: "50% 0px" });
		io.observe(el);
		return () => { ro.disconnect(); io.disconnect(); };
	}, []);
	useEffect(() => {
		if (!near || !first || id) return;
		let gone = false;
		api.open(item.dir).then((x) => { api.close(x).catch(() => {}); if (!gone) setId(x); }, () => {});
		return () => { gone = true; };
	}, [near, first, item.dir]);
	// 카드 틀은 16:9 로 고정하고 쪽은 그 안에 맞춰 넣는다 — 4:3 프레젠테이션이 섞여도 카드 줄이 고르다
	const boxH = (width * 9) / 16;
	const k = Math.min(width / size.w, boxH / size.h);
	return (
		<span className={"dthumb" + (first && !shown ? " skel" : "")} ref={ref}>
			{id && first && width > 0 && (
				<iframe src={deckUrl(id, first)} sandbox={SLIDE_SANDBOX} title="" tabIndex={-1} width={size.w} height={size.h} onLoad={() => setShown(true)}
					style={{ transform: `translate(${(width - size.w * k) / 2}px, ${(boxH - size.h * k) / 2}px) scale(${k})`, opacity: shown ? 1 : 0, transition: "opacity 0.18s" }} />
			)}
		</span>
	);
});

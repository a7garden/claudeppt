// 사용자 제목 줄 — 끌어서 창 옮기기 · 두 번 눌러 최대화. 왼쪽에 처음 · 덱 이름과 그 메뉴(이름 바꾸기 · 페이지 설정 · 폴더) · 줄과 변경 번호(누르면 변경 기록 그래프),
// 오른쪽에 공유 · 점검 · 내보내기 · 설정 · 창 단추.
// 2026.11.18 : 가운데의 보기 · 핀 · 편집 모드를 걷었다 — 무대 도구 띠(고르기 · 펜 · 화살표 · 범위) 하나로 합쳤다.
//              무대 아래 판 줄기(눈금 띠)도 걷고 판 번호를 누르면 여는 판 목록으로 옮겼다 — 눈금이 거의 안 보이면서 자리만 먹었다.
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef, useState } from "react";
import { onAppCmd } from "../lib/appCmd";
import { tNow, useT } from "../lib/i18n";
import { useDeck, verOf } from "../lib/store";
import { remote } from "../lib/transport";
import { holdsUpdate, useUpdate } from "../lib/updater";
import { CollabChip } from "./Collab";
import DeckActions, { DeckMenu } from "./DeckActions";
import { History } from "./History";
import { unsentOk } from "./Trust";

export const Mark = () => (
	<svg className="mark" viewBox="0 0 16 16" aria-hidden>
		<rect x="1.5" y="4" width="11" height="7.5" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
		<circle cx="12.6" cy="4.2" r="2.6" fill="var(--accent)" />
	</svg>
);

/** 덱을 닫기 전에(처음 화면으로 · 창 닫기) — 끝나지 않은 작업 · 보내지 않은 요청 글 · 들어와 있는 팀원이 있으면 묻는다. 닫아도 되면 true.
 *  2026.11.27 : 전에는 묻지 않고 돌던 Claude 요청을 멈추고, 쓰던 요청 글을 버렸다 */
async function leaveOk(to: "home" | "quit"): Promise<boolean> {
	const why = holdsUpdate();
	const msg = why === "work" ? tNow("leaveWork") : why === "draft" ? tNow("leaveDraft") : why === "members" ? tNow("leaveMembers") : null;
	if (!msg) return true;
	const label = to === "home" ? tNow("leaveHome") : tNow("quit");
	return ask(msg, { title: label, kind: "warning", okLabel: label, cancelLabel: tNow("cancel") }).catch(() => true);
}

export default function TitleBar({ onSettings, settingsOpen }: { onSettings: () => void; settingsOpen: boolean }) {
	const t = useT();
	const deck = useDeck((s) => s.deck);
	const versions = useDeck((s) => s.versions);
	const releases = useDeck((s) => s.releases);
	const close = useDeck((s) => s.closeProject);
	const saveDeck = useDeck((s) => s.saveDeck);
	// 협업 브라우저에는 창이 없다 — 창 단추 · 끌기는 호스트 앱만
	const win = remote ? null : getCurrentWindow();
	// 창 닫기(× · Alt+F4) — 처음 화면 단추와 같이 묻는다. 묻는 동안 창은 그대로다.
	// 이 PC 에만 있는 변경이 있으면 그것도 묻는다(Trust.tsx unsentOk). 처리기를 둘 두면 먼저 끝난 쪽이 창을 닫아 버려 한 처리기에서 차례로 묻는다
	useEffect(() => {
		if (!win) return;
		const un = win.onCloseRequested(async (e) => { if (!(await leaveOk("quit")) || !(await unsentOk())) e.preventDefault(); });
		return () => { un.then((f) => f()); };
	}, []);

	const [max, setMax] = useState(false);
	const [list, setList] = useState(false);
	// 리본 「파일」의 처음 화면 · 버전 기록
	useEffect(() => {
		const un = [onAppCmd("history", () => setList(true)), onAppCmd("home", async () => { if (!remote && (await leaveOk("home"))) close(); })];
		return () => un.forEach((f) => f());
	}, []);
	useEffect(() => {
		if (!win) return;
		win.isMaximized().then(setMax);
		const un = win.onResized(() => win.isMaximized().then(setMax));
		return () => { un.then((f) => f()); };
	}, []);
	const head = versions[0];
	const lastRel = releases[releases.length - 1];
	const line = useDeck((s) => s.line);
	const holds = useDeck((s) => s.holds.length);
	const titleRef = useRef<HTMLInputElement>(null);

	return (
		<header className="titlebar" data-tauri-drag-region onDoubleClick={(e) => { if (e.target === e.currentTarget) win?.toggleMaximize(); }}>
			<div className="left" data-tauri-drag-region>
				<Mark />
				<div className="crumb">
					{deck ? (
						<>
							{!remote && <><button className="crumb-home" onClick={async () => { if (await leaveOk("home")) close(); }}>{t("home")}</button><span className="dim">/</span></>}
							<input
								ref={titleRef}
								className="title"
								defaultValue={deck.title}
								readOnly={remote}
								key={deck.title}
								size={Math.max(4, deck.title.length + 1)}
								aria-label={t("name")}
								onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { (e.target as HTMLInputElement).value = deck.title; (e.target as HTMLInputElement).blur(); } }}
								onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== deck.title) saveDeck({ ...deck, title: v }); }}
							/>
							{!remote && <DeckMenu titleRef={titleRef} />}
							{head && (
								<span className="stampwrap">
								<button className={"stamp" + (list ? " on" : "") + (line?.sian ? " sian" : "")} onClick={() => setList(!list)} title={t("versions")} aria-expanded={list}>
									{/* 어느 줄인가 — 가지면 가지 이름. 줄기면 줄 이름은 감추고 변경 번호만 (대부분은 줄기만 쓴다) */}
									{line?.sian && <i className="line">{line.name ?? line.sian}</i>}
									<b>#{head.n}</b>
									{/* 마지막 판(확정본) — 변경 기록과 같은 꼬리표. 그 뒤로 변경이 더 쌓였으면 몇 개인지 */}
									{lastRel && <><i className="rtag">{verOf(lastRel.tag)}</i>{head.n - lastRel.n > 1 ? `+${head.n - lastRel.n - 1}` : ""}</>}
									{holds > 0 && <i className="held-dot" title={t("heldTitle")}>{holds}</i>}
									<span className="caret" aria-hidden>▾</span>
								</button>
								{/* 변경 번호 바로 아래로 편다 */}
								{list && <History onClose={() => setList(false)} />}
								</span>
							)}
							<UndoRedo />
						</>
					) : (
						<span className="title" style={{ fontWeight: 600 }}>ClaudePPT</span>
					)}
				</div>
			</div>
			{/* 가운데는 비워 창을 끄는 자리로 둔다 — 2026.11.30 : 「한 장씩 · 이어 보기」는 보기 전환이라 아래 상태줄(확대 · 슬라이드 쇼 옆)로 옮겼다 */}
			<div className="center" data-tauri-drag-region />
			<div className="right" data-tauri-drag-region>
				<CollabChip />
				{!remote && <UpdateChip />}
				{deck && !remote && <DeckActions />}
				{!remote && <button className={"tb-btn" + (settingsOpen ? " on" : "")} onClick={onSettings} title={t("settings") + " (Ctrl+,)"} aria-label={t("settings")} data-settings-toggle>
					<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /><circle cx="10.5" cy="4.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="5.5" cy="11.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
				</button>}
				{win && <div className="win">
					<button onClick={() => win.minimize()} aria-label={t("minimize")}><svg width="10" height="10" aria-hidden><path d="M0 5.5h10" stroke="currentColor" /></svg></button>
					<button onClick={() => win.toggleMaximize()} aria-label={t("maximize")}>
						{max ? <svg width="10" height="10" aria-hidden><path d="M2.5.5h7v7M.5 2.5h7v7h-7z" fill="none" stroke="currentColor" /></svg> : <svg width="10" height="10" aria-hidden><rect x=".5" y=".5" width="9" height="9" fill="none" stroke="currentColor" /></svg>}
					</button>
					<button className="x" onClick={() => win.close()} aria-label={t("quit")}><svg width="10" height="10" aria-hidden><path d="M.5.5l9 9M9.5.5l-9 9" stroke="currentColor" /></svg></button>
				</div>}
			</div>
		</header>
	);
}

/** 되돌리기 · 다시 실행 — 손으로 고친 것(끌기 · 방향키 · 글 고치기 · 지우기)만 한 걸음씩. Claude 턴은 판으로 되돌린다.
 *  2026.11.24 : 단축키(Ctrl+Z · Ctrl+Y)만 있어 있는 줄 몰랐다 — 판 번호 옆에 단추로 둔다 */
function UndoRedo() {
	const t = useT();
	const hist = useDeck((s) => s.hist);
	// 지난 판을 보는 중 · Claude 가 고치는 중에는 store 가 받지 않는다 — 단추도 끈다
	const off = useDeck((s) => !!s.preview || !!s.running);
	return (
		<span className="undoredo">
			<button className="tb-btn icon" onClick={() => useDeck.getState().undo()} disabled={off || !hist.u} title={`${t("undo")} (Ctrl+Z)`} aria-label={t("undo")}>
				<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><path d="M5.5 3 2.5 6l3 3M2.5 6h7a4 4 0 0 1 0 8H7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
			</button>
			<button className="tb-btn icon" onClick={() => useDeck.getState().redo()} disabled={off || !hist.r} title={`${t("redo")} (Ctrl+Y)`} aria-label={t("redo")}>
				<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><path d="M10.5 3l3 3-3 3M13.5 6h-7a4 4 0 0 0 0 8H9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
			</button>
		</span>
	);
}

/** 새 판 칩 — 새 판이 있을 때만 제목 줄 오른쪽에 선다. 처음 찾은 판이면 설명을 저절로 펴고(notified), 「나중에」로 접어도 칩은 남는다.
 *  받는 중에는 칩이 진행률이 된다 — 다 받으면 앱이 다시 켜진다 */
function UpdateChip() {
	const t = useT();
	const u = useUpdate();
	const ref = useRef<HTMLSpanElement>(null);
	const [open, setOpen] = useState(false);
	const show = open || u.notified;
	const close = () => { setOpen(false); if (useUpdate.getState().notified) useUpdate.getState().dismiss(); };
	useEffect(() => {
		if (!show) return;
		const k = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
		const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
		addEventListener("mousedown", k);
		addEventListener("keydown", esc);
		return () => { removeEventListener("mousedown", k); removeEventListener("keydown", esc); };
	}, [show]);
	// 받는 중 · 설치 중이면 칩이 진행률 · 상태가 된다. 받아 두었으면(ready) 쉬는 틈에 저절로 설치한다 — 칩의 단추로 바로 설치할 수도 있다
	if (!["available", "downloading", "ready", "installing"].includes(u.phase)) return null;
	const busy = u.phase === "downloading" || u.phase === "installing";
	return (
		<span className="upd" ref={ref}>
			<button className={"upd-chip" + (show ? " on" : "")} onClick={() => (show ? close() : setOpen(true))} disabled={busy} aria-expanded={show}>
				<i aria-hidden />
				{u.phase === "installing" ? t("updateInstalling") : busy ? <span className="mono">{Math.round(u.progress * 100)}%</span> : <>{t("updateReady")} <span className="mono">{u.version}</span></>}
			</button>
			{show && !busy && (
				<div className="pop upd-pop" role="dialog" aria-label={t("update")}>
					<div className="head"><b>ClaudePPT <span className="mono">{u.version}</span></b></div>
					{u.notes && <div className="upd-notes">{u.notes}</div>}
					{u.phase === "ready" && <div className="upd-queued">{t("updateQueued")}</div>}
					<div className="acts">
						<button className="ghost" onClick={close}>{t("updateLater")}</button>
						<button className="send" onClick={() => { close(); u.install(); }}>{t("updateNow")}</button>
					</div>
				</div>
			)}
		</span>
	);
}

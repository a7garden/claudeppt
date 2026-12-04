// 사용자 제목 줄 — 끌어서 창 옮기기 · 두 번 눌러 최대화(Tauri 의 끌기 영역이 맡는다). Windows 데스크톱 앱(PowerPoint) 꼴의 세 칸:
//   왼쪽   빠른 실행(처음 화면 · 실행 취소 · 다시 실행). 처음 화면에서는 마스코트(Mascot.tsx)
//   가운데 덱 이름과 그 메뉴(이름 바꾸기 · 페이지 설정 · 폴더) · 줄과 변경 번호(누르면 변경 기록 그래프)
//   오른쪽 덱 일(공유 · 내보내기) · 새 판 | 창 단추
// 2026.11.18 : 가운데의 보기 · 핀 · 편집 모드를 걷었다 — 무대 도구 띠(고르기 · 펜 · 화살표 · 범위) 하나로 합쳤다.
//              무대 아래 판 줄기(눈금 띠)도 걷고 판 번호를 누르면 여는 판 목록으로 옮겼다 — 눈금이 거의 안 보이면서 자리만 먹었다.
// 2026.12.01 : 「홈 / 덱 이름 · 번호 · 되돌리기」가 왼쪽에 한 줄로 붙어 웹 페이지의 길 표시처럼 읽혔다. 문서 이름은 Office 처럼 가운데로,
//              편집 명령은 왼쪽 빠른 실행으로 나눴다. 덱 일과 앱 일 사이에는 가는 세로줄을 두어 설정이 덱 단추의 하나로 읽히지 않게 했다.
//              덱 일을 PowerPoint 처럼 리본 탭 줄 오른쪽에 두지 않은 까닭: 리본은 가운데 열에만 있어 가장 좁은 창(1080)에서 548px 이고 탭만으로 찬다
// 2026.12.01 : 왼쪽 앱 표시와 오른쪽 설정 단추를 걷었다. 앱 표시는 누를 수도 없이 빠른 실행 앞자리를 먹었고,
//              설정은 Office 처럼 「파일 › 옵션」 · Ctrl+, · 대화칸 /settings · 처음 화면 단추에서 연다. 덱 일과 나란히 서서 덱 단추의 하나로 읽혔다.
//              빠른 실행 단추는 28px 정사각으로 맞춰 쪽 목록 왼쪽 끝과 줄을 맞춘다
// 2026.12.01 : 처음 화면에는 리본(파일 › 옵션)이 없어 설정을 열 길이 Ctrl+, 뿐이었다 — 덱이 열리지 않은 동안만 오른쪽에 설정(톱니) 단추를 둔다
// 2026.12.01 : 설정 단추를 덱이 열려 있을 때도 제목 줄 오른쪽에 되살렸다(사용자 요청) — 「파일 › 옵션」 · Ctrl+, 만으로는 찾기 어려웠다.
//              덱 일(공유 · 내보내기)과는 가는 세로줄로 갈라 덱 단추의 하나로 읽히지 않게 한다. 처음 화면만의 톱니는 이것으로 합쳤다
// 2026.12.02 : 공유 덱 창(앱으로 들어간 협업)도 주 창과 같은 제목 줄로 — Windows 제목 줄을 걷고(collab.rs collab_join) 창 단추 · 처음 화면 단추 · 내보내기를 둔다.
//              처음 화면 단추는 이 창을 닫는다(공유 덱 창에는 처음 화면이 없고, 닫으면 주 창으로 돌아간다). 협업 브라우저는 창이 없어 창 단추 · 처음 화면이 없다
// 2026.12.03 : 처음 화면 왼쪽의 앱 이름(Decko)을 걷고 앱 아이콘의 마스코트를 둔다. 마우스를 따라 보고, 누르면 새 덱 주제 칸으로 간다.
//              처음에는 가운데에 덱 화면에서도 두었으나, 덱 이름 옆에서 눈에 걸려 왼쪽 위로 옮기고 처음 화면에만 둔다
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { ask, message } from "@tauri-apps/plugin-dialog";
import { api } from "../lib/api";
import { isMain, openWindow } from "../lib/windows";
import { stopHost, useCollab } from "../lib/collab";
import { useEffect, useRef, useState } from "react";
import { appCmd, onAppCmd } from "../lib/appCmd";
import { tNow, useT } from "../lib/i18n";
import { useDeck, verOf } from "../lib/store";
import { appWindow, remote } from "../lib/transport";
import { holdsUpdate, useUpdate } from "../lib/updater";
import { CollabChip } from "./Collab";
import DeckActions, { DeckMenu } from "./DeckActions";
import { History } from "./History";
import Mascot from "./Mascot";
import { Tour, useTour } from "./Tour";
import { unsentOk } from "./Trust";

/** 덱을 닫기 전에(처음 화면으로 · 창 닫기) — 끝나지 않은 작업 · 보내지 않은 요청 글 · 들어와 있는 팀원이 있으면 묻는다. 닫아도 되면 true.
 *  2026.11.27 : 전에는 묻지 않고 돌던 Claude 요청을 멈추고, 쓰던 요청 글을 버렸다
 *  2026.12.02 : 처음 화면으로 갈 때는 「새 창에서 열기」도 고른다 — 돌던 작업을 두고 다른 덱을 보려고 홈을 누르면 멈추거나 기다리는 길밖에 없었다.
 *               그 길을 고르면 이 덱은 그대로 두고(false) 처음 화면을 새 창에 연다 */
async function leaveOk(to: "home" | "quit"): Promise<boolean> {
	const why = holdsUpdate();
	const msg = why === "work" ? tNow("leaveWork") : why === "draft" ? tNow("leaveDraft") : why === "members" ? tNow("leaveMembers") : null;
	if (!msg) return true;
	// 2026.12.04 : Claude 가 도는 중에 홈을 누르면 묻지 않고 멈추지도 않는다(사용자: 홈으로 가면 멈춘다는데 돌게 할 수 없나).
	//   처음 화면을 새 창에 앞으로 열고 이 덱 창은 뒤에 그대로 둔다. 이 창의 Claude 는 그대로 돌고, 끝나면 작업 표시줄 단추가 깜빡인다(아래 TitleBar).
	//   창을 최소화하지 않는 까닭: 숨은 웹뷰는 타이머 · 그리기가 늦춰져, 턴 중 쪽을 그려 보는 도구(mcp.rs)가 굼떠질 수 있다
	//   덱 하나에 창 하나라(windows.ts) 도는 턴을 처음 화면과 한 창에 둘 수 없다. 처음 화면에서 그 덱을 누르면 이 창이 앞으로 온다(HeldElsewhere)
	if (to === "home" && why === "work") {
		openWindow();
		return false;
	}
	if (to === "home") {
		const yes = tNow("winNewHome"), no = tNow("leaveHomeAnyway");
		const r = await message(msg, { title: tNow("leaveHome"), kind: "warning", buttons: { yes, no, cancel: tNow("cancel") } }).catch(() => "Cancel");
		if (r === "Yes" || r === yes) openWindow();
		return r === "No" || r === no;
	}
	// 다른 창이 남는 창 닫기는 앱을 끄지 않는다 — 「창 닫기」로 묻는다
	const label = (await api.windowOthers().catch(() => 0)) ? tNow("winClose") : tNow("quit");
	return ask(msg, { title: label, kind: "warning", okLabel: label, cancelLabel: tNow("cancel") }).catch(() => true);
}

export default function TitleBar() {
	const t = useT();
	// 덱 전체가 아니라 제목만 — 덱을 고칠 때마다 제목 줄 · 내보내기 메뉴가 다시 그려지지 않게
	const deck = useDeck((s) => !!s.deck);
	const title = useDeck((s) => s.deck?.title ?? "");
	const versions = useDeck((s) => s.versions);
	const releases = useDeck((s) => s.releases);
	const close = useDeck((s) => s.closeProject);
	const saveDeck = useDeck((s) => s.saveDeck);
	// 협업 브라우저에는 창이 없다 — 창 단추 · 끌기는 앱 창만 (공유 덱 창은 창 조작 권한만 있다)
	const win = remote && !appWindow ? null : getCurrentWindow();
	// 창 닫기(× · Alt+F4) — 처음 화면 단추와 같이 묻는다. 묻는 동안 창은 그대로다.
	// 이 PC 에만 있는 변경이 있으면 그것도 묻는다(Trust.tsx unsentOk). 처리기를 둘 두면 먼저 끝난 쪽이 창을 닫아 버려 한 처리기에서 차례로 묻는다
	// 2026.12.02 : 다른 덱 창이 남으면 (windows.ts) — 덱을 닫아(도는 Claude 를 멈추고 덱을 놓는다) 창을 없앤다.
	//   main 은 없애지 않고 숨긴다: CLI 통로 · 협업 서버 · 업데이트를 main 화면이 맡는다. 마지막 창이 닫히면 Rust 가 앱을 끈다 (windows.rs on_event)
	useEffect(() => {
		// 공유 덱 창은 사건을 듣지 못한다(권한 없음) — 닫기 전에 물을 것도 소유자 몫이다
		if (!win || remote) return;
		const un = win.onCloseRequested(async (e) => {
			if (!(await leaveOk("quit")) || !(await unsentOk())) return e.preventDefault();
			// 이 창이 덱을 공유하고 있었으면 끈다 — 창이 사라지면 서버는 켜진 채 덱 소식을 올릴 화면이 없다.
			// 2026.12.03 : 마지막 창(앱이 꺼진다)보다 먼저 끈다. 전에는 마지막 창이면 끄지 않고 닫혀, 참여자는 「공유를 껐다」를 받지 못하고 「다시 연결하는 중」만 보았다
			if (useCollab.getState().info) await stopHost().catch(() => {});
			if (isMain && !(await api.windowOthers().catch(() => 0))) return;
			e.preventDefault();
			await useDeck.getState().closeProject().catch(() => {});
			if (isMain) await win.hide(); else await win.destroy();
		});
		return () => { un.then((f) => f()); };
	}, []);

	// 홈을 새 창에 열어 두고 뒤에 둔 덱 창(leaveOk)의 Claude 가 끝나면 작업 표시줄 단추를 깜빡여 알린다
	const running = useDeck((s) => !!s.running);
	const wasRunning = useRef(false);
	useEffect(() => {
		if (wasRunning.current && !running && win && !remote) {
			if (!document.hasFocus()) void win.requestUserAttention(UserAttentionType.Informational).catch(() => {});
		}
		wasRunning.current = running;
	}, [running]);

	const [max, setMax] = useState(false);
	const [list, setList] = useState(false);
	// 리본 「검토 › 변경 기록」
	useEffect(() => onAppCmd("history", () => setList(true)), []);
	useEffect(() => {
		if (!win) return;
		const sync = () => void win.isMaximized().then(setMax, () => {});
		sync();
		// 공유 덱 창은 창 사건을 듣지 못해 화면 크기 바뀜으로 다시 묻는다
		if (remote) { addEventListener("resize", sync); return () => removeEventListener("resize", sync); }
		const un = win.onResized(sync);
		return () => { un.then((f) => f()); };
	}, []);
	const head = versions[0];
	const lastRel = releases[releases.length - 1];
	const line = useDeck((s) => s.line);
	const holds = useDeck((s) => s.holds.length);
	const titleRef = useRef<HTMLInputElement>(null);

	return (
		// 2026.12.01 : 머리 자신에 걸었던 두 번 누르기(최대화)를 걷었다 — Tauri 끌기 영역이 이미 두 번 누르기로 최대화해, 빈 가운데를 두 번 누르면 두 번 바뀌어 제자리였다
		<header className="titlebar" data-tauri-drag-region>
			<div className="left" data-tauri-drag-region>
				{deck ? (
					<span className="qat">
						{(!remote || win) && <button className="tb-btn icon" onClick={async () => { if (remote) void win!.close(); else if (await leaveOk("home")) close(); }} title={t(remote ? "sharedClose" : "rbFileHome")} aria-label={t(remote ? "sharedClose" : "rbFileHome")}>
							<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><path d="M2.5 7.5 8 3l5.5 4.5M4 6.5V13h3v-3.5h2V13h3V6.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
						</button>}
						{/* 새 창 (2026.12.02) — 이 덱 · 도는 Claude 를 그대로 두고 다른 덱을 새 창에서 연다 */}
						{!remote && <button className="tb-btn icon" onClick={() => openWindow()} title={`${t("winNew")} (Ctrl+Shift+N)`} aria-label={t("winNew")}>
							<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><path d="M5.5 2.5h8v8M2.5 5.5h8v8h-8zM6.5 7.8v3.4M4.8 9.5h3.4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
						</button>}
						<UndoRedo />
					</span>
				) : (
					<Mascot />
				)}
			</div>
			<div className="center" data-tauri-drag-region>
				{deck && (
					<div className="crumb" data-tauri-drag-region>
						<input
							ref={titleRef}
							className="title"
							defaultValue={title}
							readOnly={remote}
							key={title}
							size={Math.max(4, (title || t("untitled")).length + 1)}
							// 제목 없이 만든 덱 (2026.12.04): 첫 요청에서 Claude 가 지을 때까지 자리 글로
							placeholder={t("untitled")}
							aria-label={t("name")}
							onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { (e.target as HTMLInputElement).value = title; (e.target as HTMLInputElement).blur(); } }}
							onBlur={(e) => { const v = e.target.value.trim(), d = useDeck.getState().deck; if (d && v && v !== d.title) saveDeck({ ...d, title: v }); }}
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
					</div>
				)}
			</div>
			<div className="right" data-tauri-drag-region>
				{/* 덱 일 — 공유 칩은 공유 중이면 처음 화면에서도 · 협업 브라우저에서는 들어온 사람 목록으로 선다 */}
				<CollabChip />
				{deck && <DeckActions />}
				{/* 앱 일 — 덱이 열려 있을 때만 덱 일과 가는 세로줄로 가른다. 설정은 누르면 열고 다시 누르면 닫는다 (열림은 .app:has(.settings) 로 칠한다) */}
				{deck && !remote && <i className="tb-sep" aria-hidden />}
				{!remote && <UpdateChip />}
				{/* 도움말 — 지금 화면의 주요 자리를 차례로 비추는 따라 하기 (Tour.tsx · 2026.12.02) */}
				{!remote && (
					<button className="tb-btn icon" onClick={() => useTour.getState().start()} title={t("tourTitle")} aria-label={t("tourTitle")}>
						<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M6.2 6.3a1.9 1.9 0 0 1 3.7.4c0 1.3-1.9 1.6-1.9 2.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /><circle cx="8" cy="11.6" r=".85" fill="currentColor" /></svg>
					</button>
				)}
				{!remote && <Tour />}
				{!remote && (
					<button className="tb-btn icon" data-settings-toggle onClick={() => appCmd("settingsToggle")} title={`${t("settings")} (Ctrl+,)`} aria-label={t("settings")}>
						<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden><path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /><circle cx="10.5" cy="4.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="5.5" cy="11.5" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
					</button>
				)}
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
					<div className="head"><b>Decko <span className="mono">{u.version}</span></b></div>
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

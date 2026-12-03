// 처음 화면 「공유 프레젠테이션」 (2026.11.30) — 팀원이 공유한 프레젠테이션에 참여하고, 참여했던 것을 다시 여는 곳.
//   전에는 「최근 프레젠테이션」 머리의 「공유 프레젠테이션 열기」 단추가 링크 칸을 폈고, 참여했던 곳은 주소 글자 칩 한 줄이었다.
//   칩은 소유자 PC 주소(mono 글자)로 읽혀 무엇을 여는지 몰랐고, 복사해 둔 링크는 단추 글자 색만 바뀌어 지나치기 쉬웠다.
// 2026.12.02 : 초대 링크 넣기를 카드 줄에서 떼어 가운데 대화 상자(JoinDialog)로 옮겼다. 머리 단추를 누르면 카드 줄이 새로 펴지며
//   아래 최근 목록을 밀어냈고, 펴진 칸을 닫는 단추가 없었다. 복사해 둔 링크도 카드로 끼어들지 않고 머리 단추의 점 · 대화 상자 안 제안으로 알린다.
//   카드 줄은 참여했던 프레젠테이션만 보인다 (없으면 숨긴다).
//
//   SharedDecks   참여했던 프레젠테이션 카드 줄 (처음 화면 「공유 프레젠테이션」 보기 · 2026.12.02)
//   JoinDialog    초대 링크로 참여 — 입력칸 · 복사한 링크 제안 · 실패 까닭 · 받은 변경 파일(.cpptb)로 참여. Esc · 바깥 누르기 · × 로 닫는다
//   useInviteClip 클립보드의 초대 링크 (무시 · 참여한 것은 뺀다) · useInvitePaste 입력칸 밖 Ctrl+V
//   SharedCard    참여했던 프레젠테이션 한 장 · 관리 메뉴
//   MineToggle    내 PC 의 Claude 붙이기
import { open } from "@tauri-apps/plugin-dialog";
import { memo, useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { openAny } from "../lib/flows";
import { useT } from "../lib/i18n";
import { inviteInClip, isInvite, sharedOf, tryJoin } from "../lib/join";
import { originOf, type RunnerState, setMine, useRunners } from "../lib/runner";
import { type SharedDeck, useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";
import { below, openMenu } from "./ContextMenu";

/** 클립보드의 초대 링크 · 다시 묻지 않을 링크(무시했거나 이미 참여한 것). 창에 초점이 돌아올 때마다 다시 읽는다 */
const useClip = create<{ clip: string | null; skip: string | null }>(() => ({ clip: null, skip: null }));
const skipClip = (u: string) => useClip.setState({ skip: u });

export function useInviteClip(): string | null {
	const { clip, skip } = useClip();
	useEffect(() => {
		const look = () => inviteInClip().then((clip) => useClip.setState({ clip }));
		look();
		addEventListener("focus", look);
		return () => removeEventListener("focus", look);
	}, []);
	return clip && clip !== skip ? clip : null;
}

/** 입력칸 밖에서 붙여 넣은 초대 링크 — 프레젠테이션 이름 · 요청 칸에 붙여 넣은 것은 그 칸의 글이다 */
export function useInvitePaste(on: (link: string) => void) {
	const ref = useRef(on);
	ref.current = on;
	useEffect(() => {
		const k = (e: ClipboardEvent) => {
			if ((e.target as Element).closest?.("input, textarea, [contenteditable]")) return;
			const s = e.clipboardData?.getData("text") ?? "";
			if (isInvite(s)) { e.preventDefault(); ref.current(s.trim()); }
		};
		addEventListener("paste", k);
		return () => removeEventListener("paste", k);
	}, []);
}

/** 참여 하나 — 지금 참여하는 링크 · 실패 까닭. 성공하면 그 링크를 다시 묻지 않는다 */
function useJoin(onDone?: () => void) {
	const [entering, setEntering] = useState<string | null>(null);
	// url 은 실패를 적을 자리(카드의 링크 · 대화 상자는 「dlg」), raw 는 다시 시도할 링크
	const [fail, setFail] = useState<{ url: string; msg: string; raw: string } | null>(null);
	const enter = async (u: string, from: string = u) => {
		if (entering) return;
		setEntering(from);
		setFail(null);
		const e = await tryJoin(u);
		setEntering(null);
		if (e === null) { skipClip(u); onDone?.(); }
		else if (e) setFail({ url: from, msg: e, raw: u });
	};
	return { entering, fail, setFail, enter };
}

// 2026.11.30 : memo — 처음 화면의 주제 칸은 Home 상태라, 글자 하나 칠 때마다 이 줄 전체와 카드가 다시 그려졌다
export default memo(SharedDecks);

/** 2026.12.02 : 처음 화면 왼쪽 「공유 프레젠테이션」 보기 안으로 옮겼다(Library.tsx). 제목 · 수는 그 보기의 머리가 단다 */
function SharedDecks() {
	const t = useT();
	const shared = useSettings((x) => x.s.shared);
	const { entering, fail, enter } = useJoin();
	if (!shared.length) return null;
	return (
		<section className="shared-band" aria-label={t("sharedDecks")}>
			<div className="shared-grid">
				{shared.map((x) => (
					<SharedCard key={x.url} x={x} busy={entering === x.url} disabled={!!entering} fail={fail?.url === x.url ? fail.msg : null} onOpen={() => enter(x.url)} />
				))}
			</div>
		</section>
	);
}

/** 초대 링크로 참여 — initial 이 초대 링크 꼴이면 열자마자 참여한다 (입력칸 밖 Ctrl+V) */
export function JoinDialog({ initial = "", onClose }: { initial?: string; onClose: () => void }) {
	const t = useT();
	const [link, setLink] = useState(initial);
	const clip = useInviteClip();
	const { entering, fail, setFail, enter } = useJoin(onClose);
	const box = useRef<HTMLDivElement>(null);
	// 한 번만 — 개발 모드의 두 번 그리기에서 창이 둘 뜨지 않게
	const auto = useRef(false);
	useEffect(() => { if (!auto.current && isInvite(initial)) { auto.current = true; void enter(initial.trim(), "dlg"); } }, []);
	useEffect(() => {
		const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
		addEventListener("keydown", esc);
		return () => removeEventListener("keydown", esc);
	}, [onClose]);
	// 복사한 링크가 이미 참여했던 곳이면 그 이름으로 「다시 참여」
	const again = clip ? sharedOf(clip) : undefined;
	const typed = link.trim();
	const busy = !!entering;
	// 링크 대신 받은 변경 파일 — 서명 기록을 검증한 뒤 팀의 프레젠테이션으로 연다 (flows.ts openAny · sync.rs sync_open).
	// 2026.12.03 : 처음 화면 「ClaudePPT 파일 열기」에 있던 것을 옮겼다. 사본을 들이는 .cppt 와 달리 팀에 들어가는 일이라 참여 쪽에 둔다
	const fromFile = async () => {
		const p = await open({ filters: [{ name: t("cpptbName"), extensions: ["cpptb"] }] });
		if (typeof p !== "string") return;
		onClose();
		await openAny(p);
	};
	return (
		<div className="xd-back" onMouseDown={(e) => { if (!box.current?.contains(e.target as Node)) onClose(); }}>
			<div className="xd join-dlg" role="dialog" aria-modal="true" aria-labelledby="join-h" ref={box}>
				<div className="join-head">
					<h3 id="join-h">{t("joinShared")}</h3>
					<button className="x" onClick={onClose} aria-label={t("close")} title={`${t("close")} (Esc)`}>×</button>
				</div>
				<p className="dim">{t("joinNote")}</p>
				{clip && !typed && (
					<div className="join-clip">
						<div>
							<span className="from">{t("joinClipK")}</span>
							<b>{again?.title || (again ? where(again.url, t) : t("joinClipNew"))}</b>
							<span className="meta">{entering === "clip" ? t("joinBusy") : again ? t("joinClipAgain") : t("joinClipNote")}</span>
						</div>
						<button className="send" disabled={busy} onClick={() => enter(clip, "clip")}>{t("joinGo")}</button>
						<button className="ghost" disabled={busy} onClick={() => skipClip(clip)}>{t("joinClipSkip")}</button>
					</div>
				)}
				{/* 링크를 붙여 넣으면 바로 참여 · 손으로 적었으면 Enter. 초대 링크 꼴이 아니어도 보낸다 — 소유자 주소만으로도 들어간다(collab.rs collab_join) */}
				<form onSubmit={(e) => { e.preventDefault(); if (typed) enter(typed, "dlg"); }}>
					<input className="field" autoFocus value={link} disabled={busy} placeholder={t("joinPh")} spellCheck={false} aria-label={t("joinPh")}
						onChange={(e) => { setLink(e.target.value); setFail(null); if (isInvite(e.target.value)) enter(e.target.value.trim(), "dlg"); }} />
					{fail && (fail.url === "dlg" || fail.url === "clip") && <p className="err" role="alert">{fail.msg}</p>}
					<div className="acts">
						<span className="dim">{entering === "dlg" ? t("joinBusy") : ""}</span>
						<button type="button" className="ghost" onClick={onClose}>{t("cancel")}</button>
						{fail && (fail.url === "dlg" || fail.url === "clip") && !typed
							? <button type="button" className="send" disabled={busy} onClick={() => enter(fail.raw, fail.url)}>{t("joinRetry")}</button>
							: <button className="send" disabled={busy || !typed}>{t("joinGo")}</button>}
					</div>
				</form>
				<div className="join-file">
					<span>{t("joinFileNote")}</span>
					<button type="button" className="ghost" disabled={busy} onClick={fromFile}>{t("joinFile")}</button>
				</div>
			</div>
		</div>
	);
}

/** 소유자 — 앱 링크는 열쇠 대신 「앱끼리 연결」, 브라우저 링크는 주소 */
const where = (u: string, t: ReturnType<typeof useT>) => (u.startsWith("claudeppt:") ? t("sharedViaApp") : u.replace(/^https?:\/\//, "").replace(/\/$/, ""));

/** 「오늘 · 어제 · 3일 전」 — 날짜보다 언제 들어갔는지가 빨리 읽힌다. 일주일이 넘으면 날짜 */
function ago(at: number, lang: string) {
	const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const n = Math.round((day(new Date()) - day(new Date(at))) / 86400000);
	if (n < 0 || n > 7) return new Date(at).toLocaleDateString(lang);
	return new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(-n, "day");
}

function SharedCard({ x, busy, disabled, fail, onOpen }: { x: SharedDeck; busy: boolean; disabled: boolean; fail: string | null; onOpen: () => void }) {
	const t = useT();
	const lang = useSettings((s) => s.s.lang);
	const forget = () => useSettings.getState().set((v) => ({ ...v, shared: v.shared.filter((y) => y.url !== x.url) }));
	const menu = (e: React.MouseEvent | MouseEvent) => openMenu(e, [
		{ label: t("open"), run: onOpen, disabled },
		{ label: t("runnerUse"), checked: !!x.mine, run: () => setMine(x.url, !x.mine).catch((e) => useDeck.getState().notify(String(e), "err")) },
		"-",
		{ label: t("sharedForget"), danger: true, run: forget },
	]);
	return (
		<div className={"shared-card" + (fail ? " failed" : "")} onContextMenu={menu}>
			{/* 프레젠테이션 제목은 「내 Claude」가 붙었을 때 소유자가 알려 준다 — 모르면 소유자 PC 주소 */}
			<button className="body" onClick={onOpen} disabled={disabled} title={x.url}>
				{/* 제목을 모르면 제목 자리에 주소가 서므로 위 줄은 비운다 (같은 주소가 두 번 보였다) */}
				{x.title && <span className="from">{where(x.url, t)}</span>}
				<b className={"t" + (x.title ? "" : " addr")}>{x.title || where(x.url, t)}</b>
				{/* 참여하는 동안에도 제목은 둔다 — 어느 프레젠테이션을 여는 중인지 보이게 */}
				<span className="meta">{busy ? t("joinBusy") : t("sharedJoinedAt").replace("{when}", ago(x.at, lang))}</span>
			</button>
			{fail && <p className="err" role="alert">{fail}</p>}
			<div className="foot">
				<MineToggle url={x.url} on={!!x.mine} />
			</div>
			<button className="more" aria-label={t("deckMenu")} title={t("deckMenu")} onClick={(e) => menu(below(e.currentTarget))}>⋯</button>
		</div>
	);
}

/** 「내 Claude 쓰기」 — 이 소유자에게 내 PC 의 Claude 를 붙인다 (runner.ts). 켜면 지금 상태(기다림 · 연결 · 일하는 중)를 함께.
 *  2026.11.30 : 체크칸 대신 스위치 — 카드 아래 한 줄에서 켜짐과 상태가 같이 읽힌다 */
const RUNNER_LABEL: Record<RunnerState, "runnerWaiting" | "runnerConnected" | "runnerRunning" | "runnerError" | "runnerUse"> = {
	waiting: "runnerWaiting", connected: "runnerConnected", running: "runnerRunning", error: "runnerError", off: "runnerUse",
};
function MineToggle({ url, on }: { url: string; on: boolean }) {
	const t = useT();
	const st = useRunners((r) => r.st[originOf(url)]);
	return (
		<label className={"mine" + (on ? " on" : "") + (st ? " " + st.state : "")} title={st?.detail || t("runnerUseHint")}>
			<input type="checkbox" role="switch" checked={on} onChange={() => setMine(url, !on).catch((e) => useDeck.getState().notify(String(e), "err"))} />
			{/* 켜져 있으면 이름 대신 지금 상태 — 스위치가 켜짐을 보이므로 「내 Claude 쓰기 · 내 Claude 연결됨」처럼 겹치지 않게 */}
			<span>{on && st ? t(RUNNER_LABEL[st.state]) : t("runnerUse")}</span>
		</label>
	);
}

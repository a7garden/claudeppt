// 처음 화면 「공유 프레젠테이션」 (2026.11.30) — 팀원이 공유한 프레젠테이션에 참여하고, 참여했던 것을 다시 여는 곳.
//   전에는 「최근 프레젠테이션」 머리의 「공유 프레젠테이션 열기」 단추가 링크 칸을 폈고, 참여했던 곳은 주소 글자 칩 한 줄이었다.
//   칩은 덱 주인 PC 주소(mono 글자)로 읽혀 무엇을 여는지 몰랐고, 복사해 둔 링크는 단추 글자 색만 바뀌어 지나치기 쉬웠다.
//   이제 최근 카드와 같은 열 폭의 카드 줄 하나에 모은다 — 복사해 둔 초대 링크 · 참여했던 프레젠테이션 · 링크 붙여 넣기 칸 순서.
//   참여했던 것이 없고 복사한 링크도 없으면 줄을 숨긴다(공유를 안 쓰는 사람에게 빈 칸이 늘 보이지 않게). 머리 단추 · Ctrl+V 가 펼친다.
//
//   SharedDecks   카드 줄 · 초대 링크 받기(클립보드 · 붙여 넣기 · 입력칸)
//   SharedCard    참여했던 프레젠테이션 한 장 · 관리 메뉴
//   MineToggle    내 PC 의 Claude 붙이기 (Home.tsx 에서 옮겼다)
import { memo, useEffect, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { inviteInClip, isInvite, sharedOf, tryJoin } from "../lib/join";
import { originOf, type RunnerState, setMine, useRunners } from "../lib/runner";
import { type SharedDeck, useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";
import { openMenu } from "./ContextMenu";

/** open · onOpen — 머리 「초대 링크로 참여」가 펼친 상태 (참여했던 것이 없을 때만 뜻이 있다). inputRef — 그 단추가 입력칸으로 초점을 옮긴다 */
// 2026.11.30 : memo — 처음 화면의 주제 칸은 Home 상태라, 글자 하나 칠 때마다 이 줄 전체와 카드가 다시 그려졌다. 받는 것(open · setJoinOpen · ref)은 그대로라 다시 그릴 일이 없다
export default memo(SharedDecks);

function SharedDecks({ open, onOpen, inputRef }: { open: boolean; onOpen: (v: boolean) => void; inputRef: React.RefObject<HTMLInputElement | null> }) {
	const t = useT();
	const shared = useSettings((x) => x.s.shared);
	const [link, setLink] = useState("");
	// 지금 참여하는 링크 · 실패 까닭 — 카드마다 그 카드 안에 적는다 (전에는 화면 아래 알림이라 어느 것이 실패했는지 몰랐다)
	const [entering, setEntering] = useState<string | null>(null);
	// url 은 실패를 적을 카드(링크 · 「typed」 입력칸 · 「paste」 Ctrl+V), raw 는 다시 시도할 링크
	const [fail, setFail] = useState<{ url: string; msg: string; raw: string } | null>(null);
	const [clip, setClip] = useState<string | null>(null);
	// 「무시」한 클립보드 링크 — 클립보드가 바뀔 때까지 다시 묻지 않는다
	const [skip, setSkip] = useState<string | null>(null);
	useEffect(() => {
		const look = () => inviteInClip().then(setClip);
		look();
		addEventListener("focus", look);
		return () => removeEventListener("focus", look);
	}, []);
	const enter = async (u: string, from: string = u) => {
		if (entering) return;
		setEntering(from);
		setFail(null);
		const e = await tryJoin(u);
		setEntering(null);
		// 참여한 링크는 「무시」한 것으로 둔다 — 클립보드에 그대로 남아 있어, 공유 창에서 홈으로 돌아올 때마다 같은 카드가 다시 섰다
		if (e === null) { setLink(""); setClip(null); setSkip(u); onOpen(false); }
		else if (e) setFail({ url: from, msg: e, raw: u });
	};
	// 입력칸 밖에서 붙여 넣은 초대 링크 — 칸을 열 것 없이 들어간다 (덱 이름 · 요청 칸에 붙여 넣은 것은 그 칸의 글이다)
	// 2026.11.30 : 그릴 때마다 듣개를 뗐다 붙였다 — 한 번 붙이고 늘 마지막 enter 를 부른다
	const enterRef = useRef(enter);
	enterRef.current = enter;
	useEffect(() => {
		const k = (e: ClipboardEvent) => {
			if ((e.target as Element).closest?.("input, textarea, [contenteditable]")) return;
			const s = e.clipboardData?.getData("text") ?? "";
			if (isInvite(s)) { e.preventDefault(); enterRef.current(s.trim(), "paste"); }
		};
		addEventListener("paste", k);
		return () => removeEventListener("paste", k);
	}, []);

	const invite = clip && clip !== skip ? clip : null;
	// 입력칸 · Ctrl+V 로 넣은 링크의 실패 — 까닭을 적을 입력칸이 보여야 하므로 줄을 숨기지 않는다 (숨기면 붙여 넣었는데 아무 일도 없는 것처럼 보였다)
	const formFail = fail?.url === "typed" || fail?.url === "paste" ? fail : null;
	if (!shared.length && !invite && !open && entering !== "paste" && !formFail) return null;
	// 복사한 링크가 이미 참여했던 곳이면 그 카드 대신 이 카드가 「다시 참여」로 선다 — 같은 곳이 두 장으로 보이지 않게
	const again = invite ? sharedOf(invite) : undefined;
	const typed = link.trim();
	return (
		<section className="shared-band" aria-label={t("sharedDecks")}>
			<div className="side-head">{t("sharedDecks")}<span>{shared.length || ""}</span></div>
			<div className="shared-grid">
				{invite && (
					<div className="shared-card invite" role="group" aria-label={t("joinClipK")}>
						<div className="body">
							<span className="from">{t("joinClipK")}</span>
							<b className="t">{again?.title || (again ? where(again.url, t) : t("joinClipNew"))}</b>
							<span className="meta">{again ? t("joinClipAgain") : t("joinClipNote")}</span>
						</div>
						<div className="foot">
							<button className="send" onClick={() => enter(invite)} disabled={!!entering}>{entering === invite ? t("joinBusy") : t("joinGo")}</button>
							<button className="ghost" onClick={() => setSkip(invite)} disabled={!!entering}>{t("joinClipSkip")}</button>
						</div>
						{fail?.url === invite && <p className="err" role="alert">{fail.msg}</p>}
					</div>
				)}
				{shared.filter((x) => x !== again).map((x) => (
					<SharedCard key={x.url} x={x} busy={entering === x.url} disabled={!!entering} fail={fail?.url === x.url ? fail.msg : null} onOpen={() => enter(x.url)} />
				))}
				{/* 링크를 붙여 넣으면 바로 참여 · 손으로 적었으면 Enter. 초대 링크 꼴이 아니어도 보낸다 — 덱 주인 주소만으로도 들어간다(collab.rs collab_join).
				    복사한 링크 카드가 떠 있는 동안은 숨긴다 — 할 일은 그 카드 하나이고, 다른 링크는 Ctrl+V 나 「무시」 뒤에 이 칸으로 넣는다 */}
				{(!invite || open || formFail) && <form className="shared-card join" onSubmit={(e) => { e.preventDefault(); if (typed) enter(typed, "typed"); }}>
					<div className="body">
						<label className="t" htmlFor="join-link">{t("joinShared")}</label>
						<input id="join-link" ref={inputRef} className="field" value={link} disabled={!!entering} placeholder={t("joinPh")} spellCheck={false}
							onChange={(e) => { setLink(e.target.value); setFail(null); if (isInvite(e.target.value)) enter(e.target.value.trim(), "typed"); }}
							onKeyDown={(e) => { if (e.key === "Escape") { setLink(""); setFail(null); onOpen(false); (e.target as HTMLInputElement).blur(); } }} />
						{formFail
							? <p className="err" role="alert">{formFail.msg}</p>
							: <span className="meta">{entering === "typed" || entering === "paste" ? t("joinBusy") : t("joinNote")}</span>}
					</div>
					{/* 링크 꼴이 아닌 글은 「참여」로 보낸다. 링크 꼴은 넣는 순간 참여하므로 실패했을 때만 「다시 시도」 */}
					{typed && !isInvite(typed)
						? <div className="foot"><button className="send" disabled={!!entering}>{t("joinGo")}</button></div>
						: formFail && <div className="foot"><button type="button" className="send" disabled={!!entering} onClick={() => enter(formFail.raw, formFail.url)}>{t("joinRetry")}</button></div>}
				</form>}
			</div>
		</section>
	);
}

/** 덱 주인 — 앱 링크는 열쇠 대신 「앱끼리 연결」, 브라우저 링크는 주소 */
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
			{/* 덱 제목은 「내 Claude」가 붙었을 때 덱 주인이 알려 준다 — 모르면 덱 주인 PC 주소 */}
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
			<button className="more" aria-label={t("deckMenu")} title={t("deckMenu")} onClick={(e) => {
				const r = e.currentTarget.getBoundingClientRect();
				menu({ defaultPrevented: false, preventDefault() {}, clientX: r.right, clientY: r.bottom } as MouseEvent);
			}}>⋯</button>
		</div>
	);
}

/** 「내 Claude 쓰기」 — 이 덱 주인에게 내 PC 의 Claude 를 붙인다 (runner.ts). 켜면 지금 상태(기다림 · 연결 · 일하는 중)를 함께.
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

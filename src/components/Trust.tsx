// 명부 · 승인 기록 · 주고받기 (2026.11.27, trust.rs · sync.rs): 변경 기록 창 위쪽 한 줄. 펴면 명부와 주고받기가 나온다.
//   명부      누가 승인자인지, 이 PC 를 잃으면 어떻게 되는지. 내 이름 고치기 · 복구 열쇠 만들기 · 복구 열쇠로 되찾기
//             승인자는 사람마다 「바꾸기」로 권한 · 맡은 슬라이드 · 잃은 기기 열쇠 빼기 · 명부에서 빼기, 그리고 「다른 승인자 확인 받기」 (2026.12.02)
//   주고받기  묶음 파일로 보내기 · 들이기, 공유 폴더 우편함, 이 PC 에만 있는 변경 알림
//   제안      승인자에게는 남의 제안 · 참여 요청, 승인자가 아닌 사람에게는 승인을 기다리는 내 변경
// 승인자가 한 명이고 열쇠가 이 PC 하나뿐이거나, 이 PC 에만 있는 변경이 있으면 경고색이다
import { ask as askBox, open as pickFile, save } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef, useState } from "react";
import { api, type SyncStatus, type TrustEdit, type TrustPending, type TrustPerson, type TrustRole, type TrustView } from "../lib/api";
import { tNow, useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { copyText } from "./ContextMenu";
import { askIn } from "./AskBox";

const ROLES: TrustRole[] = ["edit", "assigned", "comment", "view", "approve"];

/** 1분마다 주고받는다: 켜져 있는 명부 사람에게 iroh 로 묻고(peers.rs), 우편함을 정한 덱이면 우편함도 돈다(sync.rs).
 *  명부에 나 말고 아무도 없으면 둘 다 아무것도 하지 않는다. 앱 안 Claude 가 일하는 동안은 건너뛴다(우편함이 덱 폴더를 판으로 남기므로) */
export function useSync(dir: string | null) {
	// 앞 차례가 아직 도는 중이면 건너뛴다 : 꺼진 팀원 기다리기 · 큰 묶음 받기가 1분을 넘길 수 있다 (Rust 쪽도 sync.rs busy 로 막는다)
	const going = useRef(false);
	useEffect(() => {
		if (!dir) return;
		let live = true;
		const tick = async () => {
			const st = useDeck.getState();
			if (!live || going.current || st.running || st.dir !== dir) return;
			going.current = true;
			try { await round(st); } finally { going.current = false; }
		};
		const round = async (st: ReturnType<typeof useDeck.getState>) => {
			const p = await api.syncPeersRun(dir).catch(() => null);
			const r = await api.syncMailboxRun(dir).catch(() => null);
			if (!live) return;
			const got = (p?.received ?? 0) + (r?.received ?? 0);
			if (got) {
				st.refreshVersions();
				st.notify(tNow("syncGot").replace("{n}", String(got)), "ok");
			}
			const clash = [...(p?.conflicts ?? []), ...(r?.conflicts ?? [])];
			if (clash.length) st.notify(tNow("syncConflicts").replace("{files}", clash.join(", ")), "err", { sticky: true });
			const errs = [...(p?.errors ?? []), ...(r?.errors ?? [])];
			if (errs.length) st.notify(errs.join("\n"), "err");
		};
		const first = setTimeout(tick, 5000);
		const every = setInterval(tick, 60000);
		return () => { live = false; clearTimeout(first); clearInterval(every); };
	}, [dir]);
}

/** 창을 닫을 때 이 PC 에만 있는 변경이 있으면 붙잡는다. 우편함을 정했으면 먼저 한 번 보내 보고, 그래도 남으면 묻는다.
 *  Windows 를 끌 때는 이것이 돌지 않는다: 앱이 종료를 막을 수 없어 1분마다 주고받는 것과 경고로 줄인다 (design/분산 협업 조사 보고서) */
/** 닫아도 되면 true. 창 닫기 묻기(TitleBar leaveOk)와 한 처리기에서 차례로 부른다 : 처리기가 둘이면 먼저 끝난 쪽이 창을 닫아 버린다 */
export async function unsentOk(): Promise<boolean> {
	const st = useDeck.getState();
	if (!st.dir || st.line?.sian) return true;
	let s = await api.syncStatus(st.dir).catch(() => null);
	if (s?.unsent && s.mailbox) {
		await api.syncMailboxRun(st.dir).catch(() => null);
		s = await api.syncStatus(st.dir).catch(() => null);
	}
	if (!s?.unsent) return true;
	return (await askIn("Decko", tNow("syncCloseAsk"), [{ id: "ok", label: tNow("syncCloseAnyway"), primary: true }], tNow("syncCloseStay"))) === "ok";
}

/** 서명 대기 명부 판 한 줄 : 무엇이 바뀌는지 */
function changeText(t: ReturnType<typeof useT>, p: TrustPending) {
	const role = (r: string | null) => (r ? t(("trustRole_" + r) as "trustRole_approve") : "");
	return p.changes.map((c) =>
		c.kind === "add" ? t("pendAdd").replace("{name}", c.name).replace("{role}", role(c.to))
		: c.kind === "remove" ? t("pendRemove").replace("{name}", c.name)
		: c.kind === "role" ? t("pendRole").replace("{name}", c.name).replace("{from}", role(c.from)).replace("{to}", role(c.to))
		: c.kind === "keys" ? t("pendKeys").replace("{name}", c.name).replace("{from}", c.from ?? "").replace("{to}", c.to ?? "")
		: c.kind === "rename" ? t("pendRename").replace("{from}", c.from ?? "").replace("{to}", c.to ?? "")
		: c.kind === "slides" ? t("pendSlides").replace("{name}", c.name).replace("{from}", c.from ?? "").replace("{to}", c.to ?? "")
		: t(c.to === "true" ? "pendReviewOn" : "pendReviewOff"),
	).join(" · ");
}

/** 덱이 없을 때의 빈 목록 — 선택 함수가 부를 때마다 새 [] 를 돌려주면 zustand 5 에서 화면이 끝없이 다시 그려진다 (React 오류 #185) */
const NO_SLIDES: never[] = [];

/** 한 사람 고치기 : 권한 · 맡은 슬라이드 · 기기 열쇠 · 명부에서 빼기. 바꾸는 즉시 명부 판 하나가 된다 (맡은 슬라이드만 고른 뒤 저장) */
function PersonEdit({ p, busy, edit }: { p: TrustPerson; busy: boolean; edit: (e: TrustEdit, confirm?: { text: string; ok: string }) => void }) {
	const t = useT();
	const slides = useDeck((s) => s.deck?.slides ?? NO_SLIDES);
	const [pick, setPick] = useState<string[]>(p.slides);
	useEffect(() => setPick(p.slides), [p.slides.join()]);
	const changed = pick.length !== p.slides.length || pick.some((s) => !p.slides.includes(s));
	const setRole = (role: TrustRole) => edit({ kind: "role", person: p.id, role },
		// 내 승인 권한을 내리면 다른 승인자가 올려 주기 전에는 되돌릴 수 없다
		p.me && p.role === "approve" ? { text: t("trustDemoteAsk"), ok: t("trustDemoteGo") } : undefined);
	return (
		<div className="person-edit">
			<label className="row">
				<span>{t("trustRoleLabel")}</span>
				<select value={p.role} disabled={busy} onChange={(e) => setRole(e.target.value as TrustRole)}>
					{ROLES.map((r) => <option key={r} value={r}>{t(("trustRole_" + r) as "trustRole_approve")}</option>)}
				</select>
			</label>
			{p.role === "assigned" && (
				<div className="slides">
					<h5>{t("trustSlidesTitle")}</h5>
					{pick.length === 0 && <p>{t("trustSlidesNone")}</p>}
					<div className="picks">
						{slides.map((s, i) => (
							<label key={s.id} title={s.title || t("trustSlideUntitled")}>
								<input type="checkbox" checked={pick.includes(s.id)} disabled={busy} onChange={(e) => setPick(e.target.checked ? [...pick, s.id] : pick.filter((x) => x !== s.id))} />
								<span>{i + 1}. {s.title || t("trustSlideUntitled")}</span>
							</label>
						))}
					</div>
					{changed && (
						<div className="acts">
							<button disabled={busy} onClick={() => setPick(p.slides)}>{t("cancel")}</button>
							<button className="send" disabled={busy} onClick={() => edit({ kind: "slides", person: p.id, slides: slides.map((s) => s.id).filter((id) => pick.includes(id)) })}>{t("trustSlidesSave")}</button>
						</div>
					)}
				</div>
			)}
			{/* 기기 열쇠가 둘 이상일 때만 : 하나뿐이면 열쇠 대신 사람을 뺀다 */}
			{p.devices.length > 1 && (
				<div className="slides">
					<h5>{t("trustDevicesTitle")}</h5>
					{p.devices.map((d) => (
						<div className="row" key={d.key}>
							<span className="mono">{d.key.slice(0, 10)}{d.mine && <i className="dim"> · {t("trustDeviceThis")}</i>}</span>
							{!d.mine && <button disabled={busy} title={t("trustDeviceDropHint")} onClick={() => edit({ kind: "key", person: p.id, key: d.key }, { text: t("trustDeviceDropAsk").replace("{key}", d.key.slice(0, 10)), ok: t("trustDeviceDrop") })}>{t("trustDeviceDrop")}</button>}
						</div>
					))}
				</div>
			)}
			{!p.me && (
				<div className="acts">
					<button className="danger" disabled={busy} onClick={() => edit({ kind: "remove", person: p.id }, { text: t("trustRemoveAsk").replace("{name}", p.name), ok: t("trustRemove") })}>{t("trustRemove")}</button>
				</div>
			)}
		</div>
	);
}

export function TrustLine({ dir }: { dir: string }) {
	const t = useT();
	const notify = useDeck((s) => s.notify);
	const head = useDeck((s) => s.versions[0]?.hash);
	const [v, setV] = useState<TrustView | null>(null);
	const [sync, setSync] = useState<SyncStatus | null>(null);
	const [open, setOpen] = useState(false);
	const [secret, setSecret] = useState<{ secret: string; pending: boolean } | null>(null);
	const [ask, setAsk] = useState<"name" | "recover" | "join" | null>(null);
	const [text, setText] = useState("");
	const [roles, setRoles] = useState<Record<string, TrustRole>>({});
	const [editing, setEditing] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [tick, setTick] = useState(0);
	// 승인하다 겹친 제안 : 어느 쪽으로 병합할지 고를 때까지 그 제안 줄 아래에 둔다
	const [clash, setClash] = useState<{ key: string; id: string; files: string[] } | null>(null);

	useEffect(() => {
		let live = true;
		api.trustState(dir).then((x) => { if (live) setV(x); }, () => { if (live) setV(null); });
		api.syncStatus(dir).then((x) => { if (live) setSync(x); }, () => { if (live) setSync(null); });
		return () => { live = false; };
	}, [dir, head, tick]);
	if (!v) return null;

	const me = v.people.find((p) => p.me);
	const approvers = v.people.filter((p) => p.role === "approve");
	const reload = () => { setTick((x) => x + 1); useDeck.getState().refreshVersions(); };
	const run = async (f: () => Promise<void>) => {
		setBusy(true);
		try { await f(); } catch (e) { notify(String(e), "err"); } finally { setBusy(false); reload(); }
	};
	const submit = () => run(async () => {
		if (ask === "name") setV(await api.trustRename(dir, text));
		else if (ask === "recover") { setV(await api.trustRecover(dir, text)); notify(t("trustRecovered"), "ok"); }
		else if (ask === "join") { await api.syncJoin(dir, text); notify(t("syncJoinMade"), "ok"); }
		setAsk(null);
	});
	const makeKey = () => run(async () => { setSecret(await api.trustRecovery(dir)); });
	const exportTo = (full: boolean) => run(async () => {
		const title = useDeck.getState().deck?.title ?? "deck";
		const out = await save({ title: t(full ? "syncExportFull" : "syncExport"), defaultPath: `${title}${full ? " " + t("syncFullSuffix") : ""}.deckob`, filters: [{ name: t("deckobName"), extensions: ["deckob"] }] });
		if (!out) return;
		const made = await api.syncExport(dir, out, full);
		notify(t(made ? "syncExported" : "syncNothing"), "ok");
	});
	const importFrom = () => run(async () => {
		const f = await pickFile({ title: t("syncImport"), filters: [{ name: t("deckobName"), extensions: ["deckob"] }] });
		if (typeof f !== "string") return;
		const r = await api.syncImport(dir, f);
		if (r.chain === "foreign" || r.chain === "invalid") notify(t(r.chain === "foreign" ? "chainForeign" : "chainInvalid"), "err", { sticky: true });
		else if (r.conflicts.length) notify(t("syncConflicts").replace("{files}", r.conflicts.join(", ")), "err", { sticky: true });
		else notify(t("syncImported"), "ok");
	});
	const pickBox = () => run(async () => {
		const f = await pickFile({ directory: true, title: t("syncMailbox") });
		if (typeof f === "string") await api.syncMailboxSet(dir, f);
	});
	const runBox = () => run(async () => {
		const r = await api.syncMailboxRun(dir);
		if (r.conflicts.length) notify(t("syncConflicts").replace("{files}", r.conflicts.join(", ")), "err", { sticky: true });
		else if (r.errors.length) notify(r.errors.join("\n"), "err");
		else notify(t("syncMailboxDone").replace("{n}", String(r.received)).replace("{sent}", t(r.sent ? "syncMailboxSent" : "syncMailboxNoSend")), "ok");
	});
	const approve = (key: string, id: string, prefer?: "ours" | "theirs") => run(async () => {
		const left = await api.syncApprove(dir, key, id, prefer);
		setClash(left.length ? { key, id, files: left } : null);
		notify(left.length ? t("syncApproveClash").replace("{files}", left.join(", ")) : t("syncApproved"), left.length ? "err" : "ok", left.length ? { sticky: true } : {});
	});
	// 2026.12.03 : 받은 메인과 겹치면 경고만 남고 푸는 단추가 없었다. 브랜치 병합(History.tsx)과 같이 겹친 곳을 어느 쪽으로 할지 고른다
	const catchUp = (prefer?: "ours" | "theirs") => run(async () => {
		const left = await api.syncCatchUp(dir, prefer);
		notify(left.length ? t("syncConflicts").replace("{files}", left.join(", ")) : t("syncCaughtUp"), left.length ? "err" : "ok", left.length ? { sticky: true } : {});
	});
	const cosign = (hash: string) => run(async () => {
		const nv = await api.trustCosign(dir, hash);
		notify(t(nv.pending.some((p) => p.hash === hash) ? "pendSignedWait" : "pendSignedDone"), "ok");
	});
	// 명부 고치기 : 과반이 모자라면 서명 대기 판으로 남는다 (trust.rs change)
	const edit = (e: TrustEdit, confirm?: { text: string; ok: string }) => run(async () => {
		if (confirm && !(await askBox(confirm.text, { title: "Decko", kind: "warning", okLabel: confirm.ok, cancelLabel: t("cancel") }).catch(() => false))) return;
		const before = v.pending.length;
		const nv = await api.trustEdit(dir, e);
		setV(nv);
		if (e.kind === "remove") setEditing(null);
		notify(t(nv.pending.length > before ? "pendWaitOthers" : "trustEdited"), "ok");
	});
	const admit = (key: string) => run(async () => {
		await api.syncAdmit(dir, key, roles[key] ?? "edit");
		const nv = await api.trustState(dir);
		notify(t(nv && nv.pending.length ? "pendWaitOthers" : "syncAdmitted"), "ok");
	});

	// 명부에 나뿐이다 : 주고받을 사람이 아직 없으니 처음 받는 사람용 파일이 첫 할 일이다
	const solo = v.people.length === 1 && v.people[0].me;
	// 2026.12.03 : 혼자 쓰는 덱은 승인자 · 열쇠가 하나라 늘 fragile 이다. 첫 판부터 빨간 테두리와 「복구 열쇠 없음」이 떠
	//              「혼자 쓰면 달라 보이는 것이 없어야 한다」(design/분산 협업/1단계 설계.md 1절)를 어겼다.
	//              경고는 명부에 다른 사람이 들어온 때부터 낸다. 그때부터 이 PC 를 잃으면 남들의 줄기가 멈춘다. 혼자일 때는 펼친 칸에 단추만 둔다
	const fragile = v.approver && v.fragile && !solo;
	const warn = fragile || !v.approver || !!sync?.unsent || !!sync?.behind;
	const theirs = sync?.props.filter((p) => !p.mine) ?? [];
	// 이름 · 참여 요청 · 되찾기 입력칸 : 그 일을 부른 단추 자리에 연다
	const form = ask && (
		<form onSubmit={(e) => { e.preventDefault(); submit(); }}>
			<input className="field" autoFocus value={text} placeholder={t(ask === "name" ? "trustNamePh" : ask === "join" ? "syncJoinPh" : "trustRecoverPh")} onChange={(e) => setText(e.target.value)} />
			<div className="acts">
				<button type="button" onClick={() => setAsk(null)}>{t("cancel")}</button>
				<button className="send" disabled={busy || !text.trim()}>{t(ask === "name" ? "trustNameGo" : ask === "join" ? "syncJoinGo" : "trustRecoverGo")}</button>
			</div>
		</form>
	);
	return (
		<section className={"hist-trust" + (warn ? " warn" : "")}>
			{/* 2026.12.01 : 문제가 있으면 할 일을 요약 줄 오른쪽 단추로 바로 낸다 — 펴서 긴 설명을 읽어야 무엇을 할지 알 수 있었다 (사용자 화면 확인) */}
			<div className="sum">
			<button className="tog" aria-expanded={open} onClick={() => setOpen(!open)} title={t("trustSumHint").replace("{n}", String(v.n))}>
				<span>{t("trustSum").replace("{names}", approvers.map((p) => p.name).join(", "))}</span>
				{sync && !sync.member && <b>{t("syncNotMemberShort")}</b>}
				{sync?.member && !v.approver && <b>{t("trustNotApprover")}</b>}
				{fragile && <b>{t("trustFragile")}</b>}
				{sync?.unsent && <b>{t("syncUnsent")}</b>}
				{sync?.behind && <b>{t("syncBehind")}</b>}
				{v.approver && theirs.length > 0 && <i className="badge">{t("syncPropsN").replace("{n}", String(theirs.length))}</i>}
				{v.approver && !!sync?.joins.length && <i className="badge">{t("syncJoinsN").replace("{n}", String(sync.joins.length))}</i>}
				{v.approver && v.pending.some((p) => !p.mine) && <i className="badge">{t("pendN").replace("{n}", String(v.pending.filter((p) => !p.mine).length))}</i>}
			</button>
			{!open && fragile && <button className="send" disabled={busy} onClick={() => { setOpen(true); makeKey(); }}>{t("trustMakeKey")}</button>}
			{!open && sync?.behind && <button className="send" disabled={busy} onClick={() => setOpen(true)}>{t("syncBehindFix")}</button>}
			{!open && sync && !sync.member && <button className="send" disabled={busy} onClick={() => { setOpen(true); setText(""); setAsk("join"); }}>{t("syncJoinMake")}</button>}
			</div>
			{/* 2026.12.02 : 펼친 칸을 「지금 할 일 → 함께 쓰는 사람 → 승인할 것 → 파일로 주고받기 → 공유 폴더」 차례로 나눈다.
			    한 덩어리에 열쇠 · 이름 · 보내기 단추가 섞여 처음 보는 사람이 무엇을 왜 눌러야 하는지 몰랐다 (사용자 화면 확인).
			    복구 열쇠는 한 번만 보이므로 보이는 동안은 그것만 둔다 : 다른 단추에 묻혀 적지 않고 지나치면 되찾을 길이 없다 */}
			{open && (
				<div className="more">
					{secret ? (
						<div className="secret" role="alert">
							<h4>{t("trustSecretTitle")}</h4>
							<p>{t("trustSecretWhat")}</p>
							<p className="strong">{t("trustSecretOnce")}</p>
							{secret.pending && <p className="strong">{t("trustSecretPending")}</p>}
							<code>{secret.secret}</code>
							<div className="acts">
								<button onClick={() => { copyText(secret.secret); notify(t("trustSecretCopied"), "ok"); }}>{t("copy")}</button>
								<button className="send" onClick={() => setSecret(null)}>{t("trustSecretDone")}</button>
							</div>
						</div>
					) : (<>
						{(fragile || !!sync?.behind || (sync && !sync.member) || (sync?.member && !v.approver && sync.pending > 0)) && (
							<div className="todo">
								<h4>{t("trustTodo")}</h4>
								{fragile && (
									<div className="item">
										<p>{t("trustFragileHint")}</p>
										<div className="acts"><button className="send" disabled={busy} onClick={makeKey}>{t("trustMakeKey")}</button></div>
									</div>
								)}
								{sync?.behind && (
									<div className="item">
										<p>{t("syncBehindHint")}</p>
										<div className="acts">
											<button disabled={busy} onClick={() => catchUp()}>{t("syncCatchUpRetry")}</button>
											<button disabled={busy} onClick={() => catchUp("theirs")}>{t("syncPreferTrunk")}</button>
											<button disabled={busy} onClick={() => catchUp("ours")}>{t("syncPreferMine")}</button>
										</div>
									</div>
								)}
								{sync && !sync.member && (
									<div className="item">
										<p>{t("syncNotMember")}</p>
										{ask === "join" ? form : <div className="acts"><button className="send" disabled={busy} onClick={() => { setText(""); setAsk("join"); }}>{t("syncJoinMake")}</button></div>}
									</div>
								)}
								{sync?.member && !v.approver && sync.pending > 0 && <p>{t("syncMyProp").replace("{n}", String(sync.pending))}</p>}
							</div>
						)}

						<div className="group">
							<h4>{t("trustRosterTitle")}</h4>
							<ul>
								{v.people.map((p) => (
									<li key={p.id} className="trust-person">
										<div className="row">
											<span>{p.name}{p.me && <i className="dim"> · {t("trustMe")}</i>}</span>
											<span className="dim role" title={t("trustKeysHint")}>{t(("trustRole_" + p.role) as "trustRole_approve")}{p.role === "assigned" && ` · ${t("trustSlidesN").replace("{n}", String(p.slides.length))}`} · {t("trustKeys").replace("{n}", String(p.keys))}</span>
											{v.approver && <button disabled={busy} aria-expanded={editing === p.id} onClick={() => setEditing(editing === p.id ? null : p.id)}>{t(editing === p.id ? "trustEditClose" : "trustEdit")}</button>}
										</div>
										{v.approver && editing === p.id && <PersonEdit p={p} busy={busy} edit={edit} />}
									</li>
								))}
							</ul>
							{/* 확인 받기는 승인자가 둘 이상일 때만 켠다 : 한 명이면 그 사람의 변경을 승인할 사람이 없다 (끄기는 늘 된다) */}
							{v.approver && (
								<label className="check" title={t("trustReviewHint")}>
									<input type="checkbox" checked={v.review} disabled={busy || (!v.review && approvers.length < 2)} onChange={(e) => edit({ kind: "review", on: e.target.checked })} />
									<span>{t("trustReview")}</span>
								</label>
							)}
							{!v.sealed && v.approver && <p>{t("trustUnsealed")}</p>}
							{ask && ask !== "join" ? form : (
								<div className="acts">
									{me && <button disabled={busy} onClick={() => { setText(me.name); setAsk("name"); }}>{t("trustRename")}</button>}
									{v.approver && !v.fragile && <button disabled={busy} onClick={makeKey} title={t("trustMakeKeyMoreHint")}>{t("trustMakeKeyMore")}</button>}
									{v.approver && v.fragile && solo && <button disabled={busy} onClick={makeKey} title={t("trustFragileHint")}>{t("trustMakeKey")}</button>}
									{!v.approver && <button disabled={busy} onClick={() => { setText(""); setAsk("recover"); }} title={t("trustRecoverHint")}>{t("trustRecover")}</button>}
								</div>
							)}
						</div>

						{v.pending.length > 0 && (
							<div className="group">
								<h4>{t("pendTitle")}</h4>
								{v.pending.map((p) => (
									<div className="row" key={p.hash}>
										<span title={t("pendSignedBy").replace("{names}", p.signed.join(", "))}>{changeText(t, p)} <i className="dim">· {t("pendSignedBy").replace("{names}", p.signed.join(", "))}</i></span>
										{v.approver && !p.mine && <button className="send" disabled={busy} onClick={() => cosign(p.hash)}>{t("pendSign")}</button>}
										{v.approver && <button disabled={busy} onClick={() => run(() => api.trustPendingDrop(dir, p.hash))}>{t("pendDrop")}</button>}
									</div>
								))}
							</div>
						)}
						{v.approver && theirs.length > 0 && (
							<div className="group">
								<h4>{t("syncPropsTitle")}</h4>
								{theirs.map((p) => (
									<div className="row" key={p.key + p.id}>
										<span>{t("syncPropItem").replace("{name}", p.name).replace("{n}", String(p.ahead)).replace("{at}", p.at.slice(5, 16).replace("T", " "))}</span>
										<button className="send" disabled={busy} onClick={() => approve(p.key, p.id)}>{t("syncApprove")}</button>
									</div>
								))}
								{clash && theirs.some((p) => p.key === clash.key && p.id === clash.id) && (
									<div className="item" role="alert">
										<p>{t("syncApproveClashHint").replace("{files}", clash.files.join(", "))}</p>
										<div className="acts">
											<button disabled={busy} onClick={() => approve(clash.key, clash.id, "theirs")}>{t("syncPreferProp")}</button>
											<button disabled={busy} onClick={() => approve(clash.key, clash.id, "ours")}>{t("syncPreferTrunkNow")}</button>
											<button disabled={busy} onClick={() => setClash(null)}>{t("cancel")}</button>
										</div>
									</div>
								)}
							</div>
						)}
						{v.approver && !!sync?.joins.length && (
							<div className="group">
								<h4>{t("syncJoinsTitle")}</h4>
								{sync.joins.map((j) => (
									<div className="row" key={j.key}>
										<span>{j.name}</span>
										<select value={roles[j.key] ?? "edit"} onChange={(e) => setRoles({ ...roles, [j.key]: e.target.value as TrustRole })} aria-label={t("syncRole")}>
											{ROLES.map((r) => <option key={r} value={r}>{t(("trustRole_" + r) as "trustRole_approve")}</option>)}
										</select>
										<button className="send" disabled={busy} onClick={() => admit(j.key)}>{t("syncAdmit")}</button>
									</div>
								))}
							</div>
						)}

						{/* 단추마다 왼쪽에 「누구에게 · 언제」를 둔다 : 단추 이름만으로는 보통 파일과 처음 받는 사람용 파일이 왜 다른지 알 수 없었다 */}
						<div className="group">
							<h4>{t("syncTitle")}</h4>
							<p>{sync?.unsent ? t("syncUnsentHint") : solo ? t("syncSolo") : sync?.sent_at ? t("syncSentAt").replace("{at}", sync.sent_at.slice(5, 16).replace("T", " ")) : t("syncNeverSent")}</p>
							<div className="row">
								<span>{t("syncExportFor")}</span>
								<button className={sync?.unsent ? "send" : ""} disabled={busy} onClick={() => exportTo(false)}>{t("syncExport")}</button>
							</div>
							<div className="row">
								<span>{t("syncExportFullFor")}</span>
								<button className={solo && !sync?.unsent ? "send" : ""} disabled={busy} onClick={() => exportTo(true)} title={t("syncExportFullHint")}>{t("syncExportFull")}</button>
							</div>
							<div className="row">
								<span>{t("syncImportFor")}</span>
								<button disabled={busy} onClick={importFrom}>{t("syncImport")}</button>
							</div>
						</div>
						{/* 설명은 단추 줄 뒤에 둔다 : 앞에 두면 펼 때마다 설명이 단추보다 먼저 읽혔다 */}
						<div className="group">
							<h4>{t("syncMailboxTitle")}</h4>
							<div className="row">
								<span title={sync?.mailbox ?? ""}>{sync?.mailbox ? t("syncMailboxAt").replace("{dir}", sync.mailbox) : t("syncMailboxNone")}</span>
								{sync?.mailbox && <button disabled={busy} onClick={runBox}>{t("syncMailboxRun")}</button>}
								<button disabled={busy} onClick={pickBox}>{t(sync?.mailbox ? "syncMailboxChange" : "syncMailboxPick")}</button>
								{sync?.mailbox && <button disabled={busy} onClick={() => run(() => api.syncMailboxSet(dir, null))}>{t("syncMailboxOff")}</button>}
							</div>
							<p>{t("syncMailboxHint")}</p>
						</div>
					</>)}
				</div>
			)}
		</section>
	);
}

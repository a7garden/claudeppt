// 팀 협업 화면 조각 — 제목 줄 「공유」(공유 창) · 쪽 목록 · 무대의 「보는 사람」 표시 (상태: lib/collab.ts)
//   2026.11.27 : 쪽 담당 · 권한 — 쪽 목록의 담당 표시(AssignTag) · 쪽 우클릭 「담당」(assignItems) · 공유 창 사람마다 권한 고르기 · 팀원 창 「내 담당」
import { listen } from "@tauri-apps/api/event";
import { ask } from "@tauri-apps/plugin-dialog";
import { useEffect, useMemo, useRef, useState } from "react";
import { assignedTo, collabKick, collabLimit, collabLinkNew, collabLinkRemove, collabLock, collabRole, collabTools, type CollabInfo, follow, ROLES, type Role, setShareClaude, setVia, type InviteLink, type TunnelTools, type Member, startHost, stopHost, useCollab, useRole } from "../lib/collab";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";
import { call, remote } from "../lib/transport";
import { below, copyText, openMenu, type MenuItem } from "./ContextMenu";

/** 사람 머리글자 — 한글 이름은 앞 글자, 영어는 첫 글자 대문자 */
const initial = (name: string) => (name.trim()[0] || "?").toUpperCase();

/** 같은 이름이 같은 색이 되게 — 주홍(핀 색)은 쓰지 않는다 */
const HUES = [210, 150, 265, 45, 185, 320, 95];
const hue = (name: string) => HUES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];

/** 이름만 아는 사람들의 머리글자: 처음 화면 카드의 「함께 쓴 사람」(catalog.ts hosted). 셋이 넘으면 +n. 이름은 감싼 쪽 툴팁에 */
export function NameFaces({ names, max = 3 }: { names: string[]; max?: number }) {
	return (
		<span className="faces">
			{names.slice(0, max).map((n) => <i key={n} className="face sm" style={{ "--h": hue(n) } as React.CSSProperties}>{initial(n)}</i>)}
			{names.length > max && <i className="face sm more">+{names.length - max}</i>}
		</span>
	);
}

/** 처음 화면: 지금 이 앱이 공유하는 프레젠테이션과 들어와 있는 사람 (2026.12.03). null 이면 공유하지 않는다.
 *  협업 서버는 앱에 하나라 다른 창이 켰을 수 있다(windows.ts): 이 창 store 만 보지 않고 서버에 묻는다.
 *  접속 소식 · 이 창의 켜고 끄기 · 창 초점마다 다시 묻는다. 끄기는 소식이 없어(collab_stop) 다른 창이 끈 것은 초점이 돌아올 때 안다 */
export function useLiveShare(): { dir: string; people: string[] } | null {
	const [live, setLive] = useState<{ dir: string; people: string[] } | null>(null);
	const info = useCollab((c) => c.info);
	useEffect(() => {
		if (remote) return;
		let on = true;
		const pick = (i: { deck: { dir: string }; members: Member[] } | null) => on && setLive(i ? { dir: i.deck.dir, people: i.members.filter((m) => !m.host).map((m) => m.name || "?") } : null);
		const ask = () => call<CollabInfo | null>("collab_info").then(pick, () => pick(null));
		ask();
		const uns = [
			listen<CollabInfo>("collab-info", (e) => pick(e.payload)),
			// 사람만 바뀌었으면 공유하는 프레젠테이션은 그대로다: 서버에 다시 묻는다(그 사이 꺼졌을 수 있다)
			listen("collab-members", ask),
		];
		addEventListener("focus", ask);
		return () => { on = false; uns.forEach((u) => u.then((f) => f())); removeEventListener("focus", ask); };
	}, [info]);
	return live;
}

/** 나를 뺀 다른 사람들. 호스트 앱은 호스트(conn 0)가 나, 브라우저는 서버가 준 번호가 나 */
export function useOthers(): Member[] {
	const { members, conn } = useCollab();
	return members.filter((m) => (remote ? m.conn !== conn : !m.host));
}

export function Face({ m, small }: { m: Member; small?: boolean }) {
	const t = useT();
	const name = m.name || t("collabNoName");
	return (
		<i className={"face" + (small ? " sm" : "")} style={{ "--h": hue(name) } as React.CSSProperties} title={name + (m.host ? ` (${t("collabHostTag")})` : "")}>
			{initial(name)}
		</i>
	);
}

/** 쪽 목록 번호 옆 — 이 쪽을 보는 다른 사람 머리글자 */
export function SlideFaces({ slideId }: { slideId: string }) {
	const others = useOthers().filter((m) => m.slide === slideId);
	if (!others.length) return null;
	return (
		<span className="faces">
			{others.slice(0, 3).map((m) => <Face key={m.conn} m={m} small />)}
			{others.length > 3 && <i className="face sm more">+{others.length - 3}</i>}
		</span>
	);
}

/** 쪽 목록 번호 옆 — 이 쪽을 맡은 사람 머리글자 (보는 사람 얼굴과 달리 네모). 내가 맡은 쪽이면 진하게 */
export function AssignTag({ slideId }: { slideId: string }) {
	const t = useT();
	const names = useDeck((s) => s.assign[slideId]);
	const me = useSettings((s) => s.s.me.trim());
	if (!names?.length) return null;
	return (
		<span className={"assign-tag" + (names.includes(me) ? " mine" : "")} title={`${t("assignBy")} · ${names.join(", ")}`}>
			{names.slice(0, 2).map((n) => <i key={n} style={{ "--h": hue(n) } as React.CSSProperties}>{initial(n)}</i>)}
			{names.length > 2 && <i className="more">+{names.length - 2}</i>}
		</span>
	);
}

/** 쪽 우클릭 「담당 ▸」 — 소유자가 공유 중일 때, 들어온 적 있는 사람마다 한 줄(누르면 맡기기 · 풀기). 같은 이름의 기기는 한 사람이다.
 *  2026.12.03 : 사람 수만큼 쪽 메뉴에 줄이 늘어 하위 메뉴 하나로 접었다 */
export function assignItems(slideId: string, t: ReturnType<typeof useT>): MenuItem[] {
	const info = useCollab.getState().info;
	if (remote || !info) return [];
	const st = useDeck.getState();
	const cur = st.assign[slideId] ?? [];
	const names = [...new Set(info.devices.map((d) => d.name))];
	if (!names.length) return [];
	return [{
		label: t("assignBy"),
		sub: [
			...names.map((n): MenuItem => ({ label: n, checked: cur.includes(n), run: () => st.setAssign(slideId, cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]) })),
			...(cur.length ? ["-" as const, { label: t("assignClear"), run: () => st.setAssign(slideId, []) }] : []),
		],
	}];
}

/** 담당표 (2026.11.27) — 쪽마다 맡은 사람을 한 표로. 소유자 앱(공유 중)은 칸을 눌러 맡기고 풀고, 팀원 화면은 보기만.
 *  쪽 번호를 누르면 그 쪽으로. 사람은 들어온 적 있는 사람(소유자 앱) · 맡은 쪽이 있는 사람 */
export function AssignBoard({ onClose }: { onClose: () => void }) {
	const t = useT();
	const deck = useDeck((s) => s.deck);
	const assign = useDeck((s) => s.assign);
	const current = useDeck((s) => s.current);
	const info = useCollab((c) => c.info);
	const host = !remote && !!info;
	const names = useMemo(() => [...new Set([...(host ? info!.devices.map((d) => d.name) : []), ...Object.values(assign).flat()])].sort((a, b) => a.localeCompare(b)), [host, info, assign]);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const k = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".rail-board")) onClose(); };
		const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
		addEventListener("mousedown", k);
		addEventListener("keydown", esc);
		return () => { removeEventListener("mousedown", k); removeEventListener("keydown", esc); };
	}, [onClose]);
	if (!deck) return null;
	const st = useDeck.getState();
	return (
		<div className="pop assign-board" ref={ref} role="dialog" aria-label={t("assignBoard")}>
			<div className="head"><b>{t("assignBoard")}</b><span className="dim">{t(host ? "assignBoardHost" : "assignBoardView")}</span></div>
			{names.length === 0 ? <p className="dim">{t("assignBoardEmpty")}</p> : (
				<div className="grid-wrap">
					<table>
						<thead>
							<tr>
								<th />
								{names.map((n) => (
									<th key={n} title={n}>
										<i style={{ "--h": hue(n) } as React.CSSProperties}>{initial(n)}</i>
										<span>{n}</span>
										<small>{deck.slides.filter((s) => assign[s.id]?.includes(n)).length}</small>
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{deck.slides.map((sl, i) => {
								const cur = assign[sl.id] ?? [];
								return (
									<tr key={sl.id} className={(i === current ? "on" : "") + (cur.length ? "" : " none")}>
										<th>
											<button className="mono" onClick={() => st.setCurrent(i)}>{i + 1}</button>
											<span className="ttl">{sl.hidden ? t("slideLocked") : sl.title || ""}</span>
										</th>
										{names.map((n) => {
											const on = cur.includes(n);
											return (
												<td key={n}>
													{host
														? <button aria-pressed={on} aria-label={`${i + 1} · ${n}`} onClick={() => st.setAssign(sl.id, on ? cur.filter((x) => x !== n) : [...cur, n])}><i style={on ? ({ "--h": hue(n) } as React.CSSProperties) : undefined} /></button>
														: on && <i style={{ "--h": hue(n) } as React.CSSProperties} />}
												</td>
											);
										})}
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</div>
	);
}

/** 권한 이름 — 고르기 · 팀원 창 */
const roleKey = (r: Role) => ({ edit: "roleEdit", assigned: "roleAssigned", comment: "roleComment", view: "roleView" } as const)[r];

/** 맡은 쪽 번호 단추들 — 누르면 그 쪽으로 */
function AssignedSlides({ name }: { name: string }) {
	const t = useT();
	const deck = useDeck((s) => s.deck);
	useDeck((s) => s.assign);
	const setCurrent = useDeck((s) => s.setCurrent);
	const ids = assignedTo(name);
	if (!deck) return null;
	if (!ids.length) return <span className="dim">{t("assignNone")}</span>;
	return (
		<span className="assigned">
			{ids.map((id) => {
				const i = deck.slides.findIndex((s) => s.id === id);
				return <button key={id} className="mono" onClick={() => setCurrent(i)} title={deck.slides[i]?.title || undefined}>{i + 1}</button>;
			})}
		</span>
	);
}

/** 무대 위 — 이 쪽을 다른 사람이 방금(8초 안) 손으로 고쳤으면 「○○ 님이 고치는 중」. 같은 요소를 둘이 고치면 나중 것이 남는다 */
export function EditingNote({ slideId }: { slideId: string }) {
	const t = useT();
	const e = useDeck((s) => s.editing[slideId]);
	const mine = useSettings((s) => s.s.me.trim());
	const [, tick] = useState(0);
	const fresh = !!e && e.by !== mine && Date.now() - e.at < 8000;
	useEffect(() => {
		if (!fresh) return;
		const id = setTimeout(() => tick((n) => n + 1), 8000 - (Date.now() - e!.at) + 50);
		return () => clearTimeout(id);
	}, [fresh, e?.at]);
	if (!fresh) return null;
	return <div className="editing-note" role="status">{t("collabEditing").replace("{name}", e!.by)}</div>;
}

/** 무대 위 — 이 쪽을 함께 보는 사람 · 다른 쪽을 보는 사람. 누르면 그 사람을 따라간다(그 사람이 넘기면 같이 넘어간다).
 *  다시 누르거나 내가 쪽을 옮기면 풀린다. 발표자를 따라 보는 회의에서 쪽마다 얼굴을 누르지 않게 */
export function StageFaces({ slideId }: { slideId: string }) {
	const t = useT();
	const others = useOthers();
	const deck = useDeck((s) => s.deck);
	const following = useCollab((s) => s.follow);
	if (!others.length || !deck) return null;
	const lead = others.find((m) => m.conn === following);
	return (
		<div className="stage-faces" role="group" aria-label={t("collabViewing")}>
			{lead && <span className="following" role="status">{t("collabFollowing").replace("{name}", lead.name || t("collabNoName"))}</span>}
			{others.map((m) => {
				const here = m.slide === slideId;
				const no = deck.slides.findIndex((s) => s.id === m.slide) + 1;
				const on = m.conn === following;
				const name = m.name || t("collabNoName");
				return (
					<button key={m.conn} className={(here ? "here" : "") + (on ? " on" : "")} onClick={() => follow(on ? null : m.conn)} aria-pressed={on} title={on ? t("collabUnfollow").replace("{name}", name) : t("collabFollow").replace("{name}", name)}>
						<Face m={m} />
						{!here && no > 0 && <span className="mono">{no}</span>}
					</button>
				);
			})}
		</div>
	);
}

/** 제목 줄 「공유」 (2026.11.26) — 소유자 앱: 꺼져 있으면 「공유」, 켜져 있으면 「공유 중 · n명」. 누르면 공유 창(켜기 · 초대 링크 · 들어온 사람 · 끝내기).
 *  공유 프레젠테이션 창(팀원): 연결 상태와 사람 수. 누르면 누가 어디를 보는지.
 *  예전에는 「설정 › 협업」의 「브라우저로 같이 보기」 체크칸이었다 — 공유는 프레젠테이션을 보다가 하는 일이라 프레젠테이션 곁에 둔다 */
export function CollabChip() {
	const t = useT();
	const { info, members, connected, ended, kicked } = useCollab();
	const deck = useDeck((s) => s.deck);
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		if (!open) return;
		// 사람 줄 ⋯ 메뉴는 창 밖(화면 맨 위)에 뜬다 — 메뉴를 눌러도 공유 창은 닫지 않는다
		const k = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".ctxmenu")) setOpen(false); };
		addEventListener("mousedown", k);
		return () => removeEventListener("mousedown", k);
	}, [open]);
	if (!remote && !info && !deck) return null;
	const off = remote && (!connected || ended);
	const label = remote
		? off ? (kicked ? t("collabKicked") : ended ? t("collabEnded") : t("collabOffline")) : t("collabCount").replace("{n}", String(members.length))
		: info ? t("shareOn").replace("{n}", String(members.filter((m) => !m.host).length)) : t("shareBtn");
	return (
		<span className="collabwrap" ref={ref}>
			<button className={"tb-btn collab-chip" + (off ? " off" : "")} onClick={() => setOpen(!open)} aria-expanded={open} title={remote ? t("collabMembers") : t("shareTitle")}>
				{(remote || info) && <span className="dot" aria-hidden />}
				{label}
			</button>
			{open && (remote ? <MembersPop /> : <div className="pop share" role="dialog" aria-label={t("shareTitle")}><SharePanel /></div>)}
		</span>
	);
}

/** 공유 프레젠테이션 창 — 내 권한 · 내가 맡은 쪽, 그리고 누가 어디를 보는지 */
function MembersPop() {
	const t = useT();
	const { members } = useCollab();
	const deck = useDeck((s) => s.deck);
	const role = useRole();
	const me = useSettings((s) => s.s.me.trim());
	return (
		<div className="pop collab-pop" role="dialog" aria-label={t("collabMembers")}>
			<section className="my-role">
				<div className="row"><span className="lbl">{t("roleMine")}</span><b>{t(roleKey(role))}</b></div>
				<p className="note">{t((roleKey(role) + "Note") as "roleEditNote")}</p>
				<div className="row"><span className="lbl">{t("assignMineH")}</span><AssignedSlides name={me} /></div>
				{members.find((m) => m.conn === useCollab.getState().conn)?.limit && <p className="note">{t("limitMine")}</p>}
			</section>
			{members.length === 0 && <p className="dim">{t("collabNobody")}</p>}
			{members.map((m) => {
				const no = deck ? deck.slides.findIndex((s) => s.id === m.slide) + 1 : 0;
				return (
					<div className="row" key={m.conn}>
						<Face m={m} />
						<span className="nm">{m.name || t("collabNoName")}{m.host && <em> · {t("collabHostTag")}</em>}{m.runner && <em title={t("runnerUseHint")}> · {t("runnerMine")}</em>}</span>
						<span className="dim mono">{no > 0 ? t("slideNo").replace("{n}", String(no)) : ""}</span>
					</div>
				);
			})}
		</div>
	);
}

/** 길마다 참여자가 알아야 할 것 — 암호화 여부(색으로도) · 누가 어디서 여는지. 긴 설명은 단추 툴팁이 맡는다 */
const VIA = {
	app: { label: "shareViaApp", facts: "shareViaAppNote", hint: "shareViaAppHint", safe: true },
	office: { label: "shareViaOffice", facts: "shareViaOfficeNote", hint: "shareViaOfficeHint", safe: false },
	internet: { label: "shareViaInternet", facts: "shareViaInternetNote", hint: "shareViaInternetHint", safe: true },
} as const;

/** 공유 창 — 맨 위에 무엇을(프레젠테이션 제목) · 지금 상태, 그 아래 참여자가 여는 곳 세 갈래와 초대 링크 하나가 주인공이다. 꺼져 있으면 고른 길로 시작.
 *  「설정 › 협업」도 같은 것을 쓴다(bare: 이름 칸은 설정 쪽 줄이 맡는다) — 2026.11.27 : 공유를 제목 줄에만 두니 프레젠테이션을 열기 전에는 공유를 만들 곳이 없었다.
 *  2026.11.27 : 「브라우저로 들어오게 하기」 펼침(사무실 망 · 바깥 길 따로 켜기)을 세 갈래 고르기로 바꿨다 — 링크가 어느 길 것인지 한눈에 보이고 바꾸기도 한 번이다.
 *  2026.12.01 : 안내 문단(소개 · 길마다 설명 · Claude 설명 · 담당 방법 · 링크 설명 · 끝내기 설명)이 창의 절반을 덮어 링크와 사람이 묻혔다.
 *  길마다 사실 두세 개(암호화 · 어디서 · 무엇으로)만 링크 밑 한 줄에 두고, 설명은 툴팁으로 옮겼다. 사람 줄은 한 줄(얼굴 · 이름 · 어디 · 권한 · ⋯)로 접었다 */
export function SharePanel({ bare }: { bare?: boolean }) {
	const t = useT();
	const { info, members } = useCollab();
	const me = useSettings((s) => s.s.me);
	const via = useSettings((s) => s.s.collab.via);
	const shareClaude = useSettings((s) => s.s.collab.shareClaude);
	const deck = useDeck((s) => s.deck);
	const dir = useDeck((s) => s.dir);
	const assign = useDeck((s) => s.assign);
	const notify = useDeck((s) => s.notify);
	const [busy, setBusy] = useState(false);
	const [more, setMore] = useState(false);
	const [who, setWho] = useState("");
	const [hours, setHours] = useState(0);
	const [tools, setTools] = useState<TunnelTools | null>(null);
	useEffect(() => { collabTools().then(setTools, () => {}); }, []);
	// 2026.11.27 : 깔린 연결 도구가 없으면 「인터넷 브라우저」를 처음 켤 때 앱이 cloudflared 를 받는다(tunnel.rs). 55MB 라 진행 막대를 보인다
	const [fetchPct, setFetchPct] = useState<number | null>(null);
	useEffect(() => {
		if (remote) return;
		const un = listen<number>("collab-tunnel-fetch", (e) => setFetchPct(e.payload));
		return () => { un.then((f) => f()); };
	}, []);
	const run = async (f: () => Promise<unknown>) => {
		setBusy(true);
		// 받기가 끝났으면 다음부터는 「처음 한 번 받습니다」가 필요 없다. 도구를 다시 찾는다
		try { await f(); } catch (e) { notify(String(e), "err"); } finally { setBusy(false); setFetchPct(null); collabTools().then(setTools, () => {}); }
	};
	const copy = (url: string) => { copyText(url); notify(t("collabCopied"), "ok"); };
	const setMe = (v: string) => useSettings.getState().set((x) => ({ ...x, me: v }));
	const noTools = !!tools && !tools.tailscale && !tools.cloudflared && !tools.fetch;
	const willFetch = !!tools && !tools.tailscale && !tools.cloudflared && tools.fetch;
	const online = info ? members.filter((m) => !m.host).length : 0;
	const v = VIA[via];

	// 머리 — 무엇을 공유하나(프레젠테이션 제목)와 지금 상태. 켜져 있으면 공유한 프레젠테이션 제목(다른 프레젠테이션을 보고 있어도)
	const title = info ? info.deck.title : deck?.title;
	const head = (
		<header className={"share-top" + (info ? " live" : "")}>
			<b className="share-deck" title={title}>{title ?? t("shareNoDeck")}</b>
			<span className="share-state">
				{info && <i className="dot" aria-hidden />}
				{info ? t("shareStateOn").replace("{n}", String(online)) : deck ? t("shareStateOff") : t("shareNeedDeck")}
			</span>
		</header>
	);

	// 참여자가 여는 곳 — 세 갈래. 켜진 뒤에 바꾸면 링크가 그 길 것으로 바뀐다
	const pick = (
		<div className="share-via" role="radiogroup" aria-label={t("shareVia")}>
			{(["app", "office", "internet"] as const).map((k) => {
				const off = k === "internet" && noTools && via !== k;
				const hint = off ? t("collabNoTools") : t(VIA[k].hint) + (k === "app" && info && via !== "app" ? ` ${t("shareViaWebAlso")}` : "");
				return (
					<button key={k} role="radio" aria-checked={via === k} disabled={busy || off} title={hint} onClick={() => via !== k && run(() => setVia(k))}>
						{t(VIA[k].label)}
					</button>
				);
			})}
		</div>
	);

	// 고른 길의 사실 한 줄 — 암호화 여부가 맨 앞(사무실 길은 노란 색). 처음 켤 때만 필요한 것(방화벽 · 도구 받기 · 바뀌는 주소)은 그때만 붙인다
	const extra =
		via === "office" ? t("collabFirewall")
		: via === "internet" && info?.tunnel?.kind === "cloudflare" ? t("collabCloudflareNote")
		: via === "internet" && !info && willFetch ? t("collabFetchNote")
		: "";
	const facts = (
		<p className="share-facts">
			<span className={v.safe ? "enc" : "plain"}>{t(v.safe ? "shareFactEnc" : "shareFactPlain")}</span>
			<span>{t(v.facts)}</span>
			{extra && <span>{extra}</span>}
		</p>
	);
	const fetching = busy && fetchPct !== null && (
		<div className="share-fetch" role="progressbar" aria-valuenow={fetchPct} aria-valuemin={0} aria-valuemax={100}>
			<i style={{ backgroundSize: `${fetchPct}% 100%, auto` }} />
			<span>{t("collabFetching").replace("{pct}", String(fetchPct))}</span>
		</div>
	);

	// Claude 와 대화를 누가 쓰나 (2026.11.27) — 기본은 각자: 앱 참여자는 저마다 자기 PC 의 Claude 와 자기 대화
	const claude = (
		<div className="share-row">
			<span className="lbl">{t("shareClaude")}</span>
			<div className="seg" role="radiogroup" aria-label={t("shareClaude")}>
				<button role="radio" aria-checked={!shareClaude} title={t("shareClaudeOffHint")} onClick={() => shareClaude && setShareClaude(false)}>{t("shareClaudeOff")}</button>
				<button role="radio" aria-checked={shareClaude} title={t("shareClaudeOnHint")} onClick={() => !shareClaude && setShareClaude(true)}>{t("shareClaudeOn")}</button>
			</div>
		</div>
	);

	if (!info) {
		return (
			<>
				{head}
				<section className="share-way">
					<span className="lbl">{t("shareVia")}</span>
					{pick}
					{via === "internet" && noTools ? <p className="note">{t("collabNoTools")}</p> : facts}
				</section>
				{fetching}
				{claude}
				{/* 이름이 비어 있을 때만 묻는다 — 참여자 화면 · 변경 기록에 남는다. 고치는 곳은 「설정 › 협업」 */}
				{!bare && !me.trim() && (
					<label className="share-row">
						<span className="lbl">{t("myName")}</span>
						<input className="field" value={me} placeholder={t("myNamePh")} onChange={(e) => setMe(e.target.value)} />
					</label>
				)}
				<button className="send share-go" disabled={busy || !deck} onClick={() => run(async () => {
					// 공유는 팀원 세션(요청 · 판에 보낸 사람)과 함께 간다 — 「설정 › 협업 쓰기」를 같이 켠다
					useSettings.getState().set((x) => ({ ...x, collab: { ...x.collab, on: true } }));
					await startHost();
				})}>{busy ? t("shareStarting") : t("shareStart")}</button>
			</>
		);
	}

	// 다른 프레젠테이션을 보고 있다 — 공유한 프레젠테이션은 그대로 두고(팀원에게는 「자리 비움」), 바꾸려면 끄고 이 프레젠테이션으로 다시 켠다
	const other = info.deck.dir !== dir && (
		<section className="share-other">
			<p>{t("shareOther")}</p>
			{deck && <button disabled={busy} title={t("shareSwitchNote")} onClick={() => run(async () => { await stopHost(); await startHost(); })}>{t("shareSwitch").replace("{title}", deck.title)}</button>}
		</section>
	);

	// 고른 길이 실제로 열려 있나 — 바깥 길이 끊겼거나 여는 중이면 링크 대신 그 까닭
	const ready = via === "app" ? !!info.app : via === "office" ? info.lan : !!info.tunnel;
	const linkOf = (l: InviteLink) => (via === "app" ? l.app : l.url);
	const pub = info.links.find((l) => !l.name && !l.expired) ?? info.links[0];
	const link = pub && ready ? linkOf(pub) : null;
	const onlineOf = (id: string) => members.find((m) => m.device === id);
	const slideNo = (id: string | null) => (deck && id ? deck.slides.findIndex((s) => s.id === id) + 1 : 0);
	const expiry = (l: InviteLink) => (l.expired ? t("collabExpired") : l.expires ? t("collabUntil").replace("{at}", new Date(l.expires).toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })) : t("collabNoExpiry"));
	// 지금 들어와 있는 사람이 위로
	const people = [...info.devices].sort((a, b) => Number(!!onlineOf(b.id)) - Number(!!onlineOf(a.id)));
	const hasSlides = (name: string) => Object.values(assign).some((ns) => ns.includes(name));
	// 「담당 슬라이드만」 권한인데 맡은 슬라이드가 없는 사람이 있을 때만 정하는 곳을 알린다
	const needAssign = people.some((d) => d.role === "assigned" && !hasSlides(d.name));
	// 사람마다 드물게 쓰는 것(담당 슬라이드만 보이기 · 퇴장) — ⋯ 메뉴. 권한은 자주 바꿔 줄에 그대로 둔다
	const personMenu = (el: Element, d: (typeof people)[number]) => openMenu(below(el), [
		{ label: t("limitLabel"), checked: d.limit, disabled: busy, run: () => run(() => collabLimit(d.id, !d.limit)) },
		"-",
		{ label: t("collabKick"), danger: true, disabled: busy, run: async () => { if (await ask(t("collabKickAsk").replace("{name}", d.name), { title: t("collabKick"), kind: "warning", okLabel: t("collabKick"), cancelLabel: t("cancel") })) run(() => collabKick(d.id)); } },
	]);
	return (
		<>
			{head}
			{other}
			<section className="share-way">
				{pick}
				{fetching}
				{link ? (
					<div className="share-link">
						<input className="mono" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label={t("shareLink")} />
						<button className="send" onClick={() => copy(link)}>{t("collabCopy")}</button>
					</div>
				) : <p className="share-link none">{via === "app" ? t("shareNoApp") : via === "internet" && noTools ? t("collabNoTools") : t("shareViaClosed")}</p>}
				{facts}
			</section>

			<section className="collab-members">
				<div className="share-row">
					<span className="lbl">{t("collabPeople")}{people.length > 0 && <em className="mono">{people.length}</em>}</span>
					<label className="check" title={t("collabLockNote")}>
						<input type="checkbox" checked={info.locked} disabled={busy} onChange={() => run(() => collabLock(!info.locked))} />
						<span>{t("collabLock")}</span>
					</label>
				</div>
				{people.length === 0 && <p className="dim">{t("collabNobody")}</p>}
				{people.map((d) => {
					const m = onlineOf(d.id);
					const no = slideNo(m?.slide ?? null);
					return (
						<div className={"person" + (m ? " on" : "")} key={d.id}>
							<Face m={{ conn: 0, device: d.id, name: d.name, slide: null, host: false, since: d.seen }} />
							<span className="nm">
								<b>{d.name}</b>
								<small>
									{m ? (no > 0 ? t("slideNo").replace("{n}", String(no)) : t("collabOnline")) : new Date(d.seen).toLocaleDateString()}
									{m?.runner && <em title={t("runnerUseHint")}> · {t("runnerMine")}</em>}
									{d.limit && <em title={t("limitHint")}> · {t("limitShort")}</em>}
								</small>
								{/* 맡은 슬라이드 (2026.11.27) — 담당은 슬라이드 목록에서 우클릭해 정한다. 없으면 줄을 비운다 */}
								{deck && hasSlides(d.name) && <AssignedSlides name={d.name} />}
							</span>
							<select className="field" value={d.role} disabled={busy} aria-label={`${d.name} · ${t("roleH")}`} title={t((roleKey(d.role) + "Note") as "roleEditNote")}
								onChange={(e) => run(() => collabRole(d.id, e.target.value as Role))}>
								{ROLES.map((r) => <option key={r} value={r}>{t(roleKey(r))}</option>)}
							</select>
							<button className="more" aria-label={`${d.name} · ${t("shareMore")}`} title={t("shareMore")} onClick={(e) => personMenu(e.currentTarget, d)}>⋯</button>
						</div>
					);
				})}
				{needAssign && <p className="note">{t("assignHowTo")}</p>}
			</section>

			{claude}

			{more && (
				<section className="share-sub">
					{info.links.map((l) => {
						const u = ready ? linkOf(l) : null;
						return (
							<div className={"link-row" + (l.expired ? " expired" : "")} key={l.id}>
								<span className="who">{l.name ? `${t("collabPersonal")} · ${l.name}` : t("collabPublic")}</span>
								<span className="dim when">{expiry(l)}</span>
								<button onClick={() => u && copy(u)} disabled={l.expired || !u} title={u ?? undefined}>{t("collabCopy")}</button>
								<button className="rm" onClick={() => run(() => collabLinkRemove(l.id))} title={t("collabLinkRemoveHint")}>{t("delete")}</button>
							</div>
						);
					})}
					<div className="link-new" title={t("collabLinkNote")}>
						<input className="field" placeholder={t("collabPersonalPh")} value={who} onChange={(e) => setWho(e.target.value)} aria-label={t("collabPersonalPh")} />
						<select className="field" value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label={t("collabExpiry")}>
							<option value={0}>{t("collabNoExpiry")}</option>
							<option value={24}>{t("collabHours24")}</option>
							<option value={168}>{t("collabDays7")}</option>
						</select>
						<button disabled={busy} onClick={() => run(async () => { await collabLinkNew(who.trim() || null, hours || null); setWho(""); })}>{who.trim() ? t("collabMakePersonal") : t("collabMakePublic")}</button>
					</div>
				</section>
			)}

			<div className="share-foot">
				<button className="share-links" aria-expanded={more} onClick={() => setMore(!more)}>{t("shareMoreLinks")}<em className="mono">{info.links.length}</em></button>
				{/* 들어와 있는 팀원이 있으면 묻는다 — 모두 끊기고 팀원이 돌리던 Claude 요청도 멈춘다 (2026.11.27) */}
				<button className="stop" disabled={busy} onClick={async () => {
					const n = useCollab.getState().members.filter((m) => !m.host).length;
					if (n && !(await ask(t("shareStopAsk").replace("{n}", String(n)), { title: t("shareStop"), kind: "warning", okLabel: t("shareStop"), cancelLabel: t("cancel") }))) return;
					run(stopHost);
				}}>{t("shareStop")}</button>
			</div>
		</>
	);
}

/** 대화 머리 「의견 n」 — 프레젠테이션의 열린 의견(누가 · 몇 쪽 · 무엇). 누르면 그 쪽으로, 해결 · 이 쪽 세션에 보내기. 협업 중에만 */
export function CommentsButton() {
	const t = useT();
	const pins = useDeck((s) => s.pins);
	const deck = useDeck((s) => s.deck);
	const setCurrent = useDeck((s) => s.setCurrent);
	const { info } = useCollab();
	const [open, setOpen] = useState(false);
	const [showDone, setShowDone] = useState(false);
	const ref = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		if (!open) return;
		const k = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
		addEventListener("mousedown", k);
		return () => removeEventListener("mousedown", k);
	}, [open]);
	// 2026.12.03 : 의견이 하나도 없으면(열린 것 · 끝낸 것 모두) 「의견 0」을 세우지 않는다. 대화 머리의 빈 글이었다
	if ((!remote && !info) || !deck || !pins.length) return null;
	const live = pins.filter((p) => !p.done);
	const done = pins.filter((p) => p.done);
	const no = (id: string) => deck.slides.findIndex((s) => s.id === id) + 1;
	const list = showDone ? done : live;
	return (
		<span className="collabwrap" ref={ref}>
			<button className={"talk-comments" + (live.length ? " has" : "")} onClick={() => setOpen(!open)} aria-expanded={open}>{t("commentsN").replace("{n}", String(live.length))}</button>
			{open && (
				<div className="pop comments" role="dialog" aria-label={t("comments")}>
					{list.length === 0 && <p className="dim">{t("noComments")}</p>}
					{list.map((p) => (
						<div className="cm" key={p.id}>
							<div className="top">
								{p.by && <Face m={{ conn: 0, device: "", name: p.by, slide: null, host: false, since: 0 }} small />}
								<span className="nm">{p.by || "-"}</span>
								<button className="mono" onClick={() => setCurrent(no(p.slide) - 1)}>{t("slideNo").replace("{n}", String(no(p.slide)))}</button>
							</div>
							<p className="txt">{p.text || "…"}</p>
							<div className="acts">
								{p.done
									? <button onClick={() => useDeck.getState().resolvePin(p.id, false)}>{t("reopen")}</button>
									: <>
										<button onClick={() => useDeck.getState().resolvePin(p.id, true)}>{t("resolve")}</button>
										<button onClick={() => { useDeck.getState().sendPin(p.id); setOpen(false); }} title={t("pinSendHint")}>{t("pinSendShort")}</button>
									</>}
							</div>
						</div>
					))}
					{done.length > 0 && <button className="more" onClick={() => setShowDone(!showDone)}>{showDone ? t("commentsN").replace("{n}", String(live.length)) : t("resolvedN").replace("{n}", String(done.length))}</button>}
				</div>
			)}
		</span>
	);
}

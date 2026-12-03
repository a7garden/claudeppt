// 투표 — 발표 중 청중이 고르는 투표 상자 (Figma Slides 「라이브 상호작용」 · 2026.12.03)
//
//   상자    쪽 안의 <div data-poll="v…"><p>질문</p><ol><li>보기</li>…</ol></div>. 질문 · 보기는 보통 글이라 고치고 PPTX 로 그대로 나간다.
//           막대 · 표 수는 슬라이드 런타임이 그린다 (rt.js 투표)
//   표      보기 모드(공유 참여자의 무대 · 슬라이드 쇼)에서 보기를 누르면 슬라이드 창이 vote 를 올린다 → 여기서 받아
//           소유자 앱이면 바로 세고(store vote), 공유 참여자면 의도 「vote」로 소유자 앱에 보낸다 (collab.rs · 보기 권한도 된다).
//           한 사람(기기)은 한 표 — 다른 보기를 누르면 바뀌고, 같은 보기를 다시 누르면 거둔다
//   보이기  수는 공유 상태(polls)로 모든 화면에 가고, 여기서 모든 슬라이드 창에 보낸다. 누가 무엇을 골랐는지는 소유자 앱 밖으로 나가지 않는다
//   숨김    data-poll-hide 면 편집 화면 밖에서는 응답 수만 보이고, 소유자 앱의 보기 · 쇼에 「결과 공개」가 선다 (2026.12.03 · 먼저 나온 결과에 표가 쏠리지 않게)
import { intent, onIntent } from "./collab";
import { onFrame, tell } from "./frames";
import { tNow } from "./i18n";
import { useSettings } from "./settings";
import { useDeck } from "./store";
import { remote } from "./transport";

/** 이 화면 사람이 고른 보기 — 투표 id → 보기 번호. 화면마다 따로다 (다시 누르면 거두는 데 쓴다) */
const mine: Record<string, number> = {};
export const POLL_ID = /^v[a-z0-9]{4,16}$/;
export const newPollId = () => "v" + Math.random().toString(36).slice(2, 10).padEnd(6, "0");

/** 새 투표 상자 — 쪽 가운데에 질문 하나 · 보기 셋. 꾸밈은 테마 변수라 템플릿을 따른다 (리본 「삽입 › 투표」) */
export function pollHtml(t: (k: "pollQ" | "pollOpts") => string, size = { w: 1280, h: 720 }) {
	const w = Math.min(560, Math.round(size.w * 0.44)), left = Math.round((size.w - w) / 2), top = Math.round(size.h * 0.22);
	const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
	const li = `padding:10px 14px;border:1px solid var(--line, #ddd);border-radius:8px`;
	return `<div data-poll="${newPollId()}" data-name="${esc(t("pollQ").slice(0, 20))}" style="position:absolute;left:${left}px;top:${top}px;width:${w}px;padding:24px 28px;border:1px solid var(--line, #ddd);border-radius:var(--radius, 12px);background:var(--paper, #fff)">`
		+ `<p style="margin:0 0 14px;font-weight:700;font-size:26px">${esc(t("pollQ"))}</p>`
		+ `<ol style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px;font-size:22px">${t("pollOpts").split("|").map((o) => `<li style="${li}">${esc(o)}</li>`).join("")}</ol></div>`;
}

/** 소유자 앱의 투표자 이름 — 공유 참여자는 서버가 정한 기기 id 로 센다 (아래 onIntent) */
const hostVoter = () => "host:" + (useSettings.getState().s.me.trim() || "me");

/** 수를 모든 슬라이드 창에 — 무대 · 쪽 목록 · 쇼 */
/** host — 소유자 앱이라 숨긴 투표에 「결과 공개」 단추를 세운다 · labels — 슬라이드 창에는 말 사전이 없어 글을 보낸다 */
function push(win?: Window) {
	const labels = { total: tNow("pollTotal"), hidden: tNow("pollHiddenNote"), hiddenTag: tNow("pollHiddenTag"), reveal: tNow("pollReveal") };
	const msg = { t: "polls", data: useDeck.getState().polls, mine: { ...mine }, host: !remote, labels };
	if (win) return void tell(win, msg);
	for (const w of useDeck.getState().frames) tell(w, msg);
}

export function castVote(poll: string, opt: number) {
	if (!POLL_ID.test(poll) || !Number.isInteger(opt) || opt < 0 || opt >= 20) return;
	const next = mine[poll] === opt ? null : opt;
	if (next == null) delete mine[poll]; else mine[poll] = next;
	if (remote) {
		push();
		intent("vote", { poll, opt: next }).catch((e) => useDeck.getState().notify(String(e?.message || e) === "denied" ? tNow("pollDenied") : String(e), "err"));
	} else useDeck.getState().vote(poll, next, hostVoter());
}

let wired = false;
/** 앱이 뜰 때 한 번 — 슬라이드 창의 표를 받고, 수가 바뀌면 창들에 보낸다 */
export function wirePolls() {
	if (wired) return;
	wired = true;
	onFrame((m, src) => {
		if (m.t === "vote" && typeof m.poll === "string") castVote(m.poll, Number(m.opt));
		// 「결과 공개」 — 소유자 앱의 보기 · 쇼에서 눌렀다. 그 쪽 파일에서 숨김 속성을 걷는다(되돌리기 한 걸음). 쇼 창은 무대 창이 아니라 쪽 파일 이름으로 찾는다
		else if (m.t === "pollReveal" && !remote && Array.isArray(m.path) && typeof m.file === "string") {
			const s = useDeck.getState().deck?.slides.find((x) => x.file && (m.file as string).endsWith("/" + x.file));
			if (s) void useDeck.getState().applyDirect(s.id, m.path, { t: "attr", attrs: { "data-poll-hide": null } });
		}
		else if (m.t === "ready" && src) push(src as Window);
	});
	let last = useDeck.getState().polls;
	useDeck.subscribe((s) => { if (s.polls !== last) { last = s.polls; push(); } });
}

// 공유 참여자의 표 — 사람은 서버가 정한 기기 id 로 센다(이름은 바꿔 적을 수 있다). 프레젠테이션 안에 있는 투표만 받는다
onIntent("vote", async (from, a) => {
	const poll = String(a?.poll ?? "");
	const opt = a?.opt == null ? null : Number(a.opt);
	if (!POLL_ID.test(poll) || (opt != null && !(Number.isInteger(opt) && opt >= 0 && opt < 20))) throw new Error("bad vote");
	useDeck.getState().vote(poll, opt, "dev:" + (from.device || from.conn));
});

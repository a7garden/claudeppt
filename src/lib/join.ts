// 공유 덱에 들어가기 (2026.11.27 Home.tsx 에서 옮겼다) — 초대 링크를 넣는 길이 셋이라 한 곳에 둔다.
//   붙여 넣기     처음 화면 「공유 덱 열기」 칸
//   링크 누르기   메신저 · 브라우저에서 decko://… 를 누르면 Windows 가 이 앱에 넘긴다 (collab.rs links_opened)
//   복사해 두기   카카오톡 · Slack 은 decko:// 를 누를 수 있는 링크로 만들어 주지 않는 일이 많다 — 복사한 채 앱으로 오면 처음 화면이 알아본다
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
import { useCollab } from "./collab";
import { useSettings } from "./settings";
import { useDeck } from "./store";
import { link } from "./legacy";
import { call } from "./transport";

/** 공유 덱에 앱으로 들어간다 — 새 창이 뜬다. 들어간 소유자를 남겨 다음에는 그것만으로 (기기 쿠키가 앱에 남는다).
 *  앱 링크(decko://<열쇠>)면 열쇠를, 브라우저 링크면 주소를 남긴다 (p2p.rs canon) */
async function joinShared(raw: string) {
	const e = await tryJoin(raw);
	if (e) useDeck.getState().notify(e, "err");
}

/** joinShared 와 같되 알림 대신 실패 까닭을 돌려준다 (성공이면 null) — 처음 화면 카드가 그 카드 안에 까닭을 적는다 (2026.11.30) */
export async function tryJoin(raw: string): Promise<string | null> {
	const url = link(raw).trim();
	if (!url) return "";
	try {
		const canon = await call<string>("collab_join", { url });
		const at = canon.startsWith("decko:") ? canon : canon + "/";
		// 내 PC 의 Claude 를 처음부터 붙인다 (2026.11.27) — 소유자가 세션 공유를 켜지 않으면(기본) 앱 팀원 요청은 자기 PC 의 Claude 로만 돈다.
		// 한 번 끈 소유자는 그대로 둔다 (shared[].mine 이 false 로 남아 있다)
		const was = useSettings.getState().s.shared.find((x) => x.url === at);
		const mine = was ? was.mine !== false : true;
		useSettings.getState().set((s) => ({ ...s, shared: [{ ...was, url: at, at: Date.now(), mine }, ...s.shared.filter((x) => x.url !== at)].slice(0, 12) }));
		if (mine) call("runner_start", { origin: at }).catch(() => {});
		return null;
	} catch (e) {
		return String(e);
	}
}

/** 초대 링크가 이미 들어간 적 있는 소유자의 것인가 — 그 항목 (decko://<열쇠>/j/… · http://<주소>/j/… 의 앞부분이 남긴 주소다) */
export const sharedOf = (invite: string) => {
	const u = invite.trim().toLowerCase();
	return useSettings.getState().s.shared.find((x) => u.startsWith(x.url.toLowerCase().replace(/\/?$/, "/")));
};

/** 누른 초대 링크를 받아 들어간다 — 앱이 그 링크로 켜졌으면 화면이 뜨자마자, 떠 있었으면 그때그때 */
export async function watchJoinLinks() {
	const take = async () => { for (const u of await call<string[]>("join_links_take").catch(() => [] as string[])) await joinShared(u); };
	await listen("join-links", take);
	await take();
}

/** 초대 링크 꼴인가 — 앱 링크(decko://<열쇠>/j/<초대>) · 브라우저 링크(http://<주소>/j/<초대>). 아무 글이나 링크로 읽지 않게 이 꼴만 본다 */
export const isInvite = (s: string) => /^(decko:\/\/[a-z0-9]{40,}|https?:\/\/[^\s/]+)\/j\/[A-Za-z0-9_-]+\/?$/i.test(link(s).trim());

/** 클립보드에 있는 앱 초대 링크 — 없으면 null. 내 공유의 링크(팀원에게 보내려고 복사한 것)는 빼고 */
export async function inviteInClip(): Promise<string | null> {
	const s = link(await api.clipText().catch(() => "")).trim();
	if (!s.startsWith("decko:") || !isInvite(s)) return null;
	const mine = useCollab.getState().info?.app;
	return mine && s.toLowerCase().startsWith(mine.toLowerCase() + "/") ? null : s;
}

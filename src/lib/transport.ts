// 화면 ↔ 백엔드 길 하나. 같은 화면이 두 곳에서 돈다.
//   호스트 앱(Tauri)   명령은 invoke · 사건은 listen 그대로
//   협업 브라우저       호스트 앱의 협업 서버(src-tauri/src/collab.rs)로 — 읽기만 /_/rpc 로 받고, 그 밖의 명령은 거절한다.
//                     쓰기(요청 보내기 · 직접 편집 · 의견)는 명령이 아니라 「의도」로 호스트에 넘긴다 (collab.ts)
// 2026.11.25 : 팀 협업을 위해 api.ts 의 invoke 를 이리로 모았다. 호스트 동작은 바뀌지 않는다
import { invoke, type InvokeArgs, type InvokeOptions } from "@tauri-apps/api/core";

/** 협업 브라우저인가 — Tauri 가 아닌 곳에서 열린 화면, 또는 앱의 「공유 프레젠테이션」 창(collab.rs collab_join 이 __CPPT_REMOTE__ 를 심는다).
 *  공유 프레젠테이션 창도 Tauri 창이라 __TAURI_INTERNALS__ 가 있지만, 권한이 없어 명령을 부르지 못한다 — 브라우저처럼 호스트 서버로만 간다 */
export const remote = typeof window !== "undefined" && (!(window as any).__TAURI_INTERNALS__ || !!(window as any).__CPPT_REMOTE__);
/** 앱의 「공유 프레젠테이션」 창인가 (브라우저가 아니라) — 소유자에게 알려, 세션 공유가 꺼져 있으면 이 사람 PC 의 Claude · 세션을 쓰게 한다 (collab.ts claudeFor) */
export const appWindow = typeof window !== "undefined" && !!(window as any).__CPPT_REMOTE__ && !!(window as any).__TAURI_INTERNALS__;

/** 원격에서 읽기를 허락하는 명령 → 서버 rpc 이름. 프레젠테이션 폴더(root · dir)는 그 프레젠테이션의 id 로 바꿔 보낸다 — 서버는 열린 프레젠테이션 안만 읽는다 */
const READS: Record<string, string> = { fs_read_text: "read", fs_exists: "exists", vcs_log: "log" };

/** 원격 화면이 보고 있는 프레젠테이션 — 경로를 id 로 바꾸는 데 쓴다 (collab.ts 가 호스트 상태를 받을 때 채운다).
 *  key 는 슬라이드 주소 안의 프레젠테이션 열쇠 — 슬라이드는 sandbox iframe 이라 쿠키 없이 이 열쇠로 연다 (collab.rs) */
export const remoteDeck = { dir: "", id: "", key: "" };

export class RemoteDenied extends Error {}

async function rpc<T>(cmd: string, args: any): Promise<T> {
	const name = READS[cmd];
	const root = args?.root ?? args?.dir;
	if (!name || !remoteDeck.id || root !== remoteDeck.dir) throw new RemoteDenied(`원격에서는 할 수 없다: ${cmd}`);
	const r = await fetch("/_/rpc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cmd: name, args: { id: remoteDeck.id, rel: args.rel, limit: args.limit } }) });
	if (!r.ok) throw new Error(await r.text());
	return r.json();
}

export function call<T>(cmd: string, args?: InvokeArgs, opts?: InvokeOptions): Promise<T> {
	return remote ? rpc<T>(cmd, args) : invoke<T>(cmd, args, opts);
}

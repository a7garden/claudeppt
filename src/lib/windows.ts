// 프레젠테이션 창 여러 개 (2026.12.02 · src-tauri/src/windows.rs) — 프레젠테이션마다 창 하나.
// 창마다 이 화면이 따로 돌아 프레젠테이션 · 대화 · 되돌리기가 섞이지 않는다. 앱 전체에 하나뿐인 일(바깥 CLI 통로 · 협업 서버에 다시 붙기 ·
// 초대 링크 · 업데이트)은 main 창만 맡는다 — 창마다 맡으면 CLI 명령 하나를 창 수만큼 처리한다.
import { api } from "./api";
import { tNow } from "./i18n";
import { remote } from "./transport";

/** 이 창의 이름 — main 이 처음 창, deck-<n> 이 「새 창」. 협업 브라우저 · 공유 프레젠테이션 창은 창이 하나뿐이라 main 으로 친다 */
const w: any = typeof window === "undefined" ? {} : window;
export const winLabel: string = remote ? "main" : (w.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? "main");
export const isMain = winLabel === "main";

/** 「새 창」이 처음 열 프레젠테이션 폴더 (windows.rs window_open 이 심는다) — 없으면 처음 화면 */
export const firstDeck: string | null = w.__CPPT_OPEN__ ?? null;

/** 다른 창이 연 프레젠테이션을 이 창에서 열려 했다 — 그 창을 앞으로 가져왔으니 알림은 띄우지 않는다 (flows.ts openAny) */
export class HeldElsewhere extends Error {
	constructor() { super(tNow("winHeld")); }
}

/** 새 창을 연다 — dir 이 있으면 그 프레젠테이션, 없으면 처음 화면 */
export function openWindow(dir?: string) {
	if (remote) return;
	api.windowOpen(dir ?? null).catch((e) => console.error("새 창", e));
}

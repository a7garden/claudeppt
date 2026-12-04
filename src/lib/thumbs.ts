// 쪽 목록 미리보기 그림 (2026.12.02) — 미리보기마다 슬라이드 창(iframe)을 늘 띄우던 것을, 한 번 그려 구운 그림으로 바꿨다.
//
//   까닭    쪽 목록은 보이는 언저리(위아래 한 화면)의 쪽마다 원본 크기 슬라이드 문서를 띄우고 런타임까지 돌렸다 — 덱 하나에 문서 20개 남짓.
//           덱 · 창이 늘어날수록 메모리가 그만큼 늘었다. PowerPoint · Google 슬라이드처럼 미리보기는 그림이면 된다.
//   굽기    미리보기 자리에 보이지 않게 슬라이드 창을 잠깐 띄워 다 그린 뒤(settle) 그 창에서 굽고(rt.js snapshot) 창을 내린다.
//           동시에 굽는 창은 SLOTS 개 — 큰 덱을 열거나 목록을 빨리 굴려도 창이 한꺼번에 뜨지 않는다.
//   열쇠    덱 · 쪽 파일 · 다시 그릴 표식(rev) · 지난 판 · 층(마스터 · 레이아웃) · 머리글/바닥글 · 굽는 폭. 하나라도 바뀌면 다시 굽고,
//           다 구울 때까지는 그 쪽의 지난 그림을 그대로 보인다 — 고칠 때마다 미리보기가 하얗게 번쩍이지 않게.
//   보관    쪽마다 마지막 그림 하나만 (blob 주소). 덱을 닫으면 모두 버린다
//   카드    처음 화면 카드의 첫 쪽도 같은 자리에서 같은 수만큼 굽는다 (useCardShots · 2026.12.03)
import { create } from "zustand";

/** 쪽마다 지금 그림 — 쪽 열쇠(덱|파일|지난 판) → { 열쇠, blob 주소 } */
interface Shot { key: string; url: string }
export const useThumbs = create<{ shots: Record<string, Shot> }>()(() => ({ shots: {} }));

/** 동시에 굽는 창 수 */
const SLOTS = 3;
let busy = 0;
const queue: (() => void)[] = [];
/** 이 시각 전에는 굽지 않는다. 덱을 연 직후 보이는 쪽 창이 먼저 그려지게 (2026.12.03).
 *  무대가 먼저 그려지면 releaseBakes 로 남은 시간을 푼다. 신호가 없으면 ms 가 상한이다 (2026.12.04) */
let bakeHold = 0;
const waking: (() => void)[] = [];
export function pauseBakes(ms: number) {
	bakeHold = Math.max(bakeHold, performance.now() + ms);
}
/** 무대 쪽이 그려졌다 — 남아 있던 굽기 대기를 바로 푼다 */
export function releaseBakes() {
	if (performance.now() >= bakeHold) return;
	bakeHold = 0;
	const list = waking.splice(0);
	for (const run of list) run();
}

/** 굽기 자리를 받는다 — 받으면 돌려줄 함수를 준다. 받기 전에 그만두면 줄에서 빠진다 */
export function takeSlot(go: (release: () => void) => void): () => void {
	let done = false, started = false, timer = 0;
	const release = () => { if (done) return; done = true; busy--; queue.shift()?.(); };
	const run = () => {
		if (timer) { window.clearTimeout(timer); timer = 0; }
		const wi = waking.indexOf(run);
		if (wi >= 0) waking.splice(wi, 1);
		if (done || started) return;
		const wait = bakeHold - performance.now();
		// 기다리는 동안은 자리를 잡지 않는다. 자리를 잡아 두면 보이는 쪽까지 굽기 줄에 막힌다
		if (wait > 0) { waking.push(run); timer = window.setTimeout(run, wait); return; }
		if (busy >= SLOTS) { queue.push(run); return; }
		started = true;
		busy++;
		go(release);
	};
	if (busy < SLOTS) run();
	else queue.push(run);
	return () => {
		if (timer) window.clearTimeout(timer);
		const wi = waking.indexOf(run);
		if (wi >= 0) waking.splice(wi, 1);
		if (started) return release();
		done = true;
		const i = queue.indexOf(run);
		if (i >= 0) queue.splice(i, 1);
	};
}

type Shots = typeof useThumbs;
async function put(store: Shots, slot: string, key: string, dataUrl: string) {
	const blob = await (await fetch(dataUrl)).blob();
	const url = URL.createObjectURL(blob);
	const old = store.getState().shots[slot];
	store.setState((s) => ({ shots: { ...s.shots, [slot]: { key, url } } }));
	if (old) URL.revokeObjectURL(old.url);
}

/** 구운 그림을 넣는다 — 같은 쪽의 지난 그림은 버린다 */
export const putShot = (slot: string, key: string, dataUrl: string) => put(useThumbs, slot, key, dataUrl);

/** 처음 화면 카드의 첫 쪽 그림 (2026.12.03). 덱 폴더 → { 열쇠, blob 주소 }.
 *  쪽 목록 그림과 달리 덱을 닫아도 남긴다. 처음 화면으로 돌아올 때마다 카드를 모두 다시 굽지 않게. 닫은 덱의 카드만 버린다 (dropCardShot) */
export const useCardShots = create<{ shots: Record<string, Shot> }>()(() => ({ shots: {} }));
export const putCardShot = (dir: string, key: string, dataUrl: string) => put(useCardShots, dir, key, dataUrl);
export function dropCardShot(dir: string) {
	const old = useCardShots.getState().shots[dir];
	if (!old) return;
	URL.revokeObjectURL(old.url);
	useCardShots.setState((s) => { const { [dir]: _, ...rest } = s.shots; return { shots: rest }; });
}

/** 굽는 창을 두는 자리. 창 왼쪽 위 화면 안, 투명 · 누름 없음. 화면 안이어야 브라우저가 그 창을 그린다
 *  (화면 밖에 두면 그리기(rAF)가 멈춰 「다 그렸다」(settle) 답이 시한까지 오지 않았다 · 2026.12.02 실측: 보이는 쪽 0.1초 · 화면 밖 3초) */
let bakeEl: HTMLDivElement | null = null;
export function bakeHost(): HTMLDivElement {
	if (bakeEl?.isConnected) return bakeEl;
	bakeEl = document.createElement("div");
	bakeEl.className = "thumb-bake";
	bakeEl.setAttribute("aria-hidden", "true");
	document.body.append(bakeEl);
	return bakeEl;
}

/** 라이브 요소 그림 (2026.12.03). 라이브 문서 주소|상자 크기|배율 → data: PNG. 쪽 그림 굽기(snapshot)에 실어 보내 라이브 문서가 다시 뜨기를 기다리지 않게 한다 (rt.js liveKnown).
 *  live/ · assets/ 의 파일이 바뀌거나(store filesChanged) 덱을 닫으면 버린다. PPTX 내보내기 · 비교 검사는 싣지 않아 늘 새로 찍는다 */
let liveShots: Record<string, string> = {}, liveGen = 0;
/** 굽기에 실어 보낼 그림과 지금 세대. 답이 오기 전에 버렸으면(세대가 바뀌면) 그 답의 그림은 옛 모습이라 기억하지 않는다 */
export const liveAsk = () => ({ known: liveShots, gen: liveGen });
/** 굽기 답에 실려 온 새 라이브 그림을 기억한다 */
export const keepLive = (fresh: unknown, gen: number) => {
	if (gen === liveGen && fresh && typeof fresh === "object") liveShots = { ...liveShots, ...(fresh as Record<string, string>) };
};
export const dropLiveShots = () => { liveShots = {}; liveGen++; };

/** 덱을 바꾸거나 닫으면 그림을 모두 버린다 */
export function dropShots() {
	for (const v of Object.values(useThumbs.getState().shots)) URL.revokeObjectURL(v.url);
	useThumbs.setState({ shots: {} });
	dropLiveShots();
}

/** 굽는 폭 — 화면 픽셀(고해상도 화면 배율 포함)을 80px 단위로 올린다. 쪽 목록 폭을 조금 바꿀 때마다 다시 굽지 않게 */
export const bakeWidth = (cssWidth: number, dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1) => Math.ceil((cssWidth * Math.min(dpr, 2)) / 80) * 80;

/** 짧은 지문 — 층 · 머리글 HTML 을 열쇠에 넣을 때 (FNV-1a) */
export function digest(s: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
	return (h >>> 0).toString(36) + s.length.toString(36);
}

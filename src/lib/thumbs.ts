// 쪽 목록 미리보기 그림 (2026.12.02) — 미리보기마다 슬라이드 창(iframe)을 늘 띄우던 것을, 한 번 그려 구운 그림으로 바꿨다.
//
//   까닭    쪽 목록은 보이는 언저리(위아래 한 화면)의 쪽마다 원본 크기 슬라이드 문서를 띄우고 런타임까지 돌렸다 — 프레젠테이션 하나에 문서 20개 남짓.
//           프레젠테이션 · 창이 늘어날수록 메모리가 그만큼 늘었다. PowerPoint · Google 슬라이드처럼 미리보기는 그림이면 된다.
//   굽기    미리보기 자리에 보이지 않게 슬라이드 창을 잠깐 띄워 다 그린 뒤(settle) 그 창에서 굽고(rt.js snapshot) 창을 내린다.
//           동시에 굽는 창은 SLOTS 개 — 큰 프레젠테이션을 열거나 목록을 빨리 굴려도 창이 한꺼번에 뜨지 않는다.
//   열쇠    프레젠테이션 · 쪽 파일 · 다시 그릴 표식(rev) · 지난 판 · 층(마스터 · 레이아웃) · 머리글/바닥글 · 굽는 폭. 하나라도 바뀌면 다시 굽고,
//           다 구울 때까지는 그 쪽의 지난 그림을 그대로 보인다 — 고칠 때마다 미리보기가 하얗게 번쩍이지 않게.
//   보관    쪽마다 마지막 그림 하나만 (blob 주소). 프레젠테이션을 닫으면 모두 버린다
import { create } from "zustand";

/** 쪽마다 지금 그림 — 쪽 열쇠(프레젠테이션|파일|지난 판) → { 열쇠, blob 주소 } */
interface Shot { key: string; url: string }
export const useThumbs = create<{ shots: Record<string, Shot> }>()(() => ({ shots: {} }));

/** 동시에 굽는 창 수 */
const SLOTS = 3;
let busy = 0;
const queue: (() => void)[] = [];

/** 굽기 자리를 받는다 — 받으면 돌려줄 함수를 준다. 받기 전에 그만두면 줄에서 빠진다 */
export function takeSlot(go: (release: () => void) => void): () => void {
	let done = false, started = false;
	const release = () => { if (done) return; done = true; busy--; queue.shift()?.(); };
	const run = () => { if (done) return void queue.shift()?.(); started = true; busy++; go(release); };
	if (busy < SLOTS) run();
	else queue.push(run);
	return () => {
		if (started) return release();
		done = true;
		const i = queue.indexOf(run);
		if (i >= 0) queue.splice(i, 1);
	};
}

/** 구운 그림을 넣는다 — 같은 쪽의 지난 그림은 버린다 */
export async function putShot(slot: string, key: string, dataUrl: string) {
	const blob = await (await fetch(dataUrl)).blob();
	const url = URL.createObjectURL(blob);
	const old = useThumbs.getState().shots[slot];
	useThumbs.setState((s) => ({ shots: { ...s.shots, [slot]: { key, url } } }));
	if (old) URL.revokeObjectURL(old.url);
}

/** 프레젠테이션을 바꾸거나 닫으면 그림을 모두 버린다 */
export function dropShots() {
	for (const v of Object.values(useThumbs.getState().shots)) URL.revokeObjectURL(v.url);
	useThumbs.setState({ shots: {} });
}

/** 굽는 폭 — 화면 픽셀(고해상도 화면 배율 포함)을 80px 단위로 올린다. 쪽 목록 폭을 조금 바꿀 때마다 다시 굽지 않게 */
export const bakeWidth = (cssWidth: number, dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1) => Math.ceil((cssWidth * Math.min(dpr, 2)) / 80) * 80;

/** 짧은 지문 — 층 · 머리글 HTML 을 열쇠에 넣을 때 (FNV-1a) */
export function digest(s: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
	return (h >>> 0).toString(36) + s.length.toString(36);
}

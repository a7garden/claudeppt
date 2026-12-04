// 처음 화면이 마지막으로 읽은 덱 수 — 왼쪽 위 덱코(Mascot.tsx)가 덱이 많아지면 안경을 쓴다 (2026.12.04 · 사용자).
// 목록은 Library.tsx 의 useLibItems 가 읽는다. 덱코가 저장 폴더를 따로 다시 읽지 않게 그 수만 여기 둔다
import { create } from "zustand";

/** 덱이 이만큼 모이면 안경을 쓴다 */
export const GLASSES_AT = 10;

export const useDeckCount = create<{ n: number }>()(() => ({ n: 0 }));

export const setDeckCount = (n: number) => { if (useDeckCount.getState().n !== n) useDeckCount.setState({ n }); };

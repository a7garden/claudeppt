// 따라 하기 — 제목 줄 「?」(도움말)를 누르면 지금 화면의 주요 자리를 차례로 비추고 말풍선으로 무엇을 하는 곳인지 알린다.
// 2026.12.02 : 처음 만들었다. 처음 쓰는 사람이 어디서 무엇을 하는지 README 를 읽어야 알 수 있었다.
//   저절로 뜨지 않는다 — 「?」를 누를 때만 돈다(지금 쓰는 사람의 화면을 바꾸지 않게).
// 2026.12.04 : 처음 설치 뒤 처음 연 덱에서만 한 번 저절로 돈다 (useFirstTour · settings.toured).
//   사용자: 「샘플 덱을 열고 나서 도움말 안내들이 최초에 한 번 실행이 되도록 해서 바로 안내부터 보고 시작할 수 있도록」.
//   처음 설정의 「둘러보기로 시작」이 샘플 덱을 열면 이것이 이어 받는다. 이미 쓰던 사람(옛 설정)에게는 돌지 않는다.
//   처음 화면과 덱 화면의 차례를 따로 두고, 지금 화면에 없는 자리(접힌 대화칸 · 공유 브라우저에서 빠진 단추 등)는 건너뛴다.
//   자리는 화면의 고정된 이름(class · data 속성)으로 찾는다. 이름이 바뀌어 못 찾으면 그 걸음만 빠지고 나머지는 돈다.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";
import { type Key, useT } from "../lib/i18n";
import { useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";

interface Step { sel: string; title: Key; body: Key }

const HOME: Step[] = [
	{ sel: ".brief", title: "tourBriefT", body: "tourBriefB" },
	{ sel: ".tpl-chip", title: "tourTplT", body: "tourTplB" },
	{ sel: ".side-acts", title: "tourOpenT", body: "tourOpenB" },
	{ sel: ".home-decks", title: "tourRecentT", body: "tourRecentB" },
	{ sel: ".side-tree", title: "tourFoldersT", body: "tourFoldersB" },
	{ sel: "[data-settings-toggle]", title: "tourSettingsT", body: "tourSettingsB" },
];
const DECK: Step[] = [
	{ sel: ".rail", title: "tourRailT", body: "tourRailB" },
	{ sel: ".stage-main", title: "tourStageT", body: "tourStageB" },
	{ sel: ".stagetools", title: "tourToolsT", body: "tourToolsB" },
	{ sel: ".talk", title: "tourTalkT", body: "tourTalkB" },
	{ sel: ".ribbon.dock", title: "tourRibbonT", body: "tourRibbonB" },
	{ sel: ".stamp", title: "tourStampT", body: "tourStampB" },
	{ sel: ".tb-btn.out", title: "tourExportT", body: "tourExportB" },
	{ sel: "[data-settings-toggle]", title: "tourSettingsT", body: "tourSettingsB" },
];

export const useTour = create<{ on: boolean; start: () => void; stop: () => void }>((set) => ({
	on: false,
	start: () => set({ on: true }),
	stop: () => set({ on: false }),
}));

/** 처음 한 번: on 이 켜지면(처음 설치 · 덱이 열림) 덱 화면이 다 그려지기를 기다려 따라 하기를 켠다.
 *  켜는 순간 settings.toured 를 켠다. 건너뛰어도 다시 돌지 않는다(「?」로 언제든 다시 본다).
 *  덱을 여는 중(쪽 목록 · 무대가 아직 없음 · 진행 막대)에 켜면 비출 자리를 못 찾아 걸음이 빠진다. 5초 안에 못 그리면 이번에는 넘긴다 */
export function useFirstTour(on: boolean) {
	useEffect(() => {
		if (!on) return;
		let n = 0, ready = 0;
		const id = setInterval(() => {
			const drawn = shown(document.querySelector(".rail")) && shown(document.querySelector(".stage-main")) && !useDeck.getState().busy;
			// 두 번 이어 그려져 있으면(0.4초) 자리가 잡힌 것으로 본다. 처음 그린 순간에는 칸 너비가 아직 움직인다
			ready = drawn ? ready + 1 : 0;
			if (ready >= 2) {
				clearInterval(id);
				useSettings.getState().set((x) => ({ ...x, toured: true }));
				useTour.getState().start();
			} else if (++n > 25) clearInterval(id);
		}, 200);
		return () => clearInterval(id);
	}, [on]);
}

const shown = (el: Element | null): el is HTMLElement => {
	if (!(el instanceof HTMLElement)) return false;
	const r = el.getBoundingClientRect();
	return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
};

/** 지금 화면에서 찾은 걸음만 — 덱이 열려 있으면 그 차례, 아니면 처음 화면 차례 */
function stepsNow(): Step[] {
	const list = document.querySelector(".rail") ? DECK : HOME;
	return list.filter((s) => shown(document.querySelector(s.sel)));
}

const PAD = 6;
const GAP = 12;
const W = 320;

export function Tour() {
	const t = useT();
	const { on, stop } = useTour();
	const [steps, setSteps] = useState<Step[]>([]);
	const [i, setI] = useState(0);
	const [box, setBox] = useState<DOMRect | null>(null);
	const bubble = useRef<HTMLDivElement>(null);
	const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

	// 켤 때마다 지금 화면에서 차례를 새로 잡는다 — 처음 화면에서 켠 것과 덱에서 켠 것이 다르다
	useEffect(() => {
		if (!on) return;
		const s = stepsNow();
		if (!s.length) return stop();
		setSteps(s);
		setI(0);
	}, [on]);

	const step = on ? steps[i] : undefined;
	// 비출 자리 — 창 크기가 바뀌거나 칸이 접혔다 펴지면 다시 잰다
	useLayoutEffect(() => {
		if (!step) return;
		const measure = () => { const el = document.querySelector(step.sel); setBox(shown(el) ? el.getBoundingClientRect() : null); };
		measure();
		addEventListener("resize", measure);
		const id = setInterval(measure, 400);
		return () => { removeEventListener("resize", measure); clearInterval(id); };
	}, [step]);

	// 말풍선 자리 — 아래에 자리가 있으면 아래, 없으면 위, 둘 다 없으면(무대처럼 큰 자리) 그 안 아래쪽. 창 밖으로 나가지 않게 당긴다
	useLayoutEffect(() => {
		const b = bubble.current;
		if (!b || !box) return;
		const h = b.offsetHeight;
		let top: number;
		if (box.bottom + GAP + h < innerHeight - 8) top = box.bottom + GAP;
		else if (box.top - GAP - h > 8) top = box.top - GAP - h;
		else top = Math.max(8, Math.min(innerHeight - h - 8, box.bottom - h - 24));
		const left = Math.max(8, Math.min(innerWidth - W - 8, box.left + box.width / 2 - W / 2));
		setPos({ left, top });
	}, [box, i]);

	const last = i >= steps.length - 1;
	const next = () => (last ? stop() : setI(i + 1));
	const prev = () => setI(Math.max(0, i - 1));
	useEffect(() => {
		if (!on) return;
		const k = (e: KeyboardEvent) => {
			if (e.key === "Escape") { e.preventDefault(); stop(); }
			// Enter 는 단추에 초점이 있으면 그 단추가 받는다 — 「건너뛰기」에서 Enter 가 다음으로 넘어가지 않게
			else if (e.key === "ArrowRight" || (e.key === "Enter" && !(e.target instanceof HTMLButtonElement))) { e.preventDefault(); next(); }
			else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
		};
		// 붙잡는 자리(capture)에서 받는다 — 무대의 방향키(쪽 넘기기)가 먼저 받지 않게
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, [on, i, steps.length]);

	if (!step) return null;
	return (
		<div className="tour" role="dialog" aria-modal="true" aria-label={t("tourTitle")}>
			{box && <div className="tour-spot" style={{ left: box.left - PAD, top: box.top - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 }} />}
			<div ref={bubble} className="tour-bubble" style={{ left: pos.left, top: pos.top, width: W }}>
				<div className="tour-n">{t("tourOf").replace("{i}", String(i + 1)).replace("{n}", String(steps.length))}</div>
				<b>{t(step.title)}</b>
				<p>{t(step.body)}</p>
				<div className="tour-acts">
					<button className="ghost" onClick={stop}>{t("tourSkip")}</button>
					<span />
					{i > 0 && <button className="ghost" onClick={prev}>{t("tourPrev")}</button>}
					<button className="primary" autoFocus onClick={next}>{last ? t("tourDone") : t("tourNext")}</button>
				</div>
			</div>
		</div>
	);
}

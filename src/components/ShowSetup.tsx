// 슬라이드 쇼 › 설정 — 슬라이드 쇼 설정 창 · 쇼 재구성 창 · 예행 연습 (PowerPoint 와 같은 창 · 같은 이름) (2026.12.01)
//
// 목차
//   useShowSetup     열린 창(설정 · 쇼 재구성) · 예행 연습이 끝나고 묻는 시간
//   ShowSetupDialog  보기 형식 · 보기 옵션(반복 · 내레이션 · 애니메이션 · 펜 색 · 레이저 색) · 슬라이드 표시(모두 · 범위 · 쇼 재구성) · 화면 전환(수동 · 시간 사용)
//   CustomShowsDialog  쇼 재구성 — 왼쪽 목록(새로 만들기 · 복사 · 제거 · 쇼 보기), 오른쪽 고르기(프레젠테이션의 슬라이드 → 쇼 재구성의 슬라이드, 차례 바꾸기)
//   RehearseBar      예행 연습 녹화 띠 — 다음 · 일시 중지 · 이 슬라이드 시간 · 반복 · 총 시간
//   RehearseKeep     「슬라이드 쇼에 걸린 총 시간은 … 새 슬라이드 시간을 저장하시겠습니까?」 — 예면 쪽마다 「다음 시간 후」(전환 after)로 적는다
//   ShowSetupHost    위 창들을 작업 화면에 단다
// 값은 deck.json 의 show · customShows (deck.ts ShowSettings · CustomShow). PPTX 로는 showSetup.ts 가 PowerPoint 쇼 설정으로 낸다
import { useEffect, useState } from "react";
import { create } from "zustand";
import type { CustomShow, Deck, ShowSettings } from "../lib/deck";
import { useT } from "../lib/i18n";
import { fmtTime } from "../lib/showSetup";
import { useDeck } from "../lib/store";
import { startShow } from "./Show";

export const useShowSetup = create<{
	dialog: "" | "setup" | "custom";
	rehearseAsk: { total: number; times: Record<string, number> } | null;
	set: (p: Partial<{ dialog: "" | "setup" | "custom"; rehearseAsk: { total: number; times: Record<string, number> } | null }>) => void;
}>()((set) => ({ dialog: "", rehearseAsk: null, set: (p) => set(p) }));

const Radio = ({ name, on, set, children }: { name: string; on: boolean; set: () => void; children: React.ReactNode }) => (
	<label className="ss-opt"><input type="radio" name={name} checked={on} onChange={set} />{children}</label>
);

/** 슬라이드 쇼 설정 */
export function ShowSetupDialog() {
	const t = useT();
	const deck = useDeck((s) => s.deck);
	const close = () => useShowSetup.getState().set({ dialog: "" });
	const [s, setS] = useState<ShowSettings>(() => ({ ...(deck?.show || {}) }));
	if (!deck) return null;
	const n = deck.slides.length;
	const shows = deck.customShows || [];
	const kiosk = s.type === "kiosk";
	const range = s.range;
	const rk = !range ? "all" : "custom" in range ? "custom" : "range";
	const up = (p: Partial<ShowSettings>) => setS((x) => ({ ...x, ...p }));
	const num = (v: string, d: number) => { const k = parseInt(v, 10); return Number.isFinite(k) ? Math.max(1, Math.min(n, k)) : d; };
	const ok = () => {
		// 기본값은 적지 않는다 — deck.json 이 짧고 Claude 가 읽기 쉽다
		const out: ShowSettings = {};
		for (const [k, v] of Object.entries(s)) if (v !== undefined && v !== false && v !== "" && !(k === "type" && v === "speaker")) (out as Record<string, unknown>)[k] = v;
		void useDeck.getState().editDeck((d) => {
			const { show: _, ...rest } = d;
			return Object.keys(out).length ? { ...rest, show: out } : rest;
		});
		close();
	};
	return (
		<div className="ss-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
			<div className="ss-dlg" role="dialog" aria-label={t("ssTitle")} onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "BUTTON") ok(); }}>
				<h2>{t("ssTitle")}</h2>
				<div className="ss-grid">
					<fieldset>
						<legend>{t("ssType")}</legend>
						<Radio name="ss-type" on={!s.type || s.type === "speaker"} set={() => up({ type: "speaker" })}>{t("ssSpeaker")}</Radio>
						<Radio name="ss-type" on={s.type === "window"} set={() => up({ type: "window" })}>{t("ssWindow")}</Radio>
						<Radio name="ss-type" on={kiosk} set={() => up({ type: "kiosk" })}>{t("ssKiosk")}</Radio>
					</fieldset>
					<fieldset>
						<legend>{t("ssSlides")}</legend>
						<Radio name="ss-rg" on={rk === "all"} set={() => up({ range: undefined })}>{t("ssAll")}</Radio>
						<label className="ss-opt">
							<input type="radio" name="ss-rg" checked={rk === "range"} onChange={() => up({ range: { from: 1, to: n } })} />
							<span>{t("ssFrom")}</span>
							<input type="number" min={1} max={n} value={range && "from" in range ? range.from : 1} disabled={rk !== "range"}
								onChange={(e) => up({ range: { from: num(e.target.value, 1), to: range && "to" in range ? range.to : n } })} />
							<span>{t("ssTo")}</span>
							<input type="number" min={1} max={n} value={range && "to" in range ? range.to : n} disabled={rk !== "range"}
								onChange={(e) => up({ range: { from: range && "from" in range ? range.from : 1, to: num(e.target.value, n) } })} />
						</label>
						<label className="ss-opt">
							<input type="radio" name="ss-rg" checked={rk === "custom"} disabled={!shows.length} onChange={() => up({ range: { custom: shows[0].name } })} />
							<span>{t("ssCustom")}</span>
							<select value={range && "custom" in range ? range.custom : shows[0]?.name ?? ""} disabled={rk !== "custom"} onChange={(e) => up({ range: { custom: e.target.value } })}>
								{shows.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
							</select>
						</label>
					</fieldset>
					<fieldset>
						<legend>{t("ssOptions")}</legend>
						<label className="ss-opt"><input type="checkbox" checked={kiosk || !!s.loop} disabled={kiosk} onChange={(e) => up({ loop: e.target.checked })} />{t("ssLoop")}</label>
						<label className="ss-opt"><input type="checkbox" checked={!!s.noNarration} onChange={(e) => up({ noNarration: e.target.checked })} />{t("ssNoNarration")}</label>
						<label className="ss-opt"><input type="checkbox" checked={!!s.noAnimation} onChange={(e) => up({ noAnimation: e.target.checked })} />{t("ssNoAnimation")}</label>
						<label className="ss-opt"><span>{t("ssPenColor")}</span><input type="color" value={s.penColor || "#ff0000"} onChange={(e) => up({ penColor: e.target.value })} /></label>
						<label className="ss-opt"><span>{t("ssLaserColor")}</span><input type="color" value={s.laserColor || "#ff0000"} onChange={(e) => up({ laserColor: e.target.value })} /></label>
					</fieldset>
					<fieldset>
						<legend>{t("ssAdvance")}</legend>
						<Radio name="ss-adv" on={!!s.manual && !kiosk} set={() => up({ manual: true })}>{t("ssManual")}</Radio>
						<Radio name="ss-adv" on={!s.manual || kiosk} set={() => up({ manual: undefined })}>{t("ssTimings")}</Radio>
						{kiosk && <p className="ss-note">{t("ssKioskNote")}</p>}
					</fieldset>
				</div>
				<div className="ss-acts">
					<button onClick={close}>{t("cancel")}</button>
					<button className="send" onClick={ok} autoFocus>{t("dlgOk")}</button>
				</div>
			</div>
		</div>
	);
}

/** 쇼 재구성 — 목록과 고르기를 한 창에. 닫을 때 한 번에 저장한다(되돌리기 한 칸) */
export function CustomShowsDialog() {
	const t = useT();
	const deck = useDeck((s) => s.deck);
	const [shows, setShows] = useState<CustomShow[]>(() => (deck?.customShows || []).map((c) => ({ ...c, slides: [...c.slides] })));
	const [cur, setCur] = useState(0);
	const [pick, setPick] = useState<Set<string>>(new Set());
	const [inShow, setInShow] = useState<number | null>(null);
	if (!deck) return null;
	const close = () => useShowSetup.getState().set({ dialog: "" });
	const no = new Map(deck.slides.map((s, i) => [s.id, i]));
	const label = (id: string) => { const i = no.get(id); return i == null ? "?" : `${i + 1}. ${deck.slides[i].title || t("untitled")}`; };
	const c = shows[cur];
	const edit = (fn: (c: CustomShow) => CustomShow) => setShows((l) => l.map((x, i) => (i === cur ? fn(x) : x)));
	const fresh = (base: string) => { let k = 1; while (shows.some((x) => x.name === `${base} ${k}`)) k++; return `${base} ${k}`; };
	const save = (run?: string) => {
		const before = deck.customShows || [];
		// 이름을 바꾸거나 지운 쇼를 쇼 설정이 가리키고 있으면 맞춘다
		const renamed = new Map(before.map((b, i) => [b.name, shows[i]?.name]));
		const names = new Set(shows.map((x) => x.name.trim()).filter(Boolean));
		const list = shows.map((x) => ({ ...x, name: x.name.trim() })).filter((x) => x.name && x.slides.length);
		void useDeck.getState().editDeck((d) => {
			let show = d.show;
			if (show?.range && "custom" in show.range) {
				const to = renamed.get(show.range.custom) ?? show.range.custom;
				show = names.has(to) ? { ...show, range: { custom: to } } : { ...show, range: undefined };
			}
			const { customShows: _, ...rest } = d;
			return { ...rest, ...(show ? { show } : {}), ...(list.length ? { customShows: list } : {}) } as Deck;
		}).then(() => { if (run) startShow(0, undefined, { custom: run }); });
		close();
	};
	const move = (d: number) => {
		if (!c || inShow == null) return;
		const j = inShow + d;
		if (j < 0 || j >= c.slides.length) return;
		edit((x) => { const s = [...x.slides]; [s[inShow], s[j]] = [s[j], s[inShow]]; return { ...x, slides: s }; });
		setInShow(j);
	};
	return (
		<div className="ss-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
			<div className="ss-dlg cs" role="dialog" aria-label={t("csTitle")} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
				<h2>{t("csTitle")}</h2>
				<div className="cs-body">
					<div className="cs-shows">
						<ul role="listbox" aria-label={t("csTitle")}>
							{shows.map((x, i) => (
								<li key={i} role="option" aria-selected={i === cur} onClick={() => { setCur(i); setInShow(null); }}>{x.name || t("untitled")} <span className="dim">· {x.slides.length}</span></li>
							))}
							{!shows.length && <li className="dim">{t("csNone")}</li>}
						</ul>
						<div className="cs-btns">
							<button onClick={() => { setShows((l) => [...l, { name: fresh(t("csNewName")), slides: [] }]); setCur(shows.length); }}>{t("csNew")}</button>
							<button disabled={!c} onClick={() => { setShows((l) => [...l, { name: `${c!.name} ${t("csCopySuffix")}`, slides: [...c!.slides] }]); setCur(shows.length); }}>{t("csCopy")}</button>
							<button disabled={!c} onClick={() => { setShows((l) => l.filter((_, i) => i !== cur)); setCur(Math.max(0, cur - 1)); }}>{t("csRemove")}</button>
						</div>
					</div>
					{c ? (
						<div className="cs-edit">
							<label className="ss-opt"><span>{t("csName")}</span><input value={c.name} onChange={(e) => edit((x) => ({ ...x, name: e.target.value }))} /></label>
							<div className="cs-two">
								<div>
									<div className="cs-lbl">{t("csAll")}</div>
									<ul className="cs-list">
										{deck.slides.map((s) => (
											<li key={s.id}><label><input type="checkbox" checked={pick.has(s.id)} onChange={(e) => { const n = new Set(pick); if (e.target.checked) n.add(s.id); else n.delete(s.id); setPick(n); }} />{label(s.id)}</label></li>
										))}
									</ul>
								</div>
								<div className="cs-mid">
									<button disabled={!pick.size} onClick={() => { edit((x) => ({ ...x, slides: [...x.slides, ...deck.slides.filter((s) => pick.has(s.id)).map((s) => s.id)] })); setPick(new Set()); }}>{t("csAdd")}</button>
								</div>
								<div>
									<div className="cs-lbl">{t("csIn")}</div>
									<ul className="cs-list" role="listbox" aria-label={t("csIn")}>
										{c.slides.map((id, i) => (
											<li key={i} role="option" aria-selected={i === inShow} onClick={() => setInShow(i)}>{label(id)}</li>
										))}
									</ul>
									<div className="cs-btns row">
										<button disabled={inShow == null || inShow === 0} onClick={() => move(-1)} aria-label={t("csUp")} title={t("csUp")}>↑</button>
										<button disabled={inShow == null || inShow >= c.slides.length - 1} onClick={() => move(1)} aria-label={t("csDown")} title={t("csDown")}>↓</button>
										<button disabled={inShow == null} onClick={() => { edit((x) => ({ ...x, slides: x.slides.filter((_, k) => k !== inShow) })); setInShow(null); }} aria-label={t("csDrop")} title={t("csDrop")}>✕</button>
									</div>
								</div>
							</div>
						</div>
					) : <div className="cs-edit dim">{t("csHint")}</div>}
				</div>
				<div className="ss-acts">
					<button disabled={!c?.slides.length || !c.name.trim()} onClick={() => save(c!.name.trim())}>{t("csShow")}</button>
					<span className="grow" />
					<button onClick={close}>{t("cancel")}</button>
					<button className="send" onClick={() => save()}>{t("dlgOk")}</button>
				</div>
			</div>
		</div>
	);
}

/** 예행 연습 녹화 띠 — 쇼 왼쪽 위. 1초마다 다시 그린다. slideAt · totalAt 은 지금까지 잰 시간(초)을 돌려준다 */
export function RehearseBar({ slideAt, totalAt, paused, onPause, onRepeat, onNext }: { slideAt: () => number; totalAt: () => number; paused: boolean; onPause: () => void; onRepeat: () => void; onNext: () => void }) {
	const t = useT();
	const [, tick] = useState(0);
	useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(id); }, []);
	const stop = (e: React.SyntheticEvent) => e.stopPropagation();
	return (
		<div className="rehearse" role="toolbar" aria-label={t("rhTitle")} onClick={stop} onContextMenu={stop}>
			<button onClick={onNext} title={t("rhNext")} aria-label={t("rhNext")}>→</button>
			<button onClick={onPause} aria-pressed={paused} title={paused ? t("rhResume") : t("rhPause")} aria-label={paused ? t("rhResume") : t("rhPause")}>{paused ? "▶" : "❚❚"}</button>
			<span className="mono" title={t("rhSlide")}>{fmtTime(slideAt())}</span>
			<button onClick={onRepeat} title={t("rhRepeat")} aria-label={t("rhRepeat")}>↻</button>
			<span className="mono dim" title={t("rhTotal")}>{fmtTime(totalAt())}</span>
		</div>
	);
}

/** 예행 연습을 마치고 — 새 시간을 저장하면 쪽마다 「다음 시간 후」를 잰 초로, 쇼 설정은 「설정된 시간 사용」으로 */
export function RehearseKeep() {
	const t = useT();
	const ask = useShowSetup((s) => s.rehearseAsk);
	if (!ask) return null;
	const done = () => useShowSetup.getState().set({ rehearseAsk: null });
	const keep = () => {
		done();
		void useDeck.getState().editDeck((d) => {
			const slides = d.slides.map((s) => {
				const sec = ask.times[s.id];
				if (sec == null) return s;
				const after = Math.round(sec);
				return { ...s, transition: s.transition ? { ...s.transition, after } : { kind: "none" as const, dur: 0, after } };
			});
			const show = d.show?.manual ? { ...d.show, manual: undefined } : d.show;
			return { ...d, slides, ...(show ? { show } : {}) };
		});
	};
	return (
		<div className="ink-keep" role="alertdialog" aria-label={t("rhKeepAsk")}>
			<p>{t("rhKeepAsk").replace("{t}", fmtTime(ask.total))}</p>
			<div className="acts">
				<button onClick={done}>{t("dlgNo")}</button>
				<button className="send" autoFocus onClick={keep}>{t("dlgYes")}</button>
			</div>
		</div>
	);
}

export function ShowSetupHost() {
	const dialog = useShowSetup((s) => s.dialog);
	return (
		<>
			{dialog === "setup" && <ShowSetupDialog />}
			{dialog === "custom" && <CustomShowsDialog />}
			<RehearseKeep />
		</>
	);
}

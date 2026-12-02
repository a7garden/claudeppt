// 「삽입 › 머리글/바닥글」 창 — PowerPoint 의 같은 창(슬라이드 탭)과 같은 칸 · 같은 단추 (2026.12.01).
//   날짜 및 시간(자동으로 업데이트: PowerPoint 날짜 꼴 13 가지 · 언어 / 고정) · 슬라이드 번호 · 바닥글 · 제목 슬라이드에는 표시 안 함
//   적용 = 지금 슬라이드만 · 모두 적용 = 프레젠테이션 전체(쪽마다 다르게 둔 것은 걷는다). 오른쪽 미리 보기는 켠 칸의 자리를 칠한다
//   「메모 및 유인물」 탭(2026.12.01) — 날짜 및 시간 · 머리글 · 페이지 번호 · 바닥글. 모두 적용만 있다(PowerPoint 와 같다). 인쇄의 슬라이드 노트 · 유인물이 쓴다
//     2026.12.02 : PPTX 의 메모 마스터 · 메모 쪽 · 유인물 마스터 머리글/바닥글로도 나간다 (headerFooter.ts putNotesMasterHf)
// 「삽입 › 슬라이드 번호」도 이 창을 연다 (PowerPoint 와 같다). 값 · 그리기 · 내보내기는 lib/headerFooter.ts
import { useEffect, useState } from "react";
import { onAppCmd } from "../lib/appCmd";
import { DATE_FORMATS, dateText, type HeaderFooter, type NotesHF } from "../lib/headerFooter";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";

export function HeaderFooterDialog() {
	const [open, setOpen] = useState(false);
	useEffect(() => onAppCmd("headerFooter", () => setOpen(true)), []);
	return open ? <Form onClose={() => setOpen(false)} /> : null;
}

/** 날짜 및 시간 칸 — 두 탭이 같이 쓴다 */
function DateFields({ t, on, auto, setAuto, fmt, setFmt, lang, setLang, fixed, setFixed, name }: {
	t: ReturnType<typeof useT>; on: boolean; auto: boolean; setAuto: (v: boolean) => void; fmt: number; setFmt: (v: number) => void;
	lang: "ko-KR" | "en-US"; setLang: (v: "ko-KR" | "en-US") => void; fixed: string; setFixed: (v: string) => void; name: string;
}) {
	const now = new Date();
	return (
		<div className="hf-sub" aria-disabled={!on}>
			<label className="hf-row"><input type="radio" name={name} checked={auto} disabled={!on} onChange={() => setAuto(true)} />{t("hfAuto")}</label>
			<div className="hf-pair">
				<select value={fmt} disabled={!on || !auto} onChange={(e) => setFmt(+e.target.value)} aria-label={t("hfFormat")}>
					{Array.from({ length: DATE_FORMATS }, (_, k) => <option key={k} value={k + 1}>{dateText(k + 1, now, lang)}</option>)}
				</select>
				<select value={lang} disabled={!on || !auto} onChange={(e) => setLang(e.target.value as "ko-KR" | "en-US")} aria-label={t("hfLang")}>
					<option value="ko-KR">한국어</option>
					<option value="en-US">English</option>
				</select>
			</div>
			<label className="hf-row"><input type="radio" name={name} checked={!auto} disabled={!on} onChange={() => setAuto(false)} />{t("hfFixed")}</label>
			<input className="field" value={fixed} disabled={!on || auto} onChange={(e) => setFixed(e.target.value)} aria-label={t("hfFixed")} />
		</div>
	);
}

/** 「메모 및 유인물」 탭 — 인쇄의 슬라이드 노트 · 유인물 머리글 · 바닥글. 처음 열면 PowerPoint 기본처럼 페이지 번호만 켠다 */
function NotesForm({ t, appLang, onClose }: { t: ReturnType<typeof useT>; appLang: string; onClose: () => void }) {
	const [init] = useState<NotesHF>(() => useDeck.getState().deck?.hfNotes ?? { num: true });
	const [dateOn, setDateOn] = useState(!!init.date);
	const [auto, setAuto] = useState(init.date?.auto ?? true);
	const [fmt, setFmt] = useState(init.date?.fmt ?? 4);
	const [lang, setLang] = useState<"ko-KR" | "en-US">(init.date?.lang ?? (appLang.startsWith("en") ? "en-US" : "ko-KR"));
	const [fixed, setFixed] = useState(init.date?.text ?? dateText(4, new Date(), "ko-KR"));
	const [headerOn, setHeaderOn] = useState(init.header != null);
	const [header, setHeader] = useState(init.header ?? useDeck.getState().deck?.title ?? "");
	const [num, setNum] = useState(!!init.num);
	const [footerOn, setFooterOn] = useState(init.footer != null);
	const [footer, setFooter] = useState(init.footer ?? "");
	const apply = () => {
		void useDeck.getState().setNotesHeaderFooter({
			date: dateOn ? { auto, fmt, lang, ...(auto ? {} : { text: fixed }) } : null,
			header: headerOn ? header : null, num, footer: footerOn ? footer : null,
		});
		onClose();
	};
	return (
		<>
			<div className="hf-body">
				<div className="hf-form">
					<b className="hf-sec">{t("hfIncludePage")}</b>
					<label className="hf-row"><input type="checkbox" checked={dateOn} onChange={(e) => setDateOn(e.target.checked)} />{t("rbDate")}</label>
					<DateFields t={t} on={dateOn} auto={auto} setAuto={setAuto} fmt={fmt} setFmt={setFmt} lang={lang} setLang={setLang} fixed={fixed} setFixed={setFixed} name="hf-ndate" />
					<label className="hf-row"><input type="checkbox" checked={headerOn} onChange={(e) => setHeaderOn(e.target.checked)} />{t("hfHeader")}</label>
					<div className="hf-sub"><input className="field" value={header} disabled={!headerOn} onChange={(e) => setHeader(e.target.value)} aria-label={t("hfHeader")} /></div>
					<label className="hf-row"><input type="checkbox" checked={num} onChange={(e) => setNum(e.target.checked)} />{t("hfPageNum")}</label>
					<label className="hf-row"><input type="checkbox" checked={footerOn} onChange={(e) => setFooterOn(e.target.checked)} />{t("hfFooter")}</label>
					<div className="hf-sub"><input className="field" value={footer} disabled={!footerOn} onChange={(e) => setFooter(e.target.value)} aria-label={t("hfFooter")} /></div>
				</div>
				{/* 미리 보기 — 세로 인쇄 한 장의 네 귀퉁이 (PowerPoint 와 같은 자리) */}
				<div className="hf-prev" aria-label={t("hfPreview")}>
					<span>{t("hfPreview")}</span>
					<div className="hf-sheet hf-page">
						<i className={"hd" + (headerOn ? " on" : "")} />
						<i className={"dt" + (dateOn ? " on" : "")} />
						<i className={"ft" + (footerOn ? " on" : "")} />
						<i className={"sn" + (num ? " on" : "")} />
					</div>
					<small className="dim">{t("hfNotesHint")}</small>
				</div>
			</div>
			<div className="hf-acts">
				<button className="send" onClick={apply}>{t("hfApplyAll")}</button>
				<button onClick={onClose}>{t("cancel")}</button>
			</div>
		</>
	);
}

function Form({ onClose }: { onClose: () => void }) {
	const t = useT();
	const appLang = useSettings((s) => s.s.lang);
	// 연 때의 값 — 이 쪽만 다르게 둔 것이 있으면 그것, 없으면 프레젠테이션 값
	const [init] = useState<HeaderFooter>(() => { const { deck, current } = useDeck.getState(); return deck?.slides[current]?.hf ?? deck?.hf ?? {}; });
	const [dateOn, setDateOn] = useState(!!init.date);
	const [auto, setAuto] = useState(init.date?.auto ?? true);
	const [fmt, setFmt] = useState(init.date?.fmt ?? 4);
	const [lang, setLang] = useState<"ko-KR" | "en-US">(init.date?.lang ?? (appLang.startsWith("en") ? "en-US" : "ko-KR"));
	const [fixed, setFixed] = useState(init.date?.text ?? dateText(4, new Date(), "ko-KR"));
	const [num, setNum] = useState(!!init.num);
	const [footerOn, setFooterOn] = useState(init.footer != null);
	const [footer, setFooter] = useState(init.footer ?? "");
	const [notTitle, setNotTitle] = useState(!!init.notTitle);
	const [tab, setTab] = useState<"slide" | "notes">("slide");
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, []);
	const value = (): HeaderFooter => ({
		date: dateOn ? { auto, fmt, lang, ...(auto ? {} : { text: fixed }) } : null,
		num, footer: footerOn ? footer : null, notTitle,
	});
	const apply = (all: boolean) => {
		const st = useDeck.getState();
		const id = st.deck?.slides[st.current]?.id;
		if (!all && !id) return;
		void st.setHeaderFooter(value(), all ? "all" : [id!]);
		onClose();
	};
	return (
		<div className="hf-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
			<div className="hf-dlg" role="dialog" aria-label={t("hfTitle")}>
				<h3>{t("hfTitle")}</h3>
				<div className="hf-tabs" role="tablist">
					<button role="tab" aria-selected={tab === "slide"} onClick={() => setTab("slide")}>{t("hfTabSlide")}</button>
					<button role="tab" aria-selected={tab === "notes"} onClick={() => setTab("notes")}>{t("hfTabNotes")}</button>
				</div>
				{tab === "notes" ? <NotesForm t={t} appLang={appLang} onClose={onClose} /> : <>
				<div className="hf-body">
					<div className="hf-form">
						<b className="hf-sec">{t("hfInclude")}</b>
						<label className="hf-row"><input type="checkbox" checked={dateOn} onChange={(e) => setDateOn(e.target.checked)} />{t("rbDate")}</label>
						<DateFields t={t} on={dateOn} auto={auto} setAuto={setAuto} fmt={fmt} setFmt={setFmt} lang={lang} setLang={setLang} fixed={fixed} setFixed={setFixed} name="hf-date" />
						<label className="hf-row"><input type="checkbox" checked={num} onChange={(e) => setNum(e.target.checked)} />{t("hfNum")}</label>
						<label className="hf-row"><input type="checkbox" checked={footerOn} onChange={(e) => setFooterOn(e.target.checked)} />{t("hfFooter")}</label>
						<div className="hf-sub"><input className="field" value={footer} disabled={!footerOn} onChange={(e) => setFooter(e.target.value)} aria-label={t("hfFooter")} /></div>
						<label className="hf-row hf-gap"><input type="checkbox" checked={notTitle} onChange={(e) => setNotTitle(e.target.checked)} />{t("hfNotTitle")}</label>
					</div>
					{/* 미리 보기 — 켠 칸의 자리(날짜 왼쪽 · 바닥글 가운데 · 번호 오른쪽)를 칠한다 */}
					<div className="hf-prev" aria-label={t("hfPreview")}>
						<span>{t("hfPreview")}</span>
						<div className="hf-sheet">
							<i className={"dt" + (dateOn ? " on" : "")} />
							<i className={"ft" + (footerOn ? " on" : "")} />
							<i className={"sn" + (num ? " on" : "")} />
						</div>
					</div>
				</div>
				<div className="hf-acts">
					<button className="send" onClick={() => apply(false)} title={t("hfApplyHint")}>{t("hfApply")}</button>
					<button onClick={() => apply(true)}>{t("hfApplyAll")}</button>
					<button onClick={onClose}>{t("cancel")}</button>
				</div>
				</>}
			</div>
		</div>
	);
}

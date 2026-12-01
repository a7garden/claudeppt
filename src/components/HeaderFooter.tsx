// 「삽입 › 머리글/바닥글」 창 — PowerPoint 의 같은 창(슬라이드 탭)과 같은 칸 · 같은 단추 (2026.12.01).
//   날짜 및 시간(자동으로 업데이트: PowerPoint 날짜 꼴 13 가지 · 언어 / 고정) · 슬라이드 번호 · 바닥글 · 제목 슬라이드에는 표시 안 함
//   적용 = 지금 슬라이드만 · 모두 적용 = 덱 전체(쪽마다 다르게 둔 것은 걷는다). 오른쪽 미리 보기는 켠 칸의 자리를 칠한다
// 「삽입 › 슬라이드 번호」도 이 창을 연다 (PowerPoint 와 같다). 값 · 그리기 · 내보내기는 lib/headerFooter.ts
import { useEffect, useState } from "react";
import { onAppCmd } from "../lib/appCmd";
import { DATE_FORMATS, dateText, type HeaderFooter } from "../lib/headerFooter";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";

export function HeaderFooterDialog() {
	const [open, setOpen] = useState(false);
	useEffect(() => onAppCmd("headerFooter", () => setOpen(true)), []);
	return open ? <Form onClose={() => setOpen(false)} /> : null;
}

function Form({ onClose }: { onClose: () => void }) {
	const t = useT();
	const appLang = useSettings((s) => s.s.lang);
	// 연 때의 값 — 이 쪽만 다르게 둔 것이 있으면 그것, 없으면 덱 값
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
	useEffect(() => {
		const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, []);
	const now = new Date();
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
				<div className="hf-body">
					<div className="hf-form">
						<b className="hf-sec">{t("hfInclude")}</b>
						<label className="hf-row"><input type="checkbox" checked={dateOn} onChange={(e) => setDateOn(e.target.checked)} />{t("rbDate")}</label>
						<div className="hf-sub" aria-disabled={!dateOn}>
							<label className="hf-row"><input type="radio" name="hf-date" checked={auto} disabled={!dateOn} onChange={() => setAuto(true)} />{t("hfAuto")}</label>
							<div className="hf-pair">
								<select value={fmt} disabled={!dateOn || !auto} onChange={(e) => setFmt(+e.target.value)} aria-label={t("hfFormat")}>
									{Array.from({ length: DATE_FORMATS }, (_, k) => <option key={k} value={k + 1}>{dateText(k + 1, now, lang)}</option>)}
								</select>
								<select value={lang} disabled={!dateOn || !auto} onChange={(e) => setLang(e.target.value as "ko-KR" | "en-US")} aria-label={t("hfLang")}>
									<option value="ko-KR">한국어</option>
									<option value="en-US">English</option>
								</select>
							</div>
							<label className="hf-row"><input type="radio" name="hf-date" checked={!auto} disabled={!dateOn} onChange={() => setAuto(false)} />{t("hfFixed")}</label>
							<input className="field" value={fixed} disabled={!dateOn || auto} onChange={(e) => setFixed(e.target.value)} aria-label={t("hfFixed")} />
						</div>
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
			</div>
		</div>
	);
}

// 링크 · 동작 설정 · 대체 텍스트 창 — PowerPoint 「링크 삽입」(Ctrl+K) · 「동작 설정」 · 「대체 텍스트」 자리 (2026.12.01)
//
// 목차
//   LinkDialog    웹 페이지 · 현재 문서(첫째 · 마지막 · 다음 · 이전 · 슬라이드마다) · 전자 메일 주소. 고른 것에 글이 있으면 글 링크(rt.js putLink),
//                 글이 없는 도형 · 그림이면 도형 링크(data-link). 링크 제거
//   ActionDialog  마우스를 클릭할 때 · 마우스를 위로 가져갈 때 — 없음 · 하이퍼링크(같은 대상 목록 · URL). 도형 링크 두 가지(data-link · data-link-hover)
//   AltDialog     대체 텍스트(그림 alt · 그 밖 aria-label) · 장식용으로 표시(data-deco). PPTX 에는 descr · 장식용 표시로 나간다
//   TargetPick    이 문서의 위치 목록 — 링크 · 동작이 함께 쓴다
// 주소 꼴은 links.ts 에 있다 — 쪽은 번호가 아니라 id(#slide:id)라 쪽을 옮겨도 같은 쪽을 가리킨다
import { useEffect, useRef, useState } from "react";
import { tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";
import { parseLink } from "../lib/links";
import { useDeck } from "../lib/store";
import { useFind } from "./Find";
import type { SelInfo } from "./Ribbon";

type Win = React.MutableRefObject<Window | null>;
const JUMPS: [string, Key][] = [["#jump:first", "lnkFirst"], ["#jump:last", "lnkLast"], ["#jump:next", "lnkNext"], ["#jump:prev", "lnkPrev"]];

/** 웹 주소 꼴로 — example.com 은 https:// 를 붙인다. 메일 · 쪽 안 주소는 그대로 */
const webOf = (v: string) => { const x = v.trim(); return !x ? "" : /^(https?:|mailto:|#)/i.test(x) ? x : "https://" + x; };

/** 이 문서의 위치 — 첫째 · 마지막 · 다음 · 이전 · 슬라이드 제목. 값은 링크 주소 */
function TargetPick({ value, onPick, size = 8 }: { value: string; onPick: (href: string) => void; size?: number }) {
	const t = useT();
	const slides = useDeck((s) => s.deck?.slides || []);
	return (
		<select className="lnk-list" size={size} value={value} onChange={(e) => onPick(e.target.value)} aria-label={t("lnkPlace")}>
			{JUMPS.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}
			<optgroup label={t("lnkSlides")}>
				{slides.map((s, i) => <option key={s.id} value={`#slide:${s.id}`}>{`${i + 1}. ${s.title || t("untitled")}${s.skip ? ` (${t("lnkHidden")})` : ""}`}</option>)}
			</optgroup>
		</select>
	);
}

/** 창 껍데기 — 찾기 막대 자리에 뜨고 Esc 로 닫는다. 안의 키가 무대로 가지 않게 막는다 */
function Box({ label, children }: { label: string; children: React.ReactNode }) {
	const t = useT();
	const close = useFind((s) => s.close);
	return (
		<div className="findbar linkbox" role="dialog" aria-label={label} onKeyDown={(e) => { if (e.key === "Escape") close(); e.stopPropagation(); }}>
			<div className="row head"><b>{label}</b><span className="grow" /><button onClick={close} title={`${t("close")} (Esc)`} aria-label={t("close")}>×</button></div>
			{children}
		</div>
	);
}

/** 링크 (Ctrl+K) */
export function LinkDialog({ win, info }: { win: Win; info: SelInfo | null }) {
	const t = useT();
	const close = useFind((s) => s.close);
	const was = info?.textLink || info?.link || "";
	const w0 = parseLink(was);
	const [tab, setTab] = useState<"web" | "doc" | "mail">(w0?.kind === "slide" || w0?.kind === "jump" ? "doc" : was.startsWith("mailto:") ? "mail" : "web");
	const [url, setUrl] = useState(w0?.kind === "url" && !was.startsWith("mailto:") ? was : "");
	const [place, setPlace] = useState(w0 && w0.kind !== "url" ? was : "#jump:next");
	const m0 = was.startsWith("mailto:") ? /^mailto:([^?]*)(?:\?subject=(.*))?$/.exec(was) : null;
	const [mail, setMail] = useState(m0 ? decodeURIComponent(m0[1] || "") : "");
	const [subject, setSubject] = useState(m0?.[2] ? decodeURIComponent(m0[2]) : "");
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => { requestAnimationFrame(() => input.current?.focus()); }, [tab]);
	// 글이 있으면 글 링크(고른 글자 · 없으면 그 글 전체), 글이 없는 도형 · 그림이면 도형 링크 — PowerPoint 와 같다
	const put = (href: string) => {
		if (info?.text || !info) tell(win.current, { t: "cmd", cmd: "link", v: href });
		else tell(win.current, { t: "cmd", cmd: "shapeLink", v: { click: href || null } });
		close();
	};
	const href = tab === "web" ? webOf(url) : tab === "doc" ? place : mail.trim() ? `mailto:${mail.trim()}${subject.trim() ? `?subject=${encodeURIComponent(subject.trim())}` : ""}` : "";
	const enter = (e: React.KeyboardEvent) => { if (e.key === "Enter") { put(href); e.preventDefault(); } };
	return (
		<Box label={t("linkInsert")}>
			<div className="row tabs" role="tablist">
				{(["web", "doc", "mail"] as const).map((k) => (
					<button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(k === "web" ? "lnkWeb" : k === "doc" ? "lnkDoc" : "lnkMail")}</button>
				))}
			</div>
			{tab === "web" && <div className="row"><input ref={input} value={url} placeholder={t("linkUrl")} aria-label={t("lnkAddr")} spellCheck={false} onChange={(e) => setUrl(e.target.value)} onKeyDown={enter} /></div>}
			{tab === "doc" && <TargetPick value={place} onPick={setPlace} />}
			{tab === "mail" && (
				<>
					<div className="row"><input ref={input} value={mail} placeholder={t("lnkMail")} aria-label={t("lnkMail")} spellCheck={false} onChange={(e) => setMail(e.target.value)} onKeyDown={enter} /></div>
					<div className="row"><input value={subject} placeholder={t("lnkSubject")} aria-label={t("lnkSubject")} onChange={(e) => setSubject(e.target.value)} onKeyDown={enter} /></div>
				</>
			)}
			<div className="row">
				{was && <button className="link" onClick={() => put("")}>{t("lnkRemove")}</button>}
				<span className="grow" />
				<button className="wide" onClick={close}>{t("cancel")}</button>
				<button className="wide primary" disabled={!href} onClick={() => put(href)}>{t("lnkOk")}</button>
			</div>
		</Box>
	);
}

/** 동작 설정 — 한 갈래(클릭 · 위로)의 값 고르기 */
function ActionPick({ value, onChange }: { value: string; onChange: (href: string) => void }) {
	const t = useT();
	const p = parseLink(value);
	const kind = !value ? "none" : p?.kind === "url" ? "url" : "doc";
	return (
		<>
			<div className="row meta">
				<label><input type="radio" checked={kind === "none"} onChange={() => onChange("")} />{t("actNone")}</label>
				<label><input type="radio" checked={kind === "doc"} onChange={() => onChange("#jump:next")} />{t("actLink")}</label>
				<label><input type="radio" checked={kind === "url"} onChange={() => onChange("https://")} />{t("actUrl")}</label>
			</div>
			{kind === "doc" && <TargetPick value={value} onPick={onChange} size={6} />}
			{kind === "url" && <div className="row"><input value={value} aria-label={t("lnkAddr")} spellCheck={false} onChange={(e) => onChange(e.target.value)} /></div>}
		</>
	);
}

/** 동작 설정 (삽입 › 링크 › 동작) — 고른 개체를 누르거나 마우스를 올리면 */
export function ActionDialog({ win, info }: { win: Win; info: SelInfo | null }) {
	const t = useT();
	const close = useFind((s) => s.close);
	const [tab, setTab] = useState<"click" | "hover">("click");
	const [click, setClick] = useState(info?.link || "");
	const [over, setOver] = useState(info?.linkHover || "");
	const ok = (v: string) => !v || !!parseLink(webOf(v));
	const apply = () => {
		tell(win.current, { t: "cmd", cmd: "shapeLink", v: { click: click ? webOf(click) : null, hover: over ? webOf(over) : null } });
		close();
	};
	return (
		<Box label={t("actTitle")}>
			<div className="row tabs" role="tablist">
				<button role="tab" aria-selected={tab === "click"} onClick={() => setTab("click")}>{t("actClick")}</button>
				<button role="tab" aria-selected={tab === "hover"} onClick={() => setTab("hover")}>{t("actHover")}</button>
			</div>
			{tab === "click" ? <ActionPick value={click} onChange={setClick} /> : <ActionPick value={over} onChange={setOver} />}
			<div className="row">
				<span className="grow" />
				<button className="wide" onClick={close}>{t("cancel")}</button>
				<button className="wide primary" disabled={!info || !ok(click) || !ok(over)} onClick={apply}>{t("lnkOk")}</button>
			</div>
		</Box>
	);
}

/** 대체 텍스트 (검토 › 접근성 · 우클릭) */
export function AltDialog({ win, info }: { win: Win; info: SelInfo | null }) {
	const t = useT();
	const close = useFind((s) => s.close);
	const [alt, setAlt] = useState(info?.alt || "");
	const [deco, setDeco] = useState(!!info?.deco);
	const box = useRef<HTMLTextAreaElement>(null);
	useEffect(() => { requestAnimationFrame(() => box.current?.focus()); }, []);
	const apply = () => { tell(win.current, { t: "cmd", cmd: "alt", v: { alt, deco } }); close(); };
	return (
		<Box label={t("altTitle")}>
			<div className="row meta"><span>{t("altHint")}</span></div>
			<textarea ref={box} className="alt-text" rows={4} value={alt} disabled={deco} aria-label={t("altTitle")} onChange={(e) => setAlt(e.target.value)}
				onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { apply(); e.preventDefault(); } }} />
			<div className="row meta"><label title={t("altDecoHint")}><input type="checkbox" checked={deco} onChange={(e) => setDeco(e.target.checked)} />{t("altDeco")}</label></div>
			<div className="row">
				<span className="grow" />
				<button className="wide" onClick={close}>{t("cancel")}</button>
				<button className="wide primary" disabled={!info} onClick={apply}>{t("lnkOk")}</button>
			</div>
		</Box>
	);
}

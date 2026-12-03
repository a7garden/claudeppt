// 템플릿 업데이트 검토 판 (2026.12.03 · Figma 「라이브러리 업데이트 검토」) — 이 프레젠테이션의 템플릿이 바뀌었을 때, 바뀐 값을 전후로 견줘 보고 적용한다.
// 알림의 「검토」로 연다 (store checkTemplate). 색은 칸으로, 글꼴은 그 글꼴로 쓴 견본으로, 크기 · 굵기 · 모양은 수로 보인다.
// 2026.12.03 : 처음에는 알림 한 줄에 「강조 색 · 제목 글꼴」만 적었다 — 무엇이 어떻게 바뀌는지 보이지 않아 적용할지 정할 수 없었다
import { type Key, useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { type Change, fontName } from "../lib/tplUpdate";

type T = ReturnType<typeof useT>;
const LEVEL: Record<string, Key> = { display: "lvDisplay", title: "lvTitle", subtitle: "lvSubtitle", body: "lvBody", caption: "lvCaption" };

/** 변수 → 이름 (글자 색 · 보조 색 2 · 슬라이드 제목 크기 …) */
function label(v: string, t: T) {
	const m = /^--f([sw])-(\w+)$/.exec(v);
	if (m) return `${LEVEL[m[2]] ? t(LEVEL[m[2]]) : m[2]} ${t(m[1] === "s" ? "tplRevSize" : "tplRevWeight")}`;
	const named: Record<string, Key> = { "--ink": "rbInk", "--paper": "rbPaper", "--accent": "rbAccent", "--font": "msBodyFont", "--font-head": "msHeadFont", "--radius": "radius", "--stroke": "stroke", "--margin": "margin" };
	if (named[v]) return t(named[v]);
	const c = /^--c(\d+)$/.exec(v);
	return c ? `${t("paletteMore")} ${c[1]}` : v;
}

/** 값 하나 — 색 칸 · 글꼴 견본 · 수 */
function Value({ c, side, t }: { c: Change; side: "before" | "after"; t: T }) {
	const v = c[side];
	if (v == null) return <span className="v none">{t("tplRevNone")}</span>;
	if (c.kind === "color") return <span className="v"><i className="sw" style={{ background: v }} />{v.toUpperCase()}</span>;
	if (c.kind === "font") {
		const f = fontName(v);
		return f ? <span className="v font" style={{ fontFamily: v }}>가나다 Aa<small>{f}</small></span> : <span className="v none">{t("tplRevSameFont")}</span>;
	}
	return <span className="v num">{v}</span>;
}

export function TplReview() {
	const t = useT();
	const r = useDeck((s) => s.tplReview);
	if (!r?.open) return null;
	const close = () => useDeck.setState({ tplReview: { ...r, open: false } });
	const derived = r.changes.some((c) => c.v === "--ink" || c.v === "--paper");
	return (
		<div className="findbar tplbox" role="dialog" aria-label={t("tplRevTitle")} onKeyDown={(e) => { if (e.key === "Escape") { close(); e.stopPropagation(); } }}>
			<div className="row head">
				<b>{t("tplRevTitle")}</b>
				<span className="grow" />
				<button onClick={close} title={`${t("tplRevLater")} (Esc)`} aria-label={t("tplRevLater")}>×</button>
			</div>
			<p className="lead">{t("tplRevLead").replace("{name}", r.name)}</p>
			<table className="diff">
				<tbody>
					{r.changes.map((c) => (
						<tr key={c.v}>
							<th scope="row">{label(c.v, t)}</th>
							<td><Value c={c} side="before" t={t} /></td>
							<td className="arrow" aria-hidden>→</td>
							<td><Value c={c} side="after" t={t} /></td>
						</tr>
					))}
				</tbody>
			</table>
			{derived && <p className="dim note">{t("tplRevDerived")}</p>}
			<div className="row foot">
				<button className="link" onClick={r.skip}>{t("tplRevSkip")}</button>
				<span className="grow" />
				<button className="wide" onClick={close}>{t("tplRevLater")}</button>
				<button className="wide primary" onClick={r.apply}>{t("tplRevApply")}</button>
			</div>
		</div>
	);
}

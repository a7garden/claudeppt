// 처음 화면의 템플릿 고르기 — 이름 목록 대신 템플릿마다 작은 표지를 그려 모양을 보고 고른다.
// 2026.11.30 : 드롭다운을 바꿨다. 「기본」 · 「산림인접건축_최종보고_v1.1_20261125」처럼 이름만으로는 어떤 모양인지 몰라 설정에 들어가 봐야 했다.
//   표지는 템플릿의 바탕 · 글자색 · 강조색 · 제목 글꼴 · 보조 색으로 그리고, 적고 있는 주제를 제목 자리에 넣는다. 만들 덱의 첫 쪽을 미리 보는 셈이다.
//   템플릿은 몇 벌 안 되므로 접지 않고 다 펼친다(라디오 · ← → 로 옮긴다). 많아지면 줄이 옆으로 흐른다.
import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, deckUrl, join } from "../lib/api";
import { SLIDE_SANDBOX } from "../lib/frames";
import { useT } from "../lib/i18n";
import { withOld } from "../lib/legacy";
import type { Template } from "../lib/settings";
import { addTemplateFromPath, TEMPLATE_EXT } from "../lib/templates";
import { sampleText } from "../lib/presets";
import { useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";

/** 표지 폭(px) — 쪽(1280)을 이만큼 줄여 그린다 */
const W = 184;
const K = W / 1280;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const face = (f: string) => `"${f}", "Pretendard Variable", "Malgun Gothic", sans-serif`;

export default function TplPick({ templates, value, def, title, used, onPick, onManage }: {
	templates: Template[];
	value: string;
	/** 설정의 「새 덱」 템플릿 */
	def: string;
	/** 표지 제목 자리에 넣을 글 — 적고 있는 주제 */
	title: string;
	/** 템플릿 id → 그 템플릿을 쓰는 덱 수 */
	used: Map<string, number>;
	onPick: (id: string) => void;
	onManage?: () => void;
}) {
	const t = useT();
	const lang = useSettings((x) => x.s.lang);
	const add = async () => {
		const p = await open({ filters: [{ name: t("templates"), extensions: withOld([TEMPLATE_EXT, "pptx", "potx"]) }] });
		if (typeof p !== "string") return;
		const { notify } = useDeck.getState();
		try { const n = await addTemplateFromPath(p); onPick(n.id); notify(`${t("tplAdded")} · ${n.name}`); }
		catch (e) { notify(String(e), "err"); }
	};
	return (
		<div className="tpl-pick">
			<div className="tpl-head">
				<span id="tpl-pick-k">{t("templatePick")}</span>
				{onManage && <button onClick={onManage}>{t("tplManage")}</button>}
			</div>
			<div className="tpl-row" role="radiogroup" aria-labelledby="tpl-pick-k">
				{templates.map((x) => {
					const n = used.get(x.id) || 0;
					const meta = [x.id === def ? t("tplIsDefault") : "", n ? t("tplUsedN").replace("{n}", String(n)) : ""].filter(Boolean).join(" · ");
					return (
						<label key={x.id} className={"tpl-tile" + (x.id === value ? " on" : "")} title={x.from ? `${x.name}\n${t("tplFrom")} ${x.from}` : x.name}>
							<input type="radio" name="tpl-pick" value={x.id} checked={x.id === value} onChange={() => onPick(x.id)} />
							<Cover tpl={x} title={title || sampleText(x.id, lang)?.title || t("tplSampleTitle")} />
							<span className="nm">{x.name || t("untitled")}</span>
							{meta && <span className="meta">{meta}</span>}
						</label>
					);
				})}
				<button className="tpl-tile add" onClick={add} title={t("tplDropHint")}>
					<span className="cover">+</span>
					<span className="nm">{t("tplFromFile")}</span>
					<span className="meta">PPTX · POTX · CTPL</span>
				</button>
			</div>
		</div>
	);
}

/** 주제 줄 안의 템플릿 칩 — 접혀 있어도 지금 고른 템플릿이 무엇인지(작은 표지 · 이름) 읽히고, 누르면 표지 줄을 펴고 접는다 */
export function TplChip({ tpl, open, onToggle }: { tpl: Template; open: boolean; onToggle: () => void }) {
	const t = useT();
	return (
		<button className={"tpl-chip" + (open ? " on" : "")} onClick={onToggle} aria-expanded={open} aria-controls="tpl-fold"
			aria-label={`${t("templatePick")}: ${tpl.name}`} title={`${t("templatePick")}: ${tpl.name}`}>
			<span className="mini" style={{ background: tpl.paper }}><i style={{ background: tpl.accent }} /><i style={{ background: tpl.ink }} /></span>
			<span className="nm">{tpl.name || t("untitled")}</span>
			<svg className="caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
		</button>
	);
}

/** 템플릿 한 벌의 표지 (처음 화면 · 설정 › 템플릿 갤러리) — 강조 막대 · 제목(제목 글꼴) · 부제 자리에 본문 글꼴 이름 · 보조 색 점 */
/** 원본 그대로 들인 PPTX 템플릿의 첫 쪽 — 들일 때 풀어 둔 장표 폴더(templates/<id>)를 처음 화면 카드처럼 잠깐 열어 그린다 (2026.12.03).
 *  색 · 글꼴만 그린 표지는 원본과 딴판이었다. 폴더가 없으면(옛 꼴) onFail 로 보통 표지를 쓰게 한다 */
export function OrigThumb({ rel, onFail }: { rel: string; onFail: () => void }) {
	const ref = useRef<HTMLSpanElement>(null);
	const [w, setW] = useState(0);
	const [src, setSrc] = useState<{ url: string; size: { w: number; h: number } } | null>(null);
	useLayoutEffect(() => {
		const el = ref.current!;
		const ro = new ResizeObserver(() => setW(el.clientWidth));
		ro.observe(el);
		return () => ro.disconnect();
	}, []);
	useEffect(() => {
		let gone = false;
		(async () => {
			const dir = join((await api.paths()).data, ...rel.split("/").slice(0, 2));
			const d = JSON.parse(await api.readText(dir, "deck.json"));
			const first = d?.slides?.[0]?.file;
			if (!first) throw new Error("no slide");
			// deck:// 은 열어 둔 프로젝트만 내준다 — 잠깐 열어 id 만 받고 감시는 바로 끈다 (Library DeckThumb 와 같다)
			const id = await api.open(dir);
			api.close(id).catch(() => {});
			if (!gone) setSrc({ url: deckUrl(id, first), size: d.size || { w: 1280, h: 720 } });
		})().catch(() => { if (!gone) onFail(); });
		return () => { gone = true; };
	}, [rel]);
	const h = (w * 9) / 16;
	const k = src ? Math.min(w / src.size.w, h / src.size.h) : 0;
	return (
		<span className="orig-thumb" ref={ref}>
			{src && w > 0 && <iframe src={src.url} sandbox={SLIDE_SANDBOX} title="" tabIndex={-1} width={src.size.w} height={src.size.h}
				style={{ transform: `translate(${(w - src.size.w * k) / 2}px, ${(h - src.size.h * k) / 2}px) scale(${k})` }} />}
		</span>
	);
}

export function Cover({ tpl, title }: { tpl: Template; title: string }) {
	const [fail, setFail] = useState(false);
	if (tpl.original && !fail) return <span className="cover orig" aria-hidden><OrigThumb rel={tpl.original} onFail={() => setFail(true)} /></span>;
	const pad = clamp(tpl.margin * K, 9, 16);
	const head = tpl.headFont || tpl.font;
	const sub = `color-mix(in srgb, ${tpl.ink} 62%, ${tpl.paper})`;
	return (
		<span className="cover" aria-hidden style={{ background: tpl.paper, color: tpl.ink, padding: pad, borderRadius: clamp(tpl.radius * K * 2, 4, 8) }}>
			<i className="bar" style={{ background: tpl.accent }} />
			<b style={{ fontFamily: face(head), fontWeight: tpl.scale.display.weight, fontSize: clamp(tpl.scale.display.size * K * 1.5, 11, 16) }}>{title}</b>
			<span className="sub" style={{ fontFamily: face(tpl.font), color: sub }}>{tpl.font}</span>
			<span className="dots">{[tpl.accent, ...tpl.palette].slice(0, 6).map((c, i) => <i key={i} style={{ background: c }} />)}</span>
		</span>
	);
}

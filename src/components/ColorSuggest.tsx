// 색 제안 — 「설정 › 템플릿」의 색 줄 아래. 기준 색 하나를 고르면 배색 네 가지(균형 · 보색 · 유사색 · 단색)를 그려 보이고,
// 누른 것의 글자 · 바탕 · 강조 · 보조 색을 이 템플릿에 한꺼번에 넣는다. 색 계산은 lib/oklch.ts.
// 기준 색은 처음에 템플릿의 강조 색이다 — 지금 색을 살리며 나머지를 맞추는 일이 가장 흔하다.
// 말로 고르기: 분위기 · 기관 · 주제를 적으면 Claude 가 기준 색 · 배색 종류만 고르고(lib/colorAsk.ts), 카드는 같은 계산으로 그린다.
// 2026.11.30 : 처음 만들었다. 설정에는 되돌리기가 없어 바로 앞 색 한 벌을 「실행 취소」로 들고 있는다.
// 2026.12.03 : 「제안 받기」 · 기준 색 점을 누르면 바로 배색 한 벌(강조 · 보조 · 글자 · 바탕)을 넣는다. 전에는 기준 색만 바뀌고 카드를 또 눌러야 해서,
//   제안을 받아도 보조 색은 옛 색 그대로 남았다(사용자: 「기준색이나 보조색 등 다 비슷하게」). 실행 취소는 처음 색으로 돌아간다.
// 2026.12.02 : 같은 계열만 제안한다. 기준 색 점은 템플릿 강조 색의 변형(familyOf), 카드는 유사색 · 단색(FAMILY). 다른 색조는 색 고르기 칸으로 고른다.
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { askColor, stopColorAsk } from "../lib/colorAsk";
import { type Key, useT } from "../lib/i18n";
import { FAMILY, familyOf, type Harmony, hexLch, type Scheme, schemeFrom } from "../lib/oklch";
import type { Template } from "../lib/settings";
import { useDeck } from "../lib/store";
import { remote } from "../lib/transport";

type Colors = Pick<Template, "ink" | "paper" | "accent" | "palette">;
const NAME: Record<Harmony, Key> = { balanced: "hmBalanced", complement: "hmComplement", analogous: "hmAnalogous", mono: "hmMono" };
const BARS = [0.9, 0.62, 0.78, 0.48, 0.7, 0.56, 0.84];

export function ColorSuggest({ sh, put }: { sh: Template; put: (p: Partial<Template>) => void }) {
	const t = useT();
	const deckTitle = useDeck((x) => x.deck?.title);
	const [seed, setSeed] = useState(sh.accent);
	const [undo, setUndo] = useState<Colors | null>(null);
	const [ask, setAsk] = useState("");
	const [busy, setBusy] = useState(false);
	const [tip, setTip] = useState<{ harmony: Harmony; why: string } | null>(null);
	const [err, setErr] = useState("");
	// 다른 템플릿으로 옮기면 그 템플릿의 강조 색에서 다시 시작한다. 앞 템플릿의 실행 취소를 이 템플릿에 넣으면 안 된다
	useEffect(() => { setSeed(sh.accent); setUndo(null); setTip(null); setErr(""); }, [sh.id]);
	// 보조 색 개수는 지금 템플릿을 따른다. 없거나 하나뿐이면 넷 (차트 계열로 흔한 수)
	const n = sh.palette.length >= 2 ? sh.palette.length : 4;
	// 색 선택기를 끄는 동안 계산이 손을 붙잡지 않게 미뤄서 센다 — 여섯 개면 한 번에 20ms 남짓 (순서 720 가지)
	const lazySeed = useDeferredValue(seed);
	const cards = useMemo(() => FAMILY.map((h) => schemeFrom(lazySeed, h, n, sh.paper)), [lazySeed, n, sh.paper]);
	const dots = useMemo(() => familyOf(sh.accent), [sh.accent]);
	// 계산은 밝은 바탕만 만든다. 어두운 바탕 템플릿에서 누르면 바탕이 뒤집히므로 미리 말한다
	const dark = hexLch(sh.paper).l < 0.6;
	const same = (x: Scheme) => x.ink === sh.ink && x.paper === sh.paper && x.accent === sh.accent && x.palette.join() === sh.palette.join();
	const apply = (x: Scheme) => {
		if (same(x)) return;
		// 잇달아 바꿔도 실행 취소는 맨 처음 색으로
		setUndo((u) => u ?? { ink: sh.ink, paper: sh.paper, accent: sh.accent, palette: sh.palette });
		put({ ink: x.ink, paper: x.paper, accent: x.accent, palette: x.palette });
	};
	// 기준 색 하나로 배색 한 벌을 바로 넣는다 — 지금 고른 카드의 배색, 없으면 유사색
	const applySeed = (c: string, h?: Harmony) => {
		const pick = h && FAMILY.includes(h) ? h : cards.find(same)?.harmony ?? "analogous";
		apply(schemeFrom(c, pick, n, sh.paper));
	};
	const askClaude = async () => {
		if (!ask.trim() || busy) return;
		setBusy(true); setErr(""); setTip(null);
		try {
			const r = await askColor(ask, deckTitle);
			setSeed(r.seed);
			setTip({ harmony: r.harmony, why: r.why });
			applySeed(r.seed, r.harmony);
		} catch (e) { setErr(String(e instanceof Error ? e.message : e)); }
		finally { setBusy(false); }
	};

	return (
		<div className="row" style={{ alignItems: "start" }}>
			<div className="k" style={{ paddingTop: 8 }}>{t("colorSuggest")}</div>
			<div className="v cs">
				<div className="cs-seed">
					<span className="note">{t("seedColor")}</span>
					<span className="swatch" style={{ background: seed }} title={seed}>
						<input type="color" value={seed} onChange={(e) => { setSeed(e.target.value.toUpperCase()); setTip(null); }} aria-label={t("seedColor")} />
					</span>
					{dots.map((c) => (
						<button key={c} className="cs-dot" style={{ background: c }} title={c} aria-label={`${t("seedColor")} ${c}`} aria-pressed={c === seed} onClick={() => { setSeed(c); setTip(null); applySeed(c); }} />
					))}
					{undo && <button className="ghost" onClick={() => { put(undo); setUndo(null); }}>{t("undo")}</button>}
				</div>
				{/* 협업 브라우저에는 이 PC 의 Claude 가 없다 */}
				{!remote && (
					<div className="cs-ask">
						<input className="field" value={ask} disabled={busy} placeholder={t("colorAskHint")} onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) askClaude(); }} />
						{busy
							? <button className="ghost" onClick={stopColorAsk}>{t("cancel")}</button>
							: <button className="ghost" disabled={!ask.trim()} onClick={askClaude}>{t("colorAsk")}</button>}
					</div>
				)}
				{busy && <span className="note">{t("colorAsking")}</span>}
				{err && <span className="note cs-err">{err}</span>}
				{tip && <span className="note" style={{ whiteSpace: "normal" }}>{t("colorAskPicked").replace("{h}", t(NAME[tip.harmony]))}{tip.why ? ` ${tip.why}` : ""}</span>}
				<div className="cs-cards">
					{cards.map((x) => (
						<button key={x.harmony} className="cs-card" aria-pressed={same(x)} onClick={() => apply(x)} title={[x.accent, ...x.palette].join(" ")}>
							<span className="cs-mini" style={{ background: x.paper, color: x.ink }}>
								<b>Aa</b>
								<span className="cs-bars">
									{[x.accent, ...x.palette].map((c, i) => <i key={i} style={{ background: c, height: `${BARS[i % BARS.length] * 100}%` }} />)}
								</span>
							</span>
							<span className="cs-name">{t(NAME[x.harmony])}{tip?.harmony === x.harmony && <em className="cs-tag">{t("recommended")}</em>}</span>
							{/* 단색은 밝기 단계라 이웃 차이가 일부러 작다. 순서 있는 값(단계 · 순위)에 쓰는 배색이라 색각 경고를 달지 않는다 */}
							{x.harmony !== "mono" && x.worst.cvd < 8 && <span className="cs-warn">{t("cvdWeak")}</span>}
						</button>
					))}
				</div>
				{dark && <span className="note" style={{ whiteSpace: "normal" }}>{t("colorSuggestDark")}</span>}
				<span className="note" style={{ whiteSpace: "normal" }}>{t("colorSuggestHint").replace("{apply}", t("applyToDeck"))}</span>
			</div>
		</div>
	);
}

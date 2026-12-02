// 「홈 › 편집 › 바꾸기 › 글꼴 바꾸기」 창 — PowerPoint 의 같은 창: 바꿀 글꼴(프레젠테이션에서 쓰는 것) · 새 글꼴 · 바꾸기 (2026.12.01).
// theme.css 와 모든 쪽 HTML 의 글꼴 선언을 한 걸음으로 바꾼다 (store.writeFiles — Ctrl+Z 한 번에 돌아간다). 글꼴을 고르고 찾는 일은 lib/fontReplace.ts
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { onAppCmd } from "../lib/appCmd";
import { fontIndex } from "../lib/fonts";
import { fontsIn, replaceFont } from "../lib/fontReplace";
import { useT } from "../lib/i18n";
import { useDeck } from "../lib/store";

export function FontReplaceDialog() {
	const [open, setOpen] = useState(false);
	useEffect(() => onAppCmd("fontReplace", () => setOpen(true)), []);
	return open ? <Form onClose={() => setOpen(false)} /> : null;
}

/** 프레젠테이션의 글꼴 선언이 든 파일 — theme.css · 쪽 HTML (파일 이름 → 글) */
async function deckFiles() {
	const { dir, deck } = useDeck.getState();
	if (!deck) return [];
	const names = [deck.theme || "theme.css", ...deck.slides.map((s) => s.file).filter(Boolean)];
	const out = await Promise.all(names.map(async (file) => ({ file, text: await api.readText(dir, file).catch(() => null) })));
	return out.filter((x): x is { file: string; text: string } => x.text != null);
}

function Form({ onClose }: { onClose: () => void }) {
	const t = useT();
	const [used, setUsed] = useState<[string, number][] | null>(null);
	const [from, setFrom] = useState("");
	const [to, setTo] = useState("");
	const [installed, setInstalled] = useState<string[]>([]);
	useEffect(() => {
		void deckFiles().then((fs) => { const u = [...fontsIn(fs.map((f) => f.text))]; setUsed(u); setFrom(u[0]?.[0] ?? ""); });
		// 새 글꼴 목록 — 이 PC 에 깔린 가족 이름 (영어 이름이 있으면 그것: 웹뷰가 알아보는 이름)
		void fontIndex().then((faces) => setInstalled([...new Set(faces.map((f) => f.family.find((x) => /^[\x20-\x7e]+$/.test(x)) || f.family[0]).filter((n) => n && !n.startsWith("@")))].sort((a, b) => a.localeCompare(b))));
		const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
		addEventListener("keydown", k, true);
		return () => removeEventListener("keydown", k, true);
	}, []);
	const run = async () => {
		const name = to.trim();
		if (!from || !name || name.toLowerCase() === from.toLowerCase()) return;
		const st = useDeck.getState();
		const fs = await deckFiles();
		const changed = fs.map((f) => ({ file: f.file, text: replaceFont(f.text, from, name) })).filter((f, i) => f.text !== fs[i].text);
		const n = await st.writeFiles(changed);
		st.notify(t("frDone").replace("{from}", from).replace("{to}", name).replace("{n}", String(n)), "ok");
		// theme.css 가 바뀌었으면 쪽들이 새 CSS 를 다시 읽는다
		if (changed.some((f) => f.file === (st.deck?.theme || "theme.css"))) for (const w of st.frames) w.postMessage({ __deck: 1, t: "css" }, "*");
		onClose();
	};
	return (
		<div className="hf-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
			<div className="hf-dlg fr-dlg" role="dialog" aria-label={t("frTitle")}>
				<h3>{t("frTitle")}</h3>
				<label className="fr-row"><span>{t("frFrom")}</span>
					<select value={from} onChange={(e) => setFrom(e.target.value)} disabled={!used?.length} autoFocus>
						{(used ?? []).map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}
					</select>
				</label>
				{used && !used.length && <p className="dim">{t("frNone")}</p>}
				<label className="fr-row"><span>{t("frTo")}</span>
					<input className="field" list="fr-fonts" value={to} onChange={(e) => setTo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void run(); }} placeholder={t("frToHint")} />
					<datalist id="fr-fonts">{installed.map((n) => <option key={n} value={n} />)}</datalist>
				</label>
				<div className="hf-acts">
					<button className="send" disabled={!from || !to.trim()} onClick={() => void run()}>{t("frRun")}</button>
					<button onClick={onClose}>{t("close")}</button>
				</div>
			</div>
		</div>
	);
}

// 잉크를 수식으로 — 수식 읽기 상자 (2026.12.02 · 리본 「그리기 › 변환 › 잉크를 수식으로」)
// 고른 잉크 그림을 위에 두고, Claude 가 읽은 식(LaTeX 한 줄)을 아래 칸에 채운다. 미리 보기를 보며 고친 뒤 「넣기」를 누르면
// 잉크 자리에 수식(data-eq · MathML)이 들어가고 그 잉크는 지워진다 (rt.js putEq). 잘못 읽었으면 「다시 읽기」 또는 직접 고친다.
// 상자 꼴 · 미리 보기는 수식 편집 상자(Equation.tsx)와 같다
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { tell } from "../lib/frames";
import { useT } from "../lib/i18n";
import { readInkMath, stopInkMath } from "../lib/inkMath";
import { parse, toMathML } from "../lib/math";

/** 열림 · 잉크 그림 */
export const useInkMath = create<{ open: boolean; png: string; show: (png: string) => void; close: () => void }>()((set) => ({
	open: false,
	png: "",
	show: (png) => set({ open: true, png }),
	close: () => set({ open: false }),
}));

export function InkMath({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const { open, png, close } = useInkMath();
	const [src, setSrc] = useState("");
	const [busy, setBusy] = useState(false);
	const [err, setErr] = useState("");
	const box = useRef<HTMLTextAreaElement>(null);
	const html = useMemo(() => toMathML(parse(src)), [src]);
	const read = () => {
		setBusy(true);
		setErr("");
		readInkMath(png)
			.then((s) => { setSrc(s); if (!s) setErr(t("inkMathNone")); setTimeout(() => box.current?.focus(), 0); })
			.catch((e) => setErr(String(e?.message || e)))
			.finally(() => setBusy(false));
	};
	useEffect(() => { if (open) { setSrc(""); read(); } }, [open, png]);
	if (!open) return null;
	const quit = () => { stopInkMath(); close(); };
	const done = () => {
		if (!src.trim() || busy) return;
		tell(win.current, { t: "cmd", cmd: "eq", v: { src: src.trim(), html, ink: true } });
		close();
	};
	// 문서 맨 위에 띄운다 — 리본 안에 두면 리본의 겹침 차례에 갇혀 쪽 위 미니 도구 모음이 상자를 덮는다 (잉크를 고른 채 열기 때문에 늘 떠 있다)
	return createPortal(
		<div className="eq-back" onMouseDown={(e) => { if (e.target === e.currentTarget) quit(); }}>
			<div className="eq-box" role="dialog" aria-label={t("rbInkToMath")}
				onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); quit(); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) done(); }}>
				<h3>{t("rbInkToMath")}</h3>
				<div className="eq-lbl">{t("inkMathInk")}</div>
				<img className="ink-math-pic" src={png} alt={t("inkMathInk")} />
				<label className="eq-lbl" htmlFor="ink-math-src">{t("eqSource")}</label>
				<textarea id="ink-math-src" ref={box} className="field mono" rows={2} value={src} spellCheck={false} disabled={busy}
					placeholder={busy ? t("inkMathReading") : t("eqHint")} onChange={(e) => setSrc(e.target.value)} />
				<div className="eq-lbl">{t("rbPreview")}</div>
				<div className="eq-view" dangerouslySetInnerHTML={{ __html: src.trim() ? html : "" }} />
				{(busy || err) && <p className={"ink-math-note" + (err ? " err" : "")} role="status">{busy ? t("inkMathReading") : err}</p>}
				<div className="acts">
					<button onClick={read} disabled={busy}>{t("inkMathRetry")}</button>
					<button onClick={quit}>{t("eqCancel")}</button>
					<button className="send" disabled={busy || !src.trim()} onClick={done} title="Ctrl+Enter">{t("eqInsert")}</button>
				</div>
			</div>
		</div>,
		document.body,
	);
}

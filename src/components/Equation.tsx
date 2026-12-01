// 수식 편집 상자 — 「삽입 › 기호 › 수식」 · 수식을 두 번 누르기 (2026.12.01)
// 식은 한 줄 LaTeX 꼴로 쓴다(PowerPoint 의 「LaTeX」 입력과 같은 꼴). 쓰는 대로 아래에 그려 보이고, 넣으면 쪽에 MathML 과 원문(data-eq)이 함께 들어간다.
// 구조 단추(분수 · 첨자 · 근호 …)와 기호 판은 커서 자리에 그 꼴을 넣는다 — PowerPoint 「수식」 탭의 구조 · 기호 묶음 자리
import { useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { tell } from "../lib/frames";
import { type Key, useT } from "../lib/i18n";
import { parse, SYMBOLS, TEMPLATES, toMathML } from "../lib/math";

/** 열림 · 처음 식 · 고른 수식을 고치는 중인가 */
export const useEq = create<{ open: boolean; src: string; editing: boolean; show: (src: string, editing: boolean) => void; close: () => void }>()((set) => ({
	open: false,
	src: "",
	editing: false,
	show: (src, editing) => set({ open: true, src, editing }),
	close: () => set({ open: false }),
}));

export function EqEditor({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const { open, src: first, editing, close } = useEq();
	const [src, setSrc] = useState(first);
	const box = useRef<HTMLTextAreaElement>(null);
	useEffect(() => { if (open) { setSrc(first); setTimeout(() => box.current?.focus(), 0); } }, [open, first]);
	const html = useMemo(() => toMathML(parse(src)), [src]);
	if (!open) return null;
	/** 커서 자리에 넣는다 — 고른 글자가 있으면 바꾼다 */
	const put = (s: string) => {
		const el = box.current;
		const a = el?.selectionStart ?? src.length, b = el?.selectionEnd ?? src.length;
		const next = src.slice(0, a) + s + src.slice(b);
		setSrc(next);
		setTimeout(() => { el?.focus(); el?.setSelectionRange(a + s.length, a + s.length); }, 0);
	};
	const done = () => {
		if (src.trim()) tell(win.current, { t: "cmd", cmd: "eq", v: { src: src.trim(), html } });
		close();
	};
	return (
		<div className="eq-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
			<div className="eq-box" role="dialog" aria-label={editing ? t("eqEditTitle") : t("rbEquation")}
				onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) done(); }}>
				<h3>{editing ? t("eqEditTitle") : t("rbEquation")}</h3>
				<div className="eq-lbl">{t("eqStructures")}</div>
				<div className="eq-tpl">
					{TEMPLATES.map((x) => (
						<button key={x.key} onClick={() => put(x.src)} title={x.src}>
							<span className="eq-mini" dangerouslySetInnerHTML={{ __html: toMathML(parse(x.src)) }} />
							<span>{t(x.key as Key)}</span>
						</button>
					))}
				</div>
				<div className="eq-lbl">{t("eqSymbols")}</div>
				<div className="eq-sym">
					{SYMBOLS.map(([ch, cmd]) => <button key={cmd} onClick={() => put(cmd + " ")} title={cmd}>{ch}</button>)}
				</div>
				<label className="eq-lbl" htmlFor="eq-src">{t("eqSource")}</label>
				<textarea id="eq-src" ref={box} className="field mono" rows={3} value={src} spellCheck={false} placeholder={t("eqHint")} onChange={(e) => setSrc(e.target.value)} />
				<div className="eq-lbl">{t("rbPreview")}</div>
				<div className="eq-view" dangerouslySetInnerHTML={{ __html: src.trim() ? html : "" }} />
				<div className="acts">
					<button onClick={close}>{t("eqCancel")}</button>
					<button className="send" disabled={!src.trim()} onClick={done} title="Ctrl+Enter">{editing ? t("eqApply") : t("eqInsert")}</button>
				</div>
			</div>
		</div>
	);
}

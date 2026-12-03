// 찾기 · 바꾸기 — PowerPoint 「찾기」(Ctrl+F) · 「바꾸기」(Ctrl+H) (2026.11.27)
// 모든 쪽의 글자만 본다(태그 · 속성 · 메모는 보지 않는다). 찾은 글자는 지금 쪽 안에 칠해 보인다 (rt.js find, CSS 강조 표시라 원본은 건드리지 않는다).
// 바꾸기는 쪽 파일을 바로 고쳐 쓰고 쪽마다 되돌리기 한 걸음을 남긴다 (store replaceText)
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { tell } from "../lib/frames";
import { useT } from "../lib/i18n";
import { useDeck } from "../lib/store";
import { ActionDialog, AltDialog, LinkDialog } from "./LinkDialog";
import { ZoomDialog } from "./Zoom";
import type { SelInfo } from "./Ribbon";

// 2026.12.01 : 링크 · 동작 설정 · 대체 텍스트 창도 이 자리에 뜬다 (LinkDialog.tsx)
// 2026.12.03 : 선택 영역 색(Paints.tsx)도 이 자리를 쓴다. 찾기 · 링크 창과 겹치지 않게
type Mode = "find" | "replace" | "link" | "action" | "alt" | "zoom" | "paints";
export const useFind = create<{ open: Mode | null; show: (m: Mode) => void; close: () => void }>()((set) => ({
	open: null,
	show: (open) => set({ open }),
	close: () => set({ open: null }),
}));

const NO_REV: Record<string, number> = {};

export function FindBar({ win, info }: { win: React.MutableRefObject<Window | null>; info: SelInfo | null }) {
	const t = useT();
	const open = useFind((s) => s.open);
	const close = useFind((s) => s.close);
	const deck = useDeck((s) => s.deck);
	const current = useDeck((s) => s.current);
	// 닫혀 있으면 rev 를 보지 않는다 — 무대에 늘 붙어 있어, 요소를 옮길 때마다 다시 그려졌다
	const rev = useDeck((s) => (open ? s.rev : NO_REV));
	const findText = useDeck((s) => s.findText);
	const replaceText = useDeck((s) => s.replaceText);
	const [q, setQ] = useState("");
	const [to, setTo] = useState("");
	const [cs, setCs] = useState(false);
	const [counts, setCounts] = useState<number[]>([]);
	const [done, setDone] = useState<string | null>(null);
	const input = useRef<HTMLInputElement>(null);
	const slide = deck?.slides[current];
	const revKey = deck?.slides.map((s) => rev[s.id] || 0).join(",");

	useEffect(() => { if (open) requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); }); }, [open]);
	// 쪽마다 찾은 수 — 칠 때마다 다시 세되 잠깐 기다렸다가 (쪽 파일을 모두 읽는다)
	useEffect(() => {
		if (!open) return;
		const h = setTimeout(() => { void findText(q, cs).then(setCounts); }, 180);
		return () => clearTimeout(h);
	}, [open, q, cs, revKey, deck?.slides.length]);
	// 지금 쪽 안 칠하기 — 쪽을 넘기거나 다시 그리면 창이 새로 떠서 다시 보낸다
	// 2026.11.30 : 찾기 칸이 닫혀 있고 칠한 것도 없으면 보내지 않는다 — 늘 떠 있는 막대라 쪽을 넘기거나 고칠 때마다 세 번씩 지우기를 보냈다
	const lit = useRef(false);
	useEffect(() => {
		const on = (open === "find" || open === "replace") && !!q;
		if (!on && !lit.current) return;
		lit.current = on;
		const send = () => tell(win.current, { t: "find", q: on ? q : "", cs });
		send();
		const a = setTimeout(send, 300), b = setTimeout(send, 900);
		return () => { clearTimeout(a); clearTimeout(b); };
	}, [open, q, cs, slide?.id, slide ? rev[slide.id] : 0]);
	if (open === "link") return <LinkDialog win={win} info={info} />;
	if (open === "action") return <ActionDialog win={win} info={info} />;
	if (open === "alt") return <AltDialog win={win} info={info} />;
	if (open === "zoom") return <ZoomDialog win={win} />;
	// 선택 영역 색은 Workspace 가 띄운다. Paints.tsx 가 리본을 읽어, 여기서 부르면 찾기 막대를 쓰는 곳마다 리본이 딸려 온다
	if (open === "paints") return null;
	if (!open || !deck) return null;
	const total = counts.reduce((a, b) => a + b, 0);
	const pages = counts.filter(Boolean).length;
	/** 다음(앞) 찾은 쪽으로 — 끝에 닿으면 처음으로 돌아간다 */
	const next = (d: 1 | -1) => {
		const n = counts.length;
		for (let k = 1; k <= n; k++) {
			const i = (current + d * k + n * 2) % n;
			if (counts[i]) return useDeck.getState().setCurrent(i);
		}
	};
	const replace = async (all: boolean) => {
		if (!q) return;
		// 고칠 수 없는 쪽(팀원 권한 밖 등)이면 쓰기가 실패한다 — 말없이 끝나지 않게 알린다
		const n = await replaceText(q, to, cs, all || !slide ? undefined : [slide.id]).catch((e) => { setDone(String(e?.message || e)); return null; });
		if (n == null) return;
		setDone(t("replaced").replace("{n}", String(n)));
		setCounts(await findText(q, cs));
		if (!all && n === 0) next(1);
	};
	return (
		<div className="findbar" role="search" aria-label={t("find")} onKeyDown={(e) => {
			if (e.key === "Escape") { close(); e.stopPropagation(); }
			// 찾기 칸에 커서가 있어도 넘김 키 · 도구 키가 무대로 가지 않게
			e.stopPropagation();
		}}>
			<div className="row">
				<input ref={input} value={q} placeholder={t("findWhat")} aria-label={t("findWhat")} spellCheck={false}
					onChange={(e) => { setQ(e.target.value); setDone(null); }}
					onKeyDown={(e) => { if (e.key === "Enter") { next(e.shiftKey ? -1 : 1); e.preventDefault(); } }} />
				<button onClick={() => next(-1)} disabled={!total} title={`${t("findPrev")} (Shift+Enter)`} aria-label={t("findPrev")}>↑</button>
				<button onClick={() => next(1)} disabled={!total} title={`${t("findNext")} (Enter)`} aria-label={t("findNext")}>↓</button>
				<button onClick={close} title={`${t("close")} (Esc)`} aria-label={t("close")}>×</button>
			</div>
			{open === "replace" && (
				<div className="row">
					<input value={to} placeholder={t("replaceWith")} aria-label={t("replaceWith")} spellCheck={false} onChange={(e) => setTo(e.target.value)}
						onKeyDown={(e) => { if (e.key === "Enter") { void replace(e.ctrlKey); e.preventDefault(); } }} />
					<button className="wide" onClick={() => void replace(false)} disabled={!counts[current]} title={t("replaceHereHint")}>{t("replaceHere")}</button>
					<button className="wide" onClick={() => void replace(true)} disabled={!total} title="Ctrl+Enter">{t("replaceAll")}</button>
				</div>
			)}
			<div className="row meta">
				<label><input type="checkbox" checked={cs} onChange={(e) => setCs(e.target.checked)} />{t("matchCase")}</label>
				<span className="grow" />
				{open === "find" && <button className="link" onClick={() => useFind.getState().show("replace")}>{t("replace")}</button>}
				<span className="dim" role="status">{done ?? (q ? (total ? t("foundN").replace("{n}", String(total)).replace("{p}", String(pages)) : t("foundNone")) : "")}</span>
			</div>
		</div>
	);
}

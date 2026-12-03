// 개요 보기 — 쪽 목록 자리에 프레젠테이션을 「제목 · 본문」 글로 펴 놓고 바로 고친다 (PowerPoint 「보기 › 개요 보기」 · 2026.12.01).
//
// 목차
//   useOutline    개요 보기 켬 · 칸 너비는 Workspace 가 따로 기억한다
//   Outline       쪽마다 번호 · 제목 줄 · 본문 줄. 누르면 그 쪽으로, 줄은 그 자리에서 고친다
//   키            Enter: 제목이면 다음에 새 슬라이드 · 본문이면 다음 줄 / Shift+Enter: 줄 안 줄 바꿈 / Esc: 고치기 그만
//                 Tab (본문 줄): 글머리 수준을 한 단계 내린다 · Shift+Tab (본문 줄): 한 단계 올린다 (outline.ts setLevel · 2026.12.02)
//                 Shift+Tab (첫 수준 본문 줄): 그 줄을 다음 새 슬라이드의 제목으로 올린다
//                 Tab (제목 줄): 그 쪽을 앞 쪽 본문으로 내린다 — 제목 · 본문 개체 틀만 있는 틀 쪽일 때만 (그림 · 도형이 있으면 합치면 잃는다)
//                 Backspace (빈 본문 줄): 그 줄을 지운다
//
// 쓰기는 모두 store.writeFiles — 쪽 HTML 과 deck.json 을 한 걸음으로 써서 Ctrl+Z 한 번에 돌아간다.
// 쓰기 전에 파일을 다시 읽어 그 줄이 화면에 보인 글과 같은지 본다(outline.ts setLine was) — 그 사이 Claude 가 고쳤으면 쓰지 않고 다시 읽는다.
// 공유 프레젠테이션 창(남의 PC)에서는 읽기만 한다 — 여러 파일을 한 걸음으로 쓰는 길이 호스트에 없다
import { useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { api } from "../lib/api";
import { type Deck, newId, slideHtml } from "../lib/deck";
import { type Key, tNow, useT } from "../lib/i18n";
import { layoutHtml, PH_PROMPT } from "../lib/layouts";
import { addLineAfter, appendBody, type OLine, outlineOf, removeLine, setLevel, setLine, titleOnlyBody } from "../lib/outline";
import { templateOf, useSettings } from "../lib/settings";
import { useDeck } from "../lib/store";
import { remote } from "../lib/transport";

export const useOutline = create<{ on: boolean; setOn: (on: boolean) => void }>()((set) => ({ on: false, setOn: (on) => set({ on }) }));

const st = () => useDeck.getState();
const deckText = (d: Deck) => { const { updated: _, ...rest } = d as Deck & { updated?: unknown }; return JSON.stringify(rest, null, 2) + "\n"; };
const prompt = (n: keyof typeof PH_PROMPT) => tNow(PH_PROMPT[n] as Key);

/** 새 「제목 및 내용」 쪽 HTML — 제목을 채운다 */
function newSlideHtml(deck: Deck, title: string) {
	const s = useSettings.getState().s;
	const html = slideHtml(layoutHtml("titleContent", prompt, templateOf(s, deck.template).layouts), s.lang);
	return setLine(html, 0, "", title) ?? html;
}

export function Outline() {
	const t = useT();
	const deck = useDeck((s) => s.deck)!;
	const dir = useDeck((s) => s.dir);
	const rev = useDeck((s) => s.rev);
	const current = useDeck((s) => s.current);
	const [lines, setLines] = useState<Record<string, OLine[]>>({});
	const [tick, setTick] = useState(0);
	const focusReq = useRef<{ id: string; idx: number } | null>(null);
	const box = useRef<HTMLDivElement>(null);
	const readOnly = remote || !!useDeck((s) => s.preview);
	// 쪽 글을 읽는다 — 쪽마다 rev 가 바뀐 것만 다시
	const seen = useRef<Record<string, string>>({});
	const files = useMemo(() => deck.slides.map((s) => `${s.id}|${s.file}|${rev[s.id] || 0}`).join(","), [deck.slides, rev]);
	useEffect(() => {
		let on = true;
		(async () => {
			const next: Record<string, OLine[]> = {};
			await Promise.all(deck.slides.map(async (s) => {
				const k = `${s.file}|${rev[s.id] || 0}|${tick}`;
				if (seen.current[s.id] === k && lines[s.id]) { next[s.id] = lines[s.id]; return; }
				const src = s.file ? await api.readText(dir, s.file).catch(() => "") : "";
				next[s.id] = src ? outlineOf(src) : [];
				seen.current[s.id] = k;
			}));
			if (on) setLines(next);
		})();
		return () => { on = false; };
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [files, dir, tick]);
	// 새로 만든 줄 · 쪽으로 커서를 옮긴다 — 다시 읽은 뒤에
	useEffect(() => {
		const f = focusReq.current;
		if (!f) return;
		const el = box.current?.querySelector<HTMLElement>(`[data-k="${f.id}:${f.idx}"]`);
		if (!el) return;
		focusReq.current = null;
		el.focus();
		const r = document.createRange();
		r.selectNodeContents(el);
		r.collapse(false);
		getSelection()?.removeAllRanges();
		getSelection()?.addRange(r);
	}, [lines]);
	const reload = () => setTick((x) => x + 1);
	const stale = () => { st().notify(t("olStale"), "err"); reload(); };

	/** 한 줄을 쓴다 — 바뀌었을 때만. 쓴 글은 칸에 적어 둔다: Enter 로 쓴 뒤 칸을 떠날 때(blur) 같은 글을 두 번 쓰지 않게 */
	const commit = async (el: HTMLElement, i: number, l: OLine, text: string) => {
		const ref = st().deck?.slides[i];
		if (!ref || text === (el.dataset.saved ?? l.text)) return true;
		const src = await api.readText(dir, ref.file).catch(() => "");
		const out = src && setLine(src, l.idx, l.text, text);
		if (!out) { stale(); return false; }
		await st().writeFiles([{ file: ref.file, text: out }]);
		el.dataset.saved = text;
		return true;
	};
	const onKey = async (e: React.KeyboardEvent<HTMLDivElement>, i: number, l: OLine) => {
		const el = e.currentTarget;
		const text = (el.innerText || "").replace(/\n$/, "");
		const ref = st().deck!.slides[i];
		if (e.key === "Escape") { el.innerText = l.text; el.blur(); e.preventDefault(); return; }
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			if (!(await commit(el, i, l, text))) return;
			if (l.kind === "title") {
				// 제목에서 Enter — 다음에 새 슬라이드 (PowerPoint 개요와 같다)
				await st().addSlide(i + 1, "titleContent");
				const added = st().deck?.slides[i + 1];
				if (added) focusReq.current = { id: added.id, idx: 0 };
			} else {
				const src = await api.readText(dir, ref.file).catch(() => "");
				const r = src && addLineAfter(src, l.idx);
				if (!r) return stale();
				await st().writeFiles([{ file: ref.file, text: r.html }]);
				focusReq.current = { id: ref.id, idx: r.idx };
			}
			reload();
			return;
		}
		if (e.key === "Backspace" && l.kind === "body" && !text) {
			e.preventDefault();
			const src = await api.readText(dir, ref.file).catch(() => "");
			const out = src && removeLine(src, l.idx);
			if (!out) return stale();
			await st().writeFiles([{ file: ref.file, text: out }]);
			focusReq.current = { id: ref.id, idx: Math.max(0, l.idx - 1) };
			reload();
			return;
		}
		if (e.key === "Tab" && l.kind === "body" && (!e.shiftKey || l.level > 0)) {
			// 본문 줄의 글머리 수준 — Tab 내리기 · Shift+Tab 올리기 (PowerPoint 개요와 같다). 고치던 글을 먼저 쓴다
			e.preventDefault();
			if (!(await commit(el, i, l, text))) return;
			const src = await api.readText(dir, ref.file).catch(() => "");
			const out = src && setLevel(src, l.idx, text, e.shiftKey ? -1 : 1);
			// 맨 아래 수준(9단계)에서 Tab 은 할 것이 없다 — 그 사이 바뀐 것과 가르려고 줄 글이 같은지 본다
			if (!out) { if (outlineOf(src || "")[l.idx]?.text !== text) stale(); return; }
			await st().writeFiles([{ file: ref.file, text: out }]);
			focusReq.current = { id: ref.id, idx: l.idx };
			reload();
			return;
		}
		if (e.key === "Tab" && e.shiftKey && l.kind === "body") {
			// 첫 수준 본문 줄 → 다음 새 슬라이드의 제목 (올리기)
			e.preventDefault();
			const d = st().deck!;
			const src = await api.readText(dir, ref.file).catch(() => "");
			const out = src && removeLine(src, l.idx);
			if (!out || outlineOf(src)[l.idx]?.text !== l.text) return stale();
			const id = newId();
			const slides = [...d.slides];
			slides.splice(i + 1, 0, { id, file: `slides/${id}.html`, layout: "titleContent" });
			const nd = { ...d, slides };
			await api.writeText(dir, `slides/${id}.html`, newSlideHtml(d, text));
			await st().writeFiles([{ file: ref.file, text: out }, { file: "deck.json", text: deckText(nd) }]);
			useDeck.setState({ deck: nd });
			focusReq.current = { id, idx: 0 };
			reload();
			return;
		}
		if (e.key === "Tab" && !e.shiftKey && l.kind === "title") {
			// 제목 줄 → 앞 쪽 본문 (내리기). 이 쪽의 본문도 함께 옮기고 이 쪽은 목록에서 뺀다 (파일은 남아 되돌릴 수 있다)
			e.preventDefault();
			const d = st().deck!;
			const prev = d.slides[i - 1];
			const src = await api.readText(dir, ref.file).catch(() => "");
			if (!prev || !src || !titleOnlyBody(src)) return st().notify(t("olNoDemote"), "err");
			const psrc = await api.readText(dir, prev.file).catch(() => "");
			const texts = [text, ...outlineOf(src).filter((x) => x.kind === "body" && x.text).map((x) => x.text)].filter(Boolean);
			const merged = psrc && appendBody(psrc, texts);
			if (!merged) return st().notify(t("olNoDemote"), "err");
			const nd = { ...d, slides: d.slides.filter((s) => s.id !== ref.id) };
			await st().writeFiles([{ file: prev.file, text: merged }, { file: "deck.json", text: deckText(nd) }]);
			useDeck.setState({ deck: nd });
			st().setCurrent(i - 1);
			reload();
			return;
		}
		if (e.key === "Tab") e.preventDefault();
	};

	return (
		<nav className="outline" ref={box} aria-label={t("olTitle")}>
			{deck.slides.map((s, i) => {
				const ls = lines[s.id] ?? [];
				return (
					<section key={s.id} className={"ol-slide" + (i === current ? " on" : "") + (s.skip ? " skip" : "")} onMouseDown={() => { if (i !== current) st().setCurrent(i); }}>
						<span className="ol-no mono">{i + 1}</span>
						<div className="ol-lines">
							{!ls.some((l) => l.kind === "title") && <div className="ol-line title dim">{t("olNoTitle")}</div>}
							{ls.map((l) => (
								<div key={l.idx} data-k={`${s.id}:${l.idx}`} className={`ol-line ${l.kind}` + (l.editable && !readOnly ? "" : " ro")} style={{ paddingLeft: l.kind === "title" ? 0 : 14 + l.level * 16 }}
									contentEditable={l.editable && !readOnly ? "plaintext-only" : undefined} suppressContentEditableWarning spellCheck={false}
									title={l.editable ? undefined : l.kind === "text" ? t("olFree") : t("olStyled")}
									onKeyDown={(e) => void onKey(e, i, l)}
									onBlur={(e) => void commit(e.currentTarget, i, l,(e.currentTarget.innerText || "").replace(/\n$/, ""))}>
									{l.text}
								</div>
							))}
						</div>
					</section>
				);
			})}
		</nav>
	);
}

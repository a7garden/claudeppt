// 우클릭 메뉴 — 웹뷰 기본 메뉴(뒤로 · 새로 고침 · 인쇄) 대신 그 자리에서 할 일을 띄운다.
//
// 쓰는 법: 요소의 onContextMenu 에서 openMenu(e, 항목들). 가장 안쪽 요소가 먼저 연다 — 바깥 요소는 이미 열린 사건을 건너뛴다.
// 아무도 열지 않은 우클릭은 App 의 useDefaultMenu 가 받는다(입력칸 · 고른 글).
// 슬라이드 창(iframe) 안의 우클릭은 rt.js 가 넘겨 주고, frames.ts 가 그 iframe 에 같은 사건을 다시 쏜다 — 그래서 무대도 onContextMenu 하나로 받는다.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";
import { api } from "../lib/api";
import { tNow } from "../lib/i18n";
import { useDeck } from "../lib/store";

/** hover — 그 줄에 마우스 · 방향키가 머무는 동안 true, 떠나면 false (우클릭 「개체 선택」이 쪽에서 그 개체에 테를 그린다 · 2026.12.03)
 *  swatch — 줄 대신 그 색 칸으로 그린다(이어진 것끼리 격자) · head — 누를 수 없는 작은 제목 줄 (색 메뉴의 「테마 색」 · 「표준 색」 · 2026.12.03) */
export type MenuItem = { label: string; run?: () => void; kbd?: string; disabled?: boolean; danger?: boolean; checked?: boolean; sub?: MenuItem[]; hover?: (on: boolean) => void; swatch?: string; head?: boolean } | "-";

const useMenu = create<{ at: { x: number; y: number } | null; items: MenuItem[] }>(() => ({ at: null, items: [] }));
const close = () => useMenu.setState({ at: null, items: [] });

/** 우클릭 자리에 메뉴를 연다. 글을 고른 채 눌렀으면 맨 위에 「복사」를 더한다 — 대화의 답 일부를 옮겨 적는 일이 잦다 */
export function openMenu(e: React.MouseEvent | MouseEvent, items: MenuItem[]) {
	if (e.defaultPrevented) return;
	e.preventDefault();
	const sel = pageSelection();
	const list = sel.trim() ? [{ label: tNow("copy"), kbd: "Ctrl+C", run: () => copyText(sel) }, "-" as const, ...items] : items;
	const shown = trim(list);
	if (!shown.length) return;
	// 슬라이드 창에서 연 메뉴면 포커스를 앱으로 되찾는다 — 안 그러면 방향키 · Enter 가 메뉴 대신 슬라이드 창으로 가서 쪽이 넘어간다
	if (document.activeElement instanceof HTMLIFrameElement) document.activeElement.blur();
	useMenu.setState({ at: { x: e.clientX, y: e.clientY }, items: shown });
}

/** 「⋯」 단추 아래에 메뉴를 펼 자리 — 키보드로 누르면 마우스 자리가 0,0 이라 단추의 오른쪽 아래 모서리를 쓴다.
 *  2026.11.30 : 처음 화면의 최근 카드 · 공유 카드가 같은 두 줄을 따로 들고 있던 것을 모았다 */
export function below(el: Element): MouseEvent {
	const r = el.getBoundingClientRect();
	return { defaultPrevented: false, preventDefault() {}, clientX: r.right, clientY: r.bottom } as MouseEvent;
}

/** 칸 바로 밑, 왼쪽 끝을 맞춘 자리 — 리본의 값 칸 + ▾ 목록(글자 크기)이 PowerPoint 처럼 칸 밑에서 열리게 (2026.12.02).
 *  누른 마우스 자리에 열면 ▾ 가 칸 오른쪽에 붙어 있어 목록이 칸 오른쪽으로 밀려 보였다 */
export function under(el: Element): MouseEvent {
	const r = el.getBoundingClientRect();
	return { defaultPrevented: false, preventDefault() {}, clientX: r.left, clientY: r.bottom + 2 } as MouseEvent;
}

/** 본문에서 고른 글. 입력칸 안에서 고른 글은 뺀다 — 포커스가 다른 데로 가도 getSelection 이 입력칸의 고른 글을 돌려줘
 *  (범위가 입력칸을 감싼 자리로 잡힌다) 쪽 목록 메뉴에까지 「복사」가 붙는다 */
function pageSelection() {
	const s = getSelection();
	if (!s?.rangeCount) return "";
	const r = s.getRangeAt(0);
	const n = r.startContainer.nodeType === 1 ? r.startContainer.childNodes[r.startOffset] : null;
	if (n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement || document.activeElement?.closest("input, textarea")) return "";
	return s.toString();
}

export const copyText = (s: string) => navigator.clipboard.writeText(s).catch(() => useDeck.getState().notify(tNow("clipFail"), "err"));

/** 맨 앞 · 맨 뒤 · 겹친 구분선을 걷어 낸다 — 조건으로 항목을 빼다 보면 생긴다 */
function trim(items: MenuItem[]) {
	const out: MenuItem[] = [];
	for (const it of items) if (it !== "-" || (out.length && out[out.length - 1] !== "-")) out.push(it);
	while (out[out.length - 1] === "-") out.pop();
	return out;
}

/** 아무 요소도 열지 않은 우클릭 — 입력칸이면 편집 메뉴, 고른 글이 있으면 복사. 그 밖에는 메뉴 없이 기본 메뉴만 막는다.
 *  개발 판은 기본 메뉴(검사)를 남긴다 */
export function useDefaultMenu() {
	useEffect(() => {
		const k = (e: MouseEvent) => {
			if (e.defaultPrevented) return;
			const el = e.target as HTMLElement;
			const field = el.closest?.("input, textarea, [contenteditable]") as HTMLInputElement | HTMLTextAreaElement | HTMLElement | null;
			if (field) return openMenu(e, fieldItems(field));
			if (pageSelection().trim()) return openMenu(e, []);
			if (!import.meta.env.DEV) e.preventDefault();
		};
		addEventListener("contextmenu", k);
		return () => removeEventListener("contextmenu", k);
	}, []);
}

/** 입력칸 편집 메뉴. execCommand 로 고쳐야 입력칸의 실행 취소 기록 · React onChange 가 그대로 돈다 */
function fieldItems(f: HTMLElement): MenuItem[] {
	const ro = (f as HTMLInputElement).readOnly || (f as HTMLInputElement).disabled;
	const has = "selectionStart" in f ? (f as HTMLInputElement).selectionStart !== (f as HTMLInputElement).selectionEnd : !!getSelection()?.toString();
	const cmd = (c: string) => () => { f.focus(); document.execCommand(c); };
	return [
		{ label: tNow("undo"), kbd: "Ctrl+Z", run: cmd("undo"), disabled: ro },
		"-",
		{ label: tNow("cut"), kbd: "Ctrl+X", run: cmd("cut"), disabled: ro || !has },
		{ label: tNow("copy"), kbd: "Ctrl+C", run: cmd("copy"), disabled: !has },
		{
			label: tNow("paste"), kbd: "Ctrl+V", disabled: ro,
			// navigator.clipboard.readText 는 웹뷰가 권한을 묻다 멈춰서 Rust 로 읽는다
			run: () => api.clipText().then((s) => { f.focus(); document.execCommand("insertText", false, s); }, () => useDeck.getState().notify(tNow("clipFail"), "err")),
		},
		"-",
		{ label: tNow("selectAll"), kbd: "Ctrl+A", run: cmd("selectAll") },
	];
}

const swatchAt = (items: MenuItem[] | undefined, i: number) => { const it = items?.[i]; return !!it && it !== "-" && !!it.swatch && !it.disabled; };
const enabled = (items: MenuItem[] | undefined) => (items ?? []).flatMap((it, i) => (it && it !== "-" && !it.disabled && !it.head ? [i] : []));
const step = (live: number[], cur: number, down: boolean) => live[(live.indexOf(cur) < 0 ? (down ? 0 : live.length - 1) : live.indexOf(cur) + (down ? 1 : live.length - 1)) % live.length];

/** 한 줄. 하위 메뉴가 있으면 오른쪽 화살표를 단다.
 *  swatch 가 있는 항목이 이어지면 줄 대신 색 칸 격자로 그린다 — 이름은 마우스를 올리면 보인다 (title) */
function MenuRows({ items, sel, onSel, onPick }: { items: MenuItem[]; sel: number; onSel: (i: number) => void; onPick: (it: Exclude<MenuItem, "-">, i: number) => void }) {
	const out: React.ReactNode[] = [];
	for (let i = 0; i < items.length; i++) {
		const it = items[i];
		if (!it || it === "-") { out.push(<div key={i} className="sep" role="separator" />); continue; }
		if (it.head) { out.push(<div key={i} className="head" role="presentation">{it.label}</div>); continue; }
		if (it.swatch) {
			const cells: React.ReactNode[] = [];
			for (; i < items.length; i++) {
				const c = items[i];
				if (!c || c === "-" || !c.swatch) { i--; break; }
				const k = i;
				cells.push(
					<button key={k} type="button" data-mi={k} role="menuitemradio" aria-checked={!!c.checked} aria-label={c.label} title={c.label} disabled={c.disabled}
						className={"sw" + (k === sel ? " on" : "") + (c.checked ? " picked" : "")} style={{ background: c.swatch }}
						onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => onSel(k)} onClick={() => onPick(c, k)} />,
				);
			}
			out.push(<div key={"g" + out.length} className="sw-grid" role="group">{cells}</div>);
			continue;
		}
		out.push(
			<button key={i} type="button" data-mi={i} role={it.checked != null ? "menuitemcheckbox" : "menuitem"} aria-checked={it.checked} aria-haspopup={it.sub ? "menu" : undefined} disabled={it.disabled}
				className={(i === sel ? "on" : "") + (it.danger ? " danger" : "")}
				onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => onSel(i)}
				onClick={() => onPick(it, i)}>
				<span className="chk">{it.checked ? "✓" : ""}</span>
				<span className="label">{it.label}</span>
				{it.sub ? <kbd aria-hidden>▸</kbd> : it.kbd && <kbd>{it.kbd}</kbd>}
			</button>,
		);
	}
	return out;
}

/** 열린 메뉴. 항목을 눌러도 입력칸이 포커스를 잃지 않게 mousedown 을 막고, 키보드는 창 전체에서 받는다 */
export function ContextMenu() {
	const { at, items } = useMenu();
	const ref = useRef<HTMLDivElement>(null);
	const flyRef = useRef<HTMLDivElement>(null);
	const [pos, setPos] = useState({ x: 0, y: 0 });
	const [sel, setSel] = useState(-1);
	const [sub, setSub] = useState<number | null>(null);
	const [subSel, setSubSel] = useState(-1);
	const [fly, setFly] = useState({ x: 0, y: 0 });
	const list = Array.isArray(items) ? items : [];
	const live = enabled(list);
	// 하위 항목을 누르는 순간 목록이 비워져도 인덱스는 한 박자 남는다. 없는 줄의 sub 를 읽으면 화면이 죽는다
	const opened = sub != null ? list[sub] : undefined;
	const subItems = opened && opened !== "-" ? opened.sub : undefined;
	const subLive = subItems ? enabled(subItems) : [];
	// 밝힌 줄의 hover — 줄이 바뀌거나 메뉴가 닫히면 앞 줄의 것을 끈다
	const lit = at ? (subItems ? subItems[subSel] : sub == null ? list[sel] : undefined) : undefined;
	const litHover = lit && lit !== "-" ? lit.hover : undefined;
	useEffect(() => {
		litHover?.(true);
		return () => litHover?.(false);
	}, [litHover]);

	// 화면 끝에서 열면 안쪽으로 접어 넣는다
	useLayoutEffect(() => {
		if (!at || !ref.current) return;
		const menu = ref.current.querySelector(".ctxmenu");
		const r = (menu ?? ref.current).getBoundingClientRect();
		setPos({ x: at.x + r.width > innerWidth - 4 ? Math.max(4, at.x - r.width) : at.x, y: at.y + r.height > innerHeight - 4 ? Math.max(4, innerHeight - 4 - r.height) : at.y });
		setSel(-1);
		setSub(null);
	}, [at, items]);

	// 하위 메뉴는 항목 오른쪽에, 화면 밖이면 왼쪽에
	useLayoutEffect(() => {
		if (sub == null || !ref.current || !flyRef.current) return;
		const btn = ref.current.querySelector(`.ctxmenu:not(.fly) [data-mi="${sub}"]`);
		if (!btn) return;
		const r = btn.getBoundingClientRect(), fr = flyRef.current.getBoundingClientRect();
		setFly({
			x: r.right + fr.width > innerWidth - 4 ? Math.max(4, r.left - fr.width + 4) : r.right - 6,
			y: Math.max(4, Math.min(r.top - 4, innerHeight - 4 - fr.height)),
		});
	}, [sub, items]);

	useEffect(() => {
		if (!at) return;
		const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
		const key = (e: KeyboardEvent) => {
			const openSub = (i: number) => {
				const it = list[i];
				if (!it || it === "-" || !it.sub?.length) return;
				setSub(i);
				setSubSel(enabled(it.sub)[0] ?? -1);
			};
			if (e.key === "Escape") { if (sub != null) { setSub(null); setSubSel(-1); } else close(); }
			else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
				const downKey = e.key === "ArrowDown";
				if (sub != null && subLive.length) setSubSel(step(subLive, subSel, downKey));
				else if (live.length) setSel(step(live, sel, downKey));
			} else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && sub != null && swatchAt(subItems, subSel) && swatchAt(subItems, subSel + (e.key === "ArrowRight" ? 1 : -1))) {
				// 색 칸 격자 안에서는 좌우 방향키가 옆 칸으로 간다 — 첫 칸에서 ← 면 아래 줄처럼 하위 메뉴를 닫는다
				setSubSel(subSel + (e.key === "ArrowRight" ? 1 : -1));
			} else if (e.key === "ArrowRight" && sel >= 0 && sub == null) openSub(sel);
			else if (e.key === "ArrowLeft" && sub != null) { setSub(null); setSubSel(-1); }
			else if (e.key === "Enter" && sub != null && subItems && subSel >= 0) {
				const it = subItems[subSel];
				close();
				if (it && it !== "-") it.run?.();
			} else if (e.key === "Enter" && sel >= 0) {
				const it = list[sel];
				if (it && it !== "-" && it.sub?.length) openSub(sel);
				else { close(); if (it && it !== "-") it.run?.(); }
			} else return;
			// 메뉴가 떠 있는 동안의 방향키 · Enter 가 쪽 넘김 · 보내기로 새지 않게
			e.preventDefault();
			e.stopPropagation();
		};
		// 슬라이드 창을 누르면 창 포커스가 iframe 으로 가서 blur 가 온다 — 그때도 닫는다
		addEventListener("pointerdown", down, true);
		addEventListener("keydown", key, true);
		addEventListener("blur", close);
		addEventListener("resize", close);
		const wheel = (e: WheelEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
		addEventListener("wheel", wheel, true);
		// 슬라이드 창(iframe) 위의 휠은 앱 창에 wheel 이 오지 않고 rt.js 가 메시지로만 넘긴다 — 그것도 닫는다.
		// 2026.12.03 : 안 그러면 메뉴가 뜬 채로 쪽이 넘어가거나 확대한 무대가 굴러갔다
		const msg = (e: MessageEvent) => { if (e.data?.__deck && e.data.t === "wheel") close(); };
		addEventListener("message", msg);
		return () => {
			removeEventListener("pointerdown", down, true);
			removeEventListener("keydown", key, true);
			removeEventListener("blur", close);
			removeEventListener("resize", close);
			removeEventListener("wheel", wheel, true);
			removeEventListener("message", msg);
		};
	}, [at, items, sel, sub, subSel]);

	if (!at) return null;
	const pick = (it: Exclude<MenuItem, "-"> | undefined, i: number) => {
		if (!it) return;
		if (it.sub?.length) { setSub(i); setSel(i); setSubSel(enabled(it.sub)[0] ?? -1); return; }
		setSub(null);
		close();
		it.run?.();
	};
	return (
		<div className="ctx-host" ref={ref} style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()}>
			<div className="ctxmenu" role="menu">
				{/* 마우스로 연 하위 메뉴는 아무 줄도 밝히지 않는다 — 색 칸 격자에서는 밝힌 첫 칸이 지금 고른 색처럼 보였다 (2026.12.03).
				    ↓ 를 누르면 첫 줄부터 간다 (step). 키보드로 연 것(→ · Enter)은 그대로 첫 줄을 밝힌다 */}
				<MenuRows items={list} sel={sel} onSel={(i) => { setSel(i); const it = list[i]; if (it && it !== "-" && it.sub?.length) { if (sub !== i) setSubSel(-1); setSub(i); } else setSub(null); }} onPick={pick} />
			</div>
			{subItems && (
				<div className="ctxmenu fly" role="menu" ref={flyRef} style={{ left: fly.x, top: fly.y }}>
					<MenuRows items={subItems} sel={subSel} onSel={setSubSel} onPick={(it) => { if (!it || it.sub?.length) return; setSub(null); close(); it.run?.(); }} />
				</div>
			)}
		</div>
	);
}

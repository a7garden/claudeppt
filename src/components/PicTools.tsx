// 그림 서식의 배경 제거 · 꾸밈 효과 — 원본 그림에서 새 PNG 를 만들어 assets/ 에 두고 쪽의 그림을 그것으로 바꾼다 (2026.12.02).
// 픽셀 셈은 picEffects.ts, 쪽에 되쓰기는 rt.js picFile (src · data-pic-orig · data-pic-bg · data-pic-fx).
// 고칠 때마다 원본(data-pic-orig)에서 다시 만든다 — 효과 위에 효과가 쌓이지 않고, 「그림 원래대로」가 원본으로 돌아간다.
// 원본이 data: 그림이면 먼저 assets/ 에 파일로 둔다 — 쪽 HTML 에 같은 그림이 두 벌 들어가지 않게
//
// 목차
//   picFile          배경 제거 값 · 효과를 바꿔 새 그림을 만들고 쪽에 넣는다 (값이 둘 다 없으면 원본으로)
//   usePicBg         배경 제거 창 열기 · 닫기
//   BgRemoveDialog   배경 제거 창 — 미리 보기(지울 곳 분홍) · 허용 오차 · 보관할/제거할 영역 표시 붓 · 모든 변경 내용 삭제 · 변경 내용 유지
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { api, deckUrl } from "../lib/api";
import { tell } from "../lib/frames";
import { tNow, useT } from "../lib/i18n";
import { type Artistic, type BgMark, type BgOpts, BG_DEFAULT, artistic, backgroundMask, bgParse, bgText, hash36, picFileName, type Px, removeBackground } from "../lib/picEffects";
import { useDeck } from "../lib/store";
import type { SelInfo } from "./Ribbon";

type Pic = NonNullable<SelInfo["pic"]>;

/** 만들 그림의 긴 변 한도 — 2026.12.02 : 1200만 화소 사진에서 효과 셈이 몇 초씩 걸렸다. 쪽에 쓰기에 3000px 이면 넉넉하다 */
const MAX_SIDE = 3000;
/** 배경 제거 창의 미리 보기 크기 — 붓질마다 다시 세므로 작게 */
const PREVIEW_SIDE = 560;

/** 쪽 파일에서 본 그림 주소 → 프레젠테이션 안 경로 (slides/a.html 에서 ../assets/x.png → assets/x.png) */
const relOf = (src: string, slideFile: string) => decodeURIComponent(new URL(src, `http://deck/${slideFile}`).pathname.slice(1));
const srcOf = (rel: string) => "../" + rel.split("/").map(encodeURIComponent).join("/");

/** 그림 픽셀 읽기 — 긴 변이 max 를 넘으면 줄인다 */
async function pixels(blob: Blob, max: number): Promise<Px> {
	const bmp = await createImageBitmap(blob);
	const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
	const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
	const cv = document.createElement("canvas");
	cv.width = w; cv.height = h;
	const g = cv.getContext("2d", { willReadFrequently: true })!;
	g.drawImage(bmp, 0, 0, w, h);
	bmp.close();
	return g.getImageData(0, 0, w, h);
}

/** 원본 그림 — 쪽에 쓸 주소와 바이트. data: 원본은 assets/ 에 파일로 옮긴 주소를 돌려준다 */
async function original(pic: Pic): Promise<{ orig: string; blob: Blob }> {
	const st = useDeck.getState();
	const file = st.deck?.slides[st.current]?.file;
	if (!file) throw new Error("no slide");
	const orig = pic.orig || pic.src;
	if (orig.startsWith("data:")) {
		const blob = await (await fetch(orig)).blob();
		const rel = `assets/picture-${hash36(orig)}.${blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1] || "png"}`;
		await api.writeBytes(st.dir, rel, new Uint8Array(await blob.arrayBuffer()));
		return { orig: srcOf(rel), blob };
	}
	const r = await fetch(deckUrl(st.id, relOf(orig, file)));
	if (!r.ok) throw new Error(`${orig} (${r.status})`);
	return { orig, blob: await r.blob() };
}

/**
 * 배경 제거 값 · 꾸밈 효과를 바꾼다. 넘기지 않은 쪽은 지금 값 그대로. 둘 다 없으면 원본 그림으로 돌린다.
 * 같은 원본 · 같은 값이면 파일 이름이 같아(picFileName) 이미 있는 파일을 그대로 쓴다
 */
export async function picFile(win: Window | null, pic: Pic, next: { fx?: Artistic | null; bg?: BgOpts | null }) {
	const st = useDeck.getState();
	const fx = next.fx !== undefined ? next.fx : (pic.art as Artistic | null);
	const bg = next.bg !== undefined ? next.bg : bgParse(pic.bg);
	if (!fx && !bg) {
		if (pic.orig) tell(win, { t: "cmd", cmd: "picFile", v: { src: pic.orig } });
		return;
	}
	try {
		const { orig, blob } = await original(pic);
		const bgStr = bg ? bgText(bg) : null;
		const rel = picFileName(orig, fx, bgStr);
		if (!(await api.exists(st.dir, rel).catch(() => false))) {
			st.notify(tNow("picMaking"), "ok");
			let px = await pixels(blob, MAX_SIDE);
			if (bg) px = removeBackground(px, bg);
			if (fx) px = artistic(px, fx);
			const cv = document.createElement("canvas");
			cv.width = px.width; cv.height = px.height;
			cv.getContext("2d")!.putImageData(new ImageData(px.data as ImageDataArray, px.width, px.height), 0, 0);
			const png = await new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
			await api.writeBytes(st.dir, rel, new Uint8Array(await png.arrayBuffer()));
		}
		tell(win, { t: "cmd", cmd: "picFile", v: { src: srcOf(rel), orig, fx, bg: bgStr } });
	} catch (e) {
		st.notify(`${tNow("picFailed")} · ${String(e)}`, "err");
	}
}

// ── 배경 제거 창 ──────────────────────────────────────────────────────────
// PowerPoint 는 「배경 제거」 탭을 세우고 쪽 위 그림에서 바로 고친다. 여기서는 쪽 창(iframe) 밖에서 픽셀을 다뤄야 해서 창 하나에 같은 단추를 둔다:
// 보관할 영역 표시 · 제거할 영역 표시 · 모든 변경 내용 삭제 · 변경 내용 유지. PowerPoint 에 없는 허용 오차는 지우는 색 범위다

export const usePicBg = create<{ pic: Pic | null; show: (pic: Pic) => void; close: () => void }>()((set) => ({
	pic: null,
	show: (pic) => set({ pic }),
	close: () => set({ pic: null }),
}));

export function BgRemoveDialog({ win }: { win: React.MutableRefObject<Window | null> }) {
	const t = useT();
	const { pic, close } = usePicBg();
	const [px, setPx] = useState<Px | null>(null);
	const [err, setErr] = useState("");
	const [opts, setOpts] = useState<BgOpts>(BG_DEFAULT);
	const [brush, setBrush] = useState<"keep" | "remove">("keep");
	const [size, setSize] = useState(3);
	const cv = useRef<HTMLCanvasElement>(null);
	const stroke = useRef<BgMark | null>(null);
	const [busy, setBusy] = useState(false);

	// 열 때 원본을 작게 읽고, 지난 배경 제거 값(붓 자국 · 허용 오차)을 되살린다
	useEffect(() => {
		setPx(null); setErr("");
		if (!pic) return;
		setOpts(bgParse(pic.bg) ?? BG_DEFAULT);
		let alive = true;
		original(pic).then(({ blob }) => pixels(blob, PREVIEW_SIDE)).then((p) => { if (alive) setPx(p); }).catch((e) => alive && setErr(String(e)));
		return () => { alive = false; };
	}, [pic]);

	// 미리 보기 — 지울 곳을 분홍으로 덮고(PowerPoint 와 같은 색) 붓 자국을 초록(보관) · 빨강(제거) 선으로
	useEffect(() => {
		const c = cv.current;
		if (!c || !px) return;
		c.width = px.width; c.height = px.height;
		const g = c.getContext("2d")!;
		const mask = backgroundMask(px, opts);
		const out = new Uint8ClampedArray(px.data);
		for (let i = 0; i < mask.length; i++) if (mask[i]) { out[i * 4] = (out[i * 4] * 0.35 + 200 * 0.65) | 0; out[i * 4 + 1] = (out[i * 4 + 1] * 0.35) | 0; out[i * 4 + 2] = (out[i * 4 + 2] * 0.35 + 200 * 0.65) | 0; out[i * 4 + 3] = 255; }
		g.putImageData(new ImageData(out, px.width, px.height), 0, 0);
		const s = Math.max(px.width, px.height);
		for (const m of opts.marks) {
			g.strokeStyle = m.keep ? "rgba(40, 170, 80, 0.85)" : "rgba(220, 40, 40, 0.85)";
			g.lineWidth = Math.max(2, m.r * s * 2);
			g.lineCap = g.lineJoin = "round";
			g.beginPath();
			for (let i = 0; i + 1 < m.pts.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, m.pts[i] * px.width, m.pts[i + 1] * px.height);
			if (m.pts.length === 2) g.lineTo(m.pts[0] * px.width + 0.1, m.pts[1] * px.height);
			g.stroke();
		}
	}, [px, opts]);

	if (!pic) return null;
	const at = (e: React.PointerEvent) => {
		const r = cv.current!.getBoundingClientRect();
		return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
	};
	const down = (e: React.PointerEvent) => {
		if (!px) return;
		(e.target as Element).setPointerCapture(e.pointerId);
		stroke.current = { keep: brush === "keep", r: size / 200, pts: at(e) };
		setOpts((o) => ({ ...o, marks: [...o.marks, stroke.current!] }));
	};
	const move = (e: React.PointerEvent) => {
		const m = stroke.current;
		if (!m) return;
		const [x, y] = at(e);
		// 붓 반지름의 반보다 가까운 점은 버린다 — 자국 값(data-pic-bg)이 쓸데없이 길어지지 않게
		if (Math.hypot(x - m.pts[m.pts.length - 2], y - m.pts[m.pts.length - 1]) < m.r / 2) return;
		const next = { ...m, pts: [...m.pts, x, y] };
		stroke.current = next;
		setOpts((o) => ({ ...o, marks: [...o.marks.slice(0, -1), next] }));
	};
	const up = () => { stroke.current = null; };
	const apply = async () => {
		setBusy(true);
		await picFile(win.current, pic, { bg: opts });
		setBusy(false);
		close();
	};
	return (
		<div className="eq-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
			<div className="eq-box bg-box" role="dialog" aria-label={t("rbRemoveBg")}
				onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "Enter" && !busy) void apply(); }}>
				<h3>{t("rbRemoveBg")}</h3>
				<div className="bg-tools">
					<button className={brush === "keep" ? "on" : ""} aria-pressed={brush === "keep"} onClick={() => setBrush("keep")}><span className="bg-dot keep">+</span>{t("bgKeep")}</button>
					<button className={brush === "remove" ? "on" : ""} aria-pressed={brush === "remove"} onClick={() => setBrush("remove")}><span className="bg-dot rm">−</span>{t("bgRemove")}</button>
					<button onClick={() => setOpts({ ...BG_DEFAULT })}>{t("bgDiscard")}</button>
				</div>
				<div className="bg-sliders">
					<label>{t("bgTol")}<input type="range" min={0} max={100} value={opts.tol} onChange={(e) => setOpts((o) => ({ ...o, tol: +e.target.value }))} /><span className="mono">{opts.tol}</span></label>
					<label>{t("bgBrush")}<input type="range" min={1} max={10} value={size} onChange={(e) => setSize(+e.target.value)} /></label>
				</div>
				<div className="bg-view">
					{err ? <span className="err">{err}</span> : !px ? <span className="dim">…</span> : (
						<canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ aspectRatio: `${px.width} / ${px.height}` }} />
					)}
				</div>
				<p className="eq-lbl">{t("bgHint")}</p>
				<div className="acts">
					<button onClick={close}>{t("cancel")}</button>
					<button className="send" disabled={!px || busy} onClick={() => void apply()}>{t("bgApply")}</button>
				</div>
			</div>
		</div>
	);
}

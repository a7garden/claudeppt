// PDF 로 내보내기의 두 번째 길 — 이 PC 에 PowerPoint 가 없을 때 쪽마다 웹 그림(2배)을 한 장씩 담는다 (2026.12.01).
// 첫 길은 내보낸 PPTX 를 PowerPoint 가 PDF 로 저장하는 것이다(pptsnap.rs ppt_pdf) — 글자를 고르고 찾을 수 있다. 이 길은 모양은 웹과 같지만 글자가 그림이다.
//
// 목차
//   imagePdf    JPEG 쪽 그림들 → PDF 바이트. 라이브러리 없이 쓴다 — 그림만 담는 PDF 는 객체 다섯 갈래뿐이다
//   snapSlide   쪽 하나를 화면 밖 창에 그려 굽는다(rt.js snapshot) — PNG 데이터 주소. 인쇄(print.ts)도 쓴다
//   slidesPdf   덱의 쪽을 구워 JPEG 로 바꿔 imagePdf 로. 숨긴 슬라이드는 뺀다 (PowerPoint 의 PDF 와 같다)
import { type Deck, slideSize } from "./deck";
import { ask, offscreen } from "./frames";

const enc = new TextEncoder();

/** 쪽마다 JPEG 하나를 쪽 크기(pt)에 꽉 차게. title 은 문서 속성 제목 */
/** pw · ph 는 쪽 크기(pt). 쪽마다 다르면 그 쪽의 pw · ph 를 쓴다 (2026.12.04 쪽마다 다른 크기) */
export function imagePdf(pages: { jpeg: Uint8Array; w: number; h: number; pw?: number; ph?: number }[], pw: number, ph: number, title = ""): Uint8Array {
	const parts: Uint8Array[] = [];
	const offsets: number[] = [];
	let size = 0;
	const put = (x: string | Uint8Array) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); size += b.length; };
	// 객체 번호: 1 문서 · 2 쪽 목록 · 3 문서 정보 · 쪽마다 (쪽 · 내용 · 그림) 셋
	const obj = (n: number, body: string | Uint8Array[], dict = "") => {
		offsets[n] = size;
		if (typeof body === "string") return put(`${n} 0 obj\n${body}\nendobj\n`);
		put(`${n} 0 obj\n${dict}\nstream\n`);
		for (const b of body) put(b);
		put("\nendstream\nendobj\n");
	};
	// 제목은 UTF-16BE 16진 글 — 한글 제목이 깨지지 않는다
	const hex = (s: string) => "<FEFF" + [...s].flatMap((c) => { const u = c.codePointAt(0)!; return u > 0xffff ? [0xd800 + ((u - 0x10000) >> 10), 0xdc00 + ((u - 0x10000) & 0x3ff)] : [u]; }).map((u) => u.toString(16).padStart(4, "0")).join("") + ">";
	const f = (v: number) => (Math.round(v * 100) / 100).toString();
	put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
	obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
	obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}] >>`);
	obj(3, `<< /Title ${hex(title)} /Producer (Decko) >>`);
	pages.forEach((pg, i) => {
		const n = 4 + i * 3;
		const W = pg.pw ?? pw, H = pg.ph ?? ph;
		obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
		const draw = enc.encode(`q ${f(W)} 0 0 ${f(H)} 0 0 cm /Im0 Do Q`);
		obj(n + 1, [draw], `<< /Length ${draw.length} >>`);
		obj(n + 2, [pg.jpeg], `<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpeg.length} >>`);
	});
	const xref = size;
	const count = 4 + pages.length * 3;
	put(`xref\n0 ${count}\n0000000000 65535 f \n` + offsets.slice(1, count).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join(""));
	put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
	const out = new Uint8Array(size);
	let at = 0;
	for (const b of parts) { out.set(b, at); at += b.length; }
	return out;
}

/** PNG 데이터 주소 → JPEG 바이트 · 크기. 흰 바탕에 그린다 — 투명한 곳이 JPEG 에서 검게 나오지 않게 */
async function toJpeg(png: string): Promise<{ jpeg: Uint8Array; w: number; h: number }> {
	const img = new Image();
	img.src = png;
	await img.decode();
	const c = document.createElement("canvas");
	c.width = img.naturalWidth;
	c.height = img.naturalHeight;
	const g = c.getContext("2d")!;
	g.fillStyle = "#fff";
	g.fillRect(0, 0, c.width, c.height);
	g.drawImage(img, 0, 0);
	const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("JPEG"))), "image/jpeg", 0.92));
	return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}

/** 쪽 하나를 scale 배로 굽는다 — PNG 데이터 주소 */
export async function snapSlide(deck: Deck, projectId: string, file: string, scale: number): Promise<string> {
	// 그 쪽의 크기로 (쪽마다 다른 크기 · 2026.12.04)
	const sz = slideSize(deck, deck.slides.find((s) => s.file === file));
	const { win, dispose } = await offscreen(projectId, file, sz.w, sz.h);
	try {
		const r: any = await ask(win, { t: "snapshot", scale }, 60000);
		if (r.error) throw new Error(`${file}: ${r.error}`);
		return r.data;
	} finally { dispose(); }
}

/** 덱 → 쪽 그림 PDF. 숨긴 슬라이드 · 자리만 받은 쪽(공유 덱에서 담당이 아닌 쪽)은 뺀다 */
export async function slidesPdf(deck: Deck, projectId: string, progress: (i: number, n: number) => void): Promise<Uint8Array> {
	const list = deck.slides.filter((s) => !s.skip && s.file);
	const pages: { jpeg: Uint8Array; w: number; h: number; pw: number; ph: number }[] = [];
	for (let i = 0; i < list.length; i++) {
		progress(i, list.length);
		const sz = slideSize(deck, list[i]);
		pages.push({ ...(await toJpeg(await snapSlide(deck, projectId, list[i].file, 2))), pw: sz.w * 0.75, ph: sz.h * 0.75 });
	}
	progress(list.length, list.length);
	return imagePdf(pages, deck.size.w * 0.75, deck.size.h * 0.75, deck.title);
}

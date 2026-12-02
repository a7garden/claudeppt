// PDF 에서 글자 뽑기 — 첨부한 PDF 를 「글자만」으로 보낼 때 (attach.ts pdfAsText · 2026.12.02).
// Claude 는 PDF 를 쪽마다 그림으로도 읽어, 글이 몇 줄뿐인 쪽도 그림 한 장 값의 토큰이 든다. 내용만 필요하면 글자만 보내는 편이 훨씬 싸다.
// pdf.js(pdfjs-dist)로 쪽마다 글 조각을 모은다. 첨부에서 「글자만」을 누를 때만 불러온다(동적 import) — 첫 화면 꾸러미에 실리지 않게.
// 그림으로만 된 PDF(스캔본 · 그림으로 내보낸 슬라이드)는 뽑을 글자가 없다 — 빈 글을 돌려주고 원본을 그대로 보내게 한다.
/** 쪽마다 글 조각을 잇는다. 같은 줄이 겹쳐 그려진 PDF(그림자 · 굵게 흉내)는 바로 앞 줄과 같은 줄을 한 번만 둔다 */
export function joinPage(items: { str: string; hasEOL?: boolean }[]): string {
	const lines = items.map((x) => x.str + (x.hasEOL ? "\n" : "")).join("").split("\n").map((l) => l.trimEnd());
	return lines.filter((l, i) => l.trim() && l !== lines[i - 1]).join("\n");
}

/** 글자가 이 수보다 적으면 그림으로 된 PDF 로 본다 — 쪽 번호 · 머리글 몇 자만 남은 스캔본을 글자만으로 보내면 내용이 빈다 */
const MIN_CHARS = 40;

/** PDF 의 글자 — 쪽마다 「--- n ---」 머리를 단다(Claude 가 몇 쪽인지 말할 수 있게). 글자가 거의 없으면 빈 글 */
export async function pdfText(data: Uint8Array): Promise<{ text: string; pages: number }> {
	// pdf.js 는 쓸 때 불러온다 — 글 잇기(joinPage)만 쓰는 시험이 pdf.js 를 싣지 않게
	const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
	GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
	const task = getDocument({ data });
	const doc = await task.promise;
	try {
		const out: string[] = [];
		for (let i = 1; i <= doc.numPages; i++) {
			const page = await doc.getPage(i);
			const c = await page.getTextContent();
			const s = joinPage(c.items.filter((x): x is { str: string; hasEOL: boolean } & typeof x => "str" in x));
			if (s) out.push(`--- ${i} ---\n${s}`);
			page.cleanup();
		}
		const text = out.join("\n\n");
		return { text: text.replace(/--- \d+ ---|\s/g, "").length < MIN_CHARS ? "" : text, pages: doc.numPages };
	} finally {
		await task.destroy();
	}
}

// 문서 파일에서 글자 뽑기 — Word · 엑셀 · PowerPoint · 한글(hwpx). Claude 의 Read 는 이 파일들을 열지 못해 첨부 때 글자만 .txt 로 옮겨 둔다 (attach.ts).
// 넷 다 zip 안의 XML 이라 jszip 으로 풀고 문단 · 칸의 글자만 모은다. 모양(글꼴 · 색 · 그림)은 버린다 — 발표 자료의 「내용」으로 쓰는 것이라 글이면 된다.
// 옛 이진 형식(.doc · .xls · .ppt · .hwp)은 풀 수 없어 받지 않는다. 그 파일은 새 형식으로 저장해 넣게 안내한다.
// 2026.11.30 : 처음 화면 주제 칸에 자료를 넣을 수 있게 하면서 만들었다. 회사 자료 대부분이 이 넷이다.
// 2026.11.30 : 줄바꿈을 잃던 것을 고쳤다 — PowerPoint 의 <a:br> 은 스스로 닫히지 않고 속에 <a:rPr/> 를 품는다 · 한글은 <hp:t> 안에 <hp:lineBreak/> 를 둔다.
//   전에는 「산림재난<줄바꿈>위험」이 「산림재난위험」으로 붙었다.
// 2026.11.30 : 리뷰에서 나온 네 가지를 고쳤다 — 문단 속성의 탭 위치(w:tabs · a:tabLst)를 탭 글자로 읽던 것, 한글 붙임 공백이 사라지던 것,
//   Word 글상자를 옛 판(mc:Fallback)까지 두 번 읽던 것, PowerPoint 쪽 순서 · 메모를 파일 번호로 짝짓던 것(presentation.xml 차례 · 쪽의 관계 파일로 찾는다).
// attach.ts 가 문서를 붙일 때만 불러온다(동적 import) — jszip 이 첫 화면 꾸러미에 실리지 않게. PPTX 가져오기 · 내보내기와 같은 방식이다.
import JSZip from "jszip";

const decode = (s: string) => s
	.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
	.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
	.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** 문단 태그(p)로 끊고 글자 태그(t)의 내용을 잇는다. ns:tab · ns:br 은 탭 · 줄바꿈으로. 빈 문단은 뺀다.
 *  <w:t/> 처럼 스스로 닫힌 글자 태그는 건너뛴다 — 그렇지 않으면 다음 </w:t> 까지 삼켜 문단이 엉킨다.
 *  문단 속성(pPr)은 먼저 걷는다 — 그 안의 탭 위치 정의(<w:tab w:pos=…/> · <a:tab pos=…/>)를 탭 글자로 읽으면 문단 앞에 탭이 붙는다.
 *  Word 글상자는 본판(mc:Choice)과 옛 판(mc:Fallback)에 같은 글을 두 번 담는다 — 옛 판은 걷는다 */
export function paragraphs(xml: string, ns: string): string[] {
	xml = xml.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, "")
		.replace(new RegExp(`<${ns}:pPr\\b[^>]*?(?:/>|>[\\s\\S]*?</${ns}:pPr>)`, "g"), "");
	const tok = new RegExp(`<${ns}:t(?:\\s[^>]*?)?(?<!/)>([\\s\\S]*?)</${ns}:t>|<${ns}:tab\\b[^>]*/>|<${ns}:br\\b[^>]*>`, "g");
	const out: string[] = [];
	for (const p of xml.split(`</${ns}:p>`)) {
		let s = "";
		for (const m of p.matchAll(tok)) {
			if (m[1] !== undefined) s += decode(m[1].replace(/<[^>]*:tab\b[^>]*\/>/g, "\t").replace(/<[^>]*:lineBreak\b[^>]*\/>/g, "\n").replace(/<[^>]*:(?:nbSpace|fwSpace)\b[^>]*\/>/g, " ").replace(/<[^>]+>/g, ""));
			else s += m[0].includes(":tab") ? "\t" : "\n";
		}
		if (s.trim()) out.push(s.trimEnd());
	}
	return out;
}

/** 같은 꼴 이름의 파일들(slide1 · slide2 … slide10)을 번호 순으로. 글자 순이면 10 이 2 앞에 온다 */
const numbered = (zip: JSZip, re: RegExp) => Object.keys(zip.files)
	.map((f) => ({ f, n: +(re.exec(f)?.[1] ?? NaN) }))
	.filter((x) => !isNaN(x.n))
	.sort((a, b) => a.n - b.n)
	.map((x) => x.f);

/** 관계 파일(_rels/x.xml.rels)의 Id → zip 안 경로와 종류. Target 은 그 파일이 있는 폴더 기준이고, / 로 시작하면 zip 뿌리 기준이다 */
async function relsOf(zip: JSZip, part: string): Promise<Map<string, { path: string; type: string }> | null> {
	const dir = part.slice(0, part.lastIndexOf("/") + 1);
	const f = zip.file(dir + "_rels/" + part.slice(dir.length) + ".rels");
	if (!f) return null;
	const out = new Map<string, { path: string; type: string }>();
	for (const m of (await f.async("string")).matchAll(/<Relationship\b[^>]*>/g)) {
		const id = /\bId="([^"]+)"/.exec(m[0])?.[1], target = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
		if (!id || !target || /\bTargetMode="External"/.test(m[0])) continue;
		const path: string[] = [];
		for (const seg of (target.startsWith("/") ? target.slice(1) : dir + target).split("/")) {
			if (seg === "..") path.pop();
			else if (seg && seg !== ".") path.push(seg);
		}
		out.set(id, { path: path.join("/"), type: /\bType="([^"]*)"/.exec(m[0])?.[1] || "" });
	}
	return out;
}

/** 쪽 파일들을 보이는 차례로 — presentation.xml 의 sldIdLst 가 차례다. 슬라이드 파일 번호는 만든 차례라 쪽을 옮기면 어긋난다.
 *  목록이 없으면(손으로 만든 파일) 파일 번호 순 */
async function slideOrder(zip: JSZip): Promise<string[]> {
	const pres = await zip.file("ppt/presentation.xml")?.async("string");
	const rels = await relsOf(zip, "ppt/presentation.xml");
	if (pres && rels) {
		const list = [...(/<p:sldIdLst\b[\s\S]*?<\/p:sldIdLst>/.exec(pres)?.[0] || "").matchAll(/<p:sldId\b[^>]*?\br:id="([^"]+)"/g)]
			.map((m) => rels.get(m[1])?.path).filter((f): f is string => !!f && !!zip.file(f));
		if (list.length) return list;
	}
	return numbered(zip, /^ppt\/slides\/slide(\d+)\.xml$/);
}

/** 쪽의 발표자 메모 파일 — 쪽의 관계 파일이 가리킨다. 메모 파일 번호는 쪽 번호와 무관하다(메모가 있는 쪽만 만든 차례로 생긴다).
 *  관계 파일이 아예 없을 때만 같은 번호 이름으로 찾는다 */
async function notesOf(zip: JSZip, slide: string): Promise<string | null> {
	const rels = await relsOf(zip, slide);
	const nf = rels ? [...rels.values()].find((r) => r.type.endsWith("/notesSlide"))?.path : slide.replace("slides/slide", "notesSlides/notesSlide");
	return nf && zip.file(nf) ? nf : null;
}

/** A1 의 열 글자 → 0 부터 세는 번호 (A=0 · Z=25 · AA=26) */
const colOf = (ref: string) => [...(/^[A-Z]+/.exec(ref)?.[0] || "A")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function xlsx(zip: JSZip): Promise<string> {
	const read = (f: string) => zip.file(f)?.async("string") ?? Promise.resolve("");
	const shared = [...(await read("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)]
		.map((m) => decode([...m[1].matchAll(/<t(?:\s[^>]*?)?(?<!\/)>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("")));
	// 시트 이름과 파일은 workbook.xml 의 r:id → 관계 파일로 잇는다. sheetN 의 번호는 시트 순서와 다를 수 있다
	const rels = new Map([...(await read("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\b[^>]*>/g)]
		.map((m) => [/Id="([^"]+)"/.exec(m[0])?.[1], /Target="([^"]+)"/.exec(m[0])?.[1]] as const));
	const sheets = [...(await read("xl/workbook.xml")).matchAll(/<sheet\b[^>]*>/g)].map((m) => ({
		name: decode(/name="([^"]*)"/.exec(m[0])?.[1] || ""),
		file: "xl/" + (rels.get(/r:id="([^"]+)"/.exec(m[0])?.[1]) || "").replace(/^\/?xl\//, "").replace(/^\//, ""),
	}));
	const parts: string[] = [];
	for (const sh of sheets) {
		const xml = await read(sh.file);
		const rows: string[] = [];
		for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
			const cells: string[] = [];
			// 2026.11.30 : 값 없는 칸(서식만 걸린 <c r="XFD7" s="3"/>)은 실제로 채우지 않고 너비(w)만 센다.
			//   전에는 그런 칸마다 그 열까지 빈 글을 넣어 줄마다 수천 번 늘렸다가 trimEnd 로 버렸다. 뒤에 값이 오면 그때 그 자리까지 채워 결과는 같다
			let w = 0;
			for (const c of (r[1] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
				const at = c[1], body = c[2] || "";
				const type = /\bt="([^"]+)"/.exec(at)?.[1];
				const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
				const val = type === "s" ? shared[+(v ?? -1)] ?? ""
					: type === "inlineStr" ? decode([...body.matchAll(/<t(?:\s[^>]*?)?(?<!\/)>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""))
					: decode(v ?? "");
				const col = colOf(/\br="([A-Z]+)/.exec(at)?.[1] || "");
				// 빈 칸을 건너뛴 셀은 그 자리까지 탭을 채운다 — 열이 밀리면 표를 잘못 읽는다
				const at0 = Math.max(w, col);
				w = at0 + 1;
				if (!val) continue;
				while (cells.length < at0) cells.push("");
				cells.push(val.replace(/[\t\r\n]+/g, " "));
			}
			if (cells.some((x) => x.trim())) rows.push(cells.join("\t").trimEnd());
		}
		if (rows.length) parts.push(`## ${sh.name}\n${rows.join("\n")}`);
	}
	return parts.join("\n\n");
}

/** 문서 파일의 글자. 글자를 하나도 찾지 못하면 빈 글을 돌려준다 (스캔본 · 그림만 있는 문서) */
export async function officeText(name: string, bytes: Uint8Array): Promise<string> {
	const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || "").toLowerCase();
	const zip = await JSZip.loadAsync(bytes);
	// 있어야 할 본문 파일이 없으면 빈 글 — 「글자를 찾지 못함」으로 알린다
	const read = (f: string) => zip.file(f)?.async("string") ?? Promise.resolve("");
	if (ext === "docx") return paragraphs(await read("word/document.xml"), "w").join("\n");
	if (ext === "pptx") {
		// 2026.11.30 : 쪽 · 메모 파일을 한 쪽씩 차례로 풀던 것을 한꺼번에 푼다 (차례는 slideOrder 그대로)
		const per = await Promise.all((await slideOrder(zip)).map(async (f) => {
			// 발표자 메모도 내용이다 — 쪽마다 따라 붙인다. 메모의 쪽 번호 자리표시(숫자만)는 뺀다
			const [x, nf] = await Promise.all([read(f), notesOf(zip, f)]);
			const notes = nf ? paragraphs(await read(nf), "a").filter((t) => !/^\d+$/.test(t.trim())) : [];
			return { ps: paragraphs(x, "a"), notes };
		}));
		const any = per.some((p) => p.ps.length || p.notes.length);
		const out = per.map(({ ps, notes }, i) => `## 슬라이드 ${i + 1}\n${ps.join("\n")}${notes.length ? "\n[메모] " + notes.join("\n") : ""}`);
		return any ? out.join("\n\n") : "";
	}
	if (ext === "xlsx") return xlsx(zip);
	if (ext === "hwpx") {
		const out: string[] = [];
		for (const f of numbered(zip, /^Contents\/section(\d+)\.xml$/)) out.push(...paragraphs(await read(f), "hp"));
		return out.join("\n");
	}
	throw new Error(`unsupported: ${name}`);
}

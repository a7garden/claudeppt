// 템플릿 파일 — 템플릿 한 벌을 PC 사이 · 팀원 사이에 주고받는 꼴과, 파일에서 템플릿을 들이는 길.
//
//   decko-template/1 (.deckot)   JSON 한 파일. { format, template } — template 은 settings.Template 에서 id 를 뺀 것
//   들이기                          .deckot · .json 은 그대로 읽고, .pptx · .potx 는 슬라이드 마스터에서 뽑는다 (importPptx.pptxTemplate)
//
// 들인 템플릿은 설정(settings.json)의 템플릿 목록에 더한다. 같은 이름이 있으면 뒤에 번호를 붙인다 — 덮어쓰면 그 템플릿으로 만든 덱의 스타일이 바뀐다.
// 끌어 놓기(DropZone) · 「설정 › 템플릿」의 단추가 같이 쓴다.
import { api, join } from "./api";
import { asNew } from "./legacy";
import { tNow } from "./i18n";
import { normalizeTemplate, type Template, templateId, useSettings } from "./settings";

export const TEMPLATE_FORMAT = "decko-template/1";
export const TEMPLATE_EXT = "deckot";

export function templateJson(t: Template) {
	// 원본 그대로(original)는 이 PC 의 앱 데이터 폴더를 가리킨다 — 다른 PC 에서는 없는 파일이라 템플릿 파일에는 넣지 않는다
	const { id: _id, original: _o, ...rest } = t;
	return JSON.stringify({ format: TEMPLATE_FORMAT, template: rest }, null, 2) + "\n";
}

function parseTemplate(text: string): Template {
	let v: any;
	try { v = JSON.parse(text); } catch { throw new Error(tNow("tplBadFile")); }
	const body = v?.format === TEMPLATE_FORMAT ? v.template : v?.template ?? v;
	if (!body || typeof body !== "object" || typeof body.name !== "string") throw new Error(tNow("tplBadFile"));
	return normalizeTemplate(body);
}

/** 이름이 겹치지 않게 — 「회사 양식」이 있으면 「회사 양식 2」 */
export function freeName(name: string) {
	const used = new Set(useSettings.getState().s.templates.map((x) => x.name));
	const base = name.trim() || tNow("untitled");
	let n = base, i = 2;
	while (used.has(n)) n = `${base} ${i++}`;
	return n;
}

/** 파일 하나를 템플릿으로 들여 설정에 더한다. 더한 템플릿을 돌려준다.
 *  PPTX 는 원본 그대로: 앱 데이터 폴더에 복사해 두고, 이 템플릿으로 새로 만들면 원본 쪽들을 그대로 가져온다 (deck.ts createDeck · 사용자 · 2026.12.03).
 *  색 · 글꼴만 뽑던 때는 원본 배치가 남지 않아 템플릿으로 쓸 데가 없었다. 쪽이 하나도 없는 PPTX(마스터만 있는 것) · POTX 는 전처럼 색 · 글꼴만 */
export async function addTemplateFromPath(path: string): Promise<Template> {
	const file = path.split(/[\\/]/).pop() || path;
	const name = asNew(file).replace(/\.(deckot|json|potx|pptx)$/i, "");
	let t: Template;
	let slides = false;
	if (/\.(pptx|potx)$/i.test(path)) {
		const bytes = new Uint8Array(await api.absReadBytes(path));
		// 압축 파일의 이름은 풀지 않아도 읽힌다 — 쪽 파일이 있는지만 본다
		slides = /\.pptx$/i.test(path) && new TextDecoder("latin1").decode(bytes).includes("ppt/slides/slide");
		const { pptxTemplate } = await import("./importPptx");
		t = await pptxTemplate(bytes, name, useSettings.getState().s.lang);
	} else {
		t = parseTemplate(new TextDecoder().decode(await api.absReadBytes(path)));
		t.from = t.from || file;
	}
	t = { ...t, id: templateId(), name: freeName(t.name || name) };
	// 원본을 장표 폴더(templates/<id>)로 한 번 풀어 둔다 — 목록 · 고르기 창의 썸네일이 원본 첫 쪽을 그리고(TplPick OrigThumb),
	// 원본 파일은 그 안 source/original.pptx 에 남아 새로 만들 때 다시 들인다 (deck.ts createDeck)
	if (slides) {
		const bytes = new Uint8Array(await api.absReadBytes(path));
		const dir = join((await api.paths()).data, "templates", t.id);
		const { importPptx } = await import("./importPptx");
		const { deck } = await importPptx(bytes, path, dir, t.name, useSettings.getState().s, () => {});
		t.original = `templates/${t.id}/source/original.pptx`;
		// 원본 쪽 크기를 템플릿 크기로 둔다 (2026.12.04). 4:3 · A4 원본도 16:9 로 여겨 와이드스크린에서만 보였고,
		// 글자 위계(이미 1280 폭 px)를 16:9 높이 기준으로 한 번 더 키워 Claude 에게 말했다 (fitTemplate)
		if (deck.size.w !== 1280 || deck.size.h !== 720) t.size = { w: deck.size.w, h: deck.size.h };
	}
	useSettings.getState().set((x) => ({ ...x, templates: [...x.templates, t] }));
	return t;
}

/** 샘플 템플릿(presets.ts)을 설정에 들인다 — id 를 그대로 둬서 이미 들였으면 그것을 돌려준다(두 벌이 되지 않게) */
/** 샘플을 내 템플릿으로 복사한다. 2026.12.03 : 새 id(샘플 id-꼬리)로 — 샘플은 샘플 줄에 그대로 남고, 같은 샘플을 여러 번 들일 수 있다 */
export function addPreset(p: Template): Template {
	const t = { ...normalizeTemplate(p), id: `${p.id}-${templateId().slice(1)}`, name: freeName(p.name) };
	useSettings.getState().set((x) => ({ ...x, templates: [...x.templates, t] }));
	return t;
}

export async function saveTemplateFile(t: Template, path: string) {
	await api.absWriteBytes(path, new TextEncoder().encode(templateJson(t)));
}

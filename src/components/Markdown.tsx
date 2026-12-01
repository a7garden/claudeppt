// 대화 답을 마크다운으로 그린다 (해석은 lib/md.ts). HTML 문자열을 넣지 않고 React 요소로만 그린다.
// 도는 중이면 caret 을 마지막 글 끝에 붙인다. 블록 뒤에 붙이면(::after) 목록 · 코드 아래 줄로 떨어져 쓰는 자리가 안 보인다.
import { Fragment, memo, useMemo, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { parseInline, parseMd, type Block, type Inline } from "../lib/md";
import { useT } from "../lib/i18n";
import { copyText } from "./ContextMenu";

export const Markdown = memo(function Markdown({ text, caret }: { text: string; caret?: boolean }) {
	const blocks = useMemo(() => parseMd(text), [text]);
	const tail = caret ? <span className="md-caret" aria-hidden /> : null;
	return <div className="md">{renderBlocks(blocks, tail)}{!blocks.length && tail}</div>;
});

function renderBlocks(blocks: Block[], tail: ReactNode): ReactNode[] {
	return blocks.map((b, k) => <BlockView key={k} b={b} tail={k === blocks.length - 1 ? tail : null} />);
}

function BlockView({ b, tail }: { b: Block; tail: ReactNode }) {
	switch (b.t) {
		case "h": {
			const H = `h${Math.min(b.level + 2, 6)}` as "h3";
			return <H className={"md-h md-h" + b.level}><Inlines text={b.text} />{tail}</H>;
		}
		case "p": return <p><Inlines text={b.text} />{tail}</p>;
		case "code": return <CodeBlock lang={b.lang} text={b.text} tail={tail} />;
		case "quote": return <blockquote>{renderBlocks(b.c, tail)}</blockquote>;
		case "hr": return <><hr />{tail}</>;
		case "list": {
			const items = b.items.map((it, k) => (
				<li key={k} className={it.task != null ? "task" : undefined}>
					{it.task != null && <input type="checkbox" checked={it.task} readOnly tabIndex={-1} />}
					{renderBlocks(it.c, k === b.items.length - 1 ? tail : null)}
				</li>
			));
			return b.ordered ? <ol start={b.start === 1 ? undefined : b.start}>{items}</ol> : <ul>{items}</ul>;
		}
		case "table": return (
			<>
				<div className="md-table">
					<table>
						<thead><tr>{b.head.map((c, k) => <th key={k} style={b.align[k] ? { textAlign: b.align[k] } : undefined}><Inlines text={c} /></th>)}</tr></thead>
						<tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} style={b.align[k] ? { textAlign: b.align[k] } : undefined}><Inlines text={c} /></td>)}</tr>)}</tbody>
					</table>
				</div>
				{tail}
			</>
		);
	}
}

/** 코드 울타리. 마우스를 올리면 복사 단추가 보인다 (답 전체 복사는 턴 우클릭 메뉴에 있다) */
function CodeBlock({ lang, text, tail }: { lang: string; text: string; tail: ReactNode }) {
	const t = useT();
	return (
		<div className="md-code">
			{lang && <span className="lang">{lang}</span>}
			<button className="copy" onClick={() => copyText(text)} title={t("copy")}>{t("copy")}</button>
			<pre><code>{text}{tail}</code></pre>
		</div>
	);
}

const Inlines = memo(function Inlines({ text }: { text: string }) {
	const nodes = useMemo(() => parseInline(text), [text]);
	return <>{renderInline(nodes)}</>;
});

function renderInline(nodes: Inline[]): ReactNode[] {
	return nodes.map((n, k) => {
		switch (n.t) {
			case "text": return <Fragment key={k}>{n.v}</Fragment>;
			case "br": return <br key={k} />;
			case "code": return <code key={k}>{n.v}</code>;
			case "strong": return <strong key={k}>{renderInline(n.c)}</strong>;
			case "em": return <em key={k}>{renderInline(n.c)}</em>;
			case "del": return <del key={k}>{renderInline(n.c)}</del>;
			case "link": return <a key={k} href={n.href} title={n.href} onClick={(e) => { e.preventDefault(); open(n.href); }}>{renderInline(n.c)}</a>;
		}
	});
}

/** 앱 창 안에서 따라가면 앱 화면이 그 쪽으로 바뀐다. 기본 브라우저로 연다 (팀원 브라우저 화면이면 새 탭) */
function open(href: string) {
	openUrl(href).catch(() => window.open(href, "_blank", "noopener"));
}

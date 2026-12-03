# Decko 추가 기능 만들기

추가 기능(확장)은 Decko 에 없는 기능을 사용자가 직접 붙이는 꾸러미입니다. 리본의 「추가 기능」 탭에 단추로 섭니다.
누구나 만들 수 있습니다. 코드를 몰라도 「추가 기능 › 만들기」에서 바라는 기능을 적으면 앱 안 Claude 가 만들어 줍니다.

이 문서는 사람과 Claude 가 함께 읽는 정본입니다. 앱 안 Claude 가 추가 기능을 만들 때 이 문서를 그대로 지침으로 받습니다.

## 꾸러미 꼴 (`decko-extension/1`)

```
<id>/
  manifest.json   이름 · 판 · 권한 · 명령 (반드시 있어야 함)
  main.js         명령의 코드 (코드가 있는 명령이 하나라도 있을 때). 한 파일로 쓴다. import · require 는 되지 않는다
  README.md       (선택) 무엇을 하는지 · 쓰는 법
  data/           이 PC 에서 그 추가 기능이 남긴 값 (decko.storage). 꾸러미로 내보낼 때 빠진다
```

깔린 꾸러미는 `%APPDATA%\com.seesun.decko\extensions\<id>\` 에 있습니다. 주고받을 때는 폴더를 zip 으로 묶은 `.deckox` 파일을 씁니다.
`.deckox` 를 창에 끌어 놓거나 「추가 기능 › 가져오기」로 열면, 요청하는 권한을 보여 주고 승인을 받은 뒤 깝니다.

### manifest.json

```json
{
  "format": "decko-extension/1",
  "id": "slide-numbers",
  "name": "슬라이드 번호",
  "version": "1.0.0",
  "description": "모든 슬라이드 오른쪽 아래에 번호를 넣습니다",
  "author": "홍길동",
  "permissions": ["deck.read", "deck.write"],
  "network": [],
  "commands": [
    { "id": "add", "title": "번호 넣기", "description": "모든 슬라이드에 번호를 넣습니다", "icon": "M3 13h10M5 3v7M9 6h3v4" },
    { "id": "summary", "title": "요약 슬라이드", "prompt": "지금까지의 내용을 한 장으로 요약한 슬라이드를 맨 끝에 더해 주세요." }
  ]
}
```

| 칸 | 뜻 |
| - | - |
| `format` | 늘 `decko-extension/1` |
| `id` | 영문 소문자 · 숫자 · `.` `_` `-` 2~64자. 폴더 이름이 된다. 다른 추가 기능과 겹치지 않게 짓는다 (`회사.기능` 꼴 권장) |
| `name` · `version` · `description` · `author` | 화면에 보인다. `version` 은 `1.0.0` 꼴 |
| `permissions` | 아래 「권한」. 쓰지 않는 권한은 넣지 않는다 |
| `network` | 코드가 `fetch` 로 부를 주소의 출처 목록. `https://` 만, 경로 없이 (`https://api.example.com`). 비우면 바깥에 연결하지 못한다 |
| `main` | 코드 파일 이름. 없으면 `main.js` |
| `commands` | 리본에 설 단추. `id` 는 영문 · 숫자 · `-`, `title` 은 단추 이름(짧게), `description` 은 마우스를 올리면 보이는 설명 |
| `commands[].icon` | (선택) 16×16 SVG 경로 `d` 한 줄. 선으로 그린다(채우지 않음) |
| `commands[].prompt` | 이 칸이 있으면 코드 없이 그 글을 앱 안 Claude 에게 요청으로 보낸다. `{slide}` 는 지금 슬라이드 번호(`@3`)로 바뀐다. `claude` 권한이 있어야 한다 |

### 권한

| 권한 | 할 수 있는 것 |
| - | - |
| (없음) | 알림 · 입력 창 · 사용자가 고른 파일 열기와 저장 · 이 추가 기능의 저장 값 |
| `deck.read` | 열린 덱의 목차 · 슬라이드 HTML · 테마 · 발표자 메모 읽기 |
| `deck.write` | 슬라이드 고치기 · 더하기 · 삭제 · 테마 · 발표자 메모 · 그림 넣기 |
| `claude` | 앱 안 Claude 에게 요청 보내기 (사용자의 Claude 사용량을 쓴다) |
| `network` 칸 | 적은 출처에만 `fetch` |

## 코드가 도는 곳

`main.js` 는 앱과 떨어진 격리 공간(작업자 · Web Worker)에서 돕니다. 화면(DOM) · `window` · `document` · `DOMParser` 가 없습니다.
앱과는 전역 `decko` 객체로만 말합니다. 모든 `decko` 함수는 Promise 를 돌려주므로 `await` 합니다.
명령 하나를 누를 때마다 새 공간이 뜨고, 명령이 끝나면(돌려준 Promise 가 풀리면) 닫힙니다. 전역 변수는 다음 실행에 남지 않습니다: 남길 값은 `decko.storage` 에 둡니다.

```js
decko.command("add", async () => {
  const deck = await decko.deck.info();
  for (const s of deck.slides) {
    await decko.slides.update(s.id, [
      { selector: ".x-slide-no", remove: true, all: true },
      { selector: ".slide", append: `<div class="x-slide-no" style="position:absolute; right:40px; bottom:24px; font-size:14px; color:var(--muted)">${s.no}</div>` },
    ]);
  }
  await decko.ui.notify(`${deck.slides.length}장에 번호를 넣었습니다`);
});
```

- 명령은 `decko.command(id, 함수)` 로 등록한다. `id` 는 manifest 의 `commands[].id` 와 같아야 한다.
- 명령 한 번이 슬라이드를 여러 장 고쳐도 변경 기록에는 「추가 기능 · <이름> · <명령>」 변경 하나로 남는다. 사용자는 Ctrl+Z 로 한 장씩, 변경 기록으로 통째로 되돌린다.
- 오류를 던지면 그 글이 알림으로 보인다. 사용자가 할 수 있는 말로 던진다 (`throw new Error("표를 고른 슬라이드가 없습니다")`).
- 오래 걸리는 일은 `decko.ui.progress("3/10")` 로 진행을 알린다. 사용자는 오른쪽 아래 진행 막대에서 멈출 수 있다.

## `decko` API

### 덱 (`deck.read` · `deck.write`)

| 함수 | 돌려주는 것 · 하는 일 |
| - | - |
| `decko.deck.info()` | `{ title, width, height, current, slides: [{ id, no, layout, notes, hidden }] }`. `current` 는 지금 보는 슬라이드의 차례(0부터), `no` 는 1부터 |
| `decko.slides.read(id)` | 슬라이드 HTML 파일 글 전체 |
| `decko.slides.select(id, selector)` | 슬라이드 안에서 CSS 선택자에 맞는 요소들 `[{ tag, text, html, attrs }]` |
| `decko.slides.update(id, changes)` | 선택자로 고르고 고친다 (아래). 맞은 요소 수를 돌려준다 |
| `decko.slides.write(id, html)` | 슬라이드 HTML 파일을 통째로 바꾼다 (`deck.write`) |
| `decko.slides.add(html, { after })` | 새 슬라이드. `html` 은 `<section class="slide">…</section>` 조각이나 문서 전체. `after` 는 그 뒤에 넣을 슬라이드 id (없으면 지금 슬라이드 뒤). 새 id 를 돌려준다 |
| `decko.slides.remove(id)` | 슬라이드를 목록에서 뺀다. 마지막 한 장은 빼지 않는다 |
| `decko.theme.read()` · `decko.theme.write(css)` | 모든 슬라이드가 함께 쓰는 `theme.css` |
| `decko.notes.write(id, text)` | 발표자 메모 (PPTX 의 슬라이드 노트가 된다) |
| `decko.assets.add(name, bytes)` | 그림 · 파일을 덱의 `assets/` 에 넣고 슬라이드에서 쓸 경로(`../assets/…`)를 돌려준다. `bytes` 는 `Uint8Array` |

`update` 의 `changes` 는 차례대로 적용합니다. 한 항목:

```js
{
  selector: ".slide h1",   // 슬라이드 문서 안에서 찾는다
  all: true,               // 맞는 것 모두 (없으면 첫째만)
  text: "새 제목",          // 글로 바꾼다
  html: "<b>굵게</b>",      // 안의 HTML 을 바꾼다
  attrs: { "data-x": "1", title: null },      // 속성 (null 은 지움)
  style: { color: "var(--accent)", "font-size": null },  // 인라인 서식 (null 은 지움)
  append: "<div>…</div>", prepend: "…", before: "…", after: "…",  // HTML 을 넣는다
  remove: true             // 요소를 지운다
}
```

### Claude (`claude`)

| 함수 | 하는 일 |
| - | - |
| `decko.claude.ask(text)` | 앱 안 Claude 에게 요청을 보내고 그 턴이 끝날 때까지 기다린다. 대화칸에 사용자의 요청처럼 남는다. `@3` 은 슬라이드 3, `@3-5` 는 3~5 |

판단 · 글쓰기 · 배치가 필요한 일(요약 · 번역 · 다시 짜기)은 직접 HTML 을 만들기보다 `claude.ask` 로 맡기는 편이 결과가 좋다.

### 화면 (권한 없음)

| 함수 | 하는 일 |
| - | - |
| `decko.ui.notify(text, { error })` | 아래 알림 |
| `decko.ui.progress(text)` | 진행 막대의 글 |
| `decko.ui.confirm(message)` | 확인 · 취소 창. `true` · `false` |
| `decko.ui.form({ title, message, fields, ok })` | 입력 창. 확인하면 `{ 칸 id: 값 }`, 취소하면 `null` |
| `decko.files.open({ extensions, text })` | 사용자가 파일을 고른다. `{ name, text }` (`text: true`) 또는 `{ name, bytes }`. 취소하면 `null` |
| `decko.files.save(name, data)` | 사용자가 저장할 자리를 고른다. `data` 는 글 또는 `Uint8Array`. 저장했으면 `true` |
| `decko.storage.get(key)` · `decko.storage.set(key, value)` | 이 추가 기능만 쓰는 값 (JSON 으로 바꿀 수 있는 것) |

`fields` 의 한 칸: `{ id, label, type, value, options, placeholder }`.
`type` 은 `text` · `textarea` · `number` · `select`(`options: [{ value, label }]`) · `checkbox` · `color`.

### 바깥 연결

`network` 칸에 적은 출처에는 보통의 `fetch` 가 됩니다. 요청은 출처 없이(`Origin: null`) 가므로, 그 서버가 CORS 로 `*` 를 허락해야 합니다.
API 키가 필요하면 `decko.ui.form` 으로 한 번 묻고 `decko.storage` 에 둡니다. 코드에 키를 적지 않습니다.

## 슬라이드 HTML 꼴

- 슬라이드 하나가 파일 하나(`slides/<id>.html`)입니다. 본문에 `<section class="slide">` 하나가 있고, 기본 크기는 1280×720 px 입니다 (`deck.info()` 의 `width` · `height`).
- 색 · 글꼴은 `theme.css` 의 변수로 씁니다: `var(--ink)` 글자 · `var(--paper)` 바탕 · `var(--accent)` 강조 · `var(--muted)` 흐린 글자 · `var(--line)` 선 · `var(--soft)` 옅은 면 · `var(--c1)`… 보조 색. 템플릿을 바꾸면 따라 바뀝니다.
- 자리를 정하는 요소는 `position:absolute` 와 px 로 둡니다. 그래야 PowerPoint 로 내보낼 때 같은 자리에 도형 · 글상자로 나갑니다.
- 추가 기능이 넣는 요소에는 이름표 클래스(`x-<id>-…`)를 붙입니다. 다시 실행할 때 지난번 것을 찾아 지우거나 바꿀 수 있습니다.
- 그라데이션 · 글자 그림자 · 장식 이모지는 PowerPoint 에서 편집할 수 없는 그림이 됩니다. 꼭 필요할 때만 씁니다.

## Claude 가 추가 기능을 만들 때

앱 안 Claude 는 추가 기능 폴더 하나만 읽고 씁니다. 셸 · 웹은 쓰지 않습니다.

1. 사용자의 바람을 명령 몇 개로 나눈다. 단추 하나가 한 가지 일을 한다.
2. `manifest.json` 을 쓴다. `id` 는 이미 정해져 있으니 바꾸지 않는다. 권한은 꼭 필요한 것만. Claude 의 판단이 필요한 일이면 `prompt` 명령이나 `decko.claude.ask` 를 쓴다.
3. 코드가 필요하면 `main.js` 를 쓴다. 위 API 만 쓴다. `import` · `require` · DOM 은 없다. 모든 `decko` 함수 앞에 `await`.
4. 다 쓰면 무엇을 만들었는지 · 단추 이름 · 요청한 권한과 그 까닭을 사용자에게 두세 줄로 말한다. 화면 글은 사용자의 말(한국어 사용자면 한국어)로 쓰고, 긴 대시(—)를 쓰지 않는다.

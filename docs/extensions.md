# Decko 추가 기능 만들기

[← README](../README.md) · [사용 설명서](guide.md)

추가 기능은 Decko에 없는 기능을 직접 붙이는 꾸러미예요. 리본의 「추가 기능」 탭에 단추로 생겨요.

> [!TIP]
> 코드를 몰라도 괜찮아요. 「추가 기능 › 만들기」에 바라는 기능을 적으면 앱 안 Claude가 만들어 줘요.

> [!NOTE]
> 이 문서는 사람과 Claude가 함께 읽는 정본이에요. 앱 안 Claude가 추가 기능을 만들 때 이 문서를 그대로 지침으로 받아요.

## 꾸러미 꼴 (`decko-extension/1`)

폴더 하나가 추가 기능 하나예요.

```
<id>/
  manifest.json   이름 · 판 · 권한 · 명령 (반드시 있어야 함)
  main.js         명령의 코드 (코드가 있는 명령이 하나라도 있을 때). 한 파일로 쓴다. import · require 는 되지 않는다
  README.md       (선택) 무엇을 하는지 · 쓰는 법
  data/           이 PC 에서 그 추가 기능이 남긴 값 (decko.storage). 꾸러미로 내보낼 때 빠진다
```

| 하고 싶은 것 | 방법 |
| - | - |
| 주고받기 | 폴더를 zip으로 묶은 `.deckox` 파일을 써요 |
| 설치하기 | `.deckox`를 창에 끌어 놓거나 「추가 기능 › 가져오기」로 열어요. 요청 권한을 보여 주고 승인을 받은 뒤 깔아요 |
| 깔린 위치 보기 | `%APPDATA%\com.seesun.decko\extensions\<id>\` |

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
| `id` | 영문 소문자 · 숫자 · `.` `_` `-` 2~64자. 폴더 이름이 돼요 |
| `name` · `version` · `description` · `author` | 화면에 보여요. `version`은 `1.0.0` 꼴 |
| `permissions` | 아래 [권한](#권한). 쓰지 않는 권한은 넣지 않아요 |
| `network` | `fetch`로 부를 출처 목록. `https://`만, 경로 없이 |
| `main` | 코드 파일 이름. 없으면 `main.js` |
| `commands` | 리본 단추. `id` · `title` · `description` |
| `commands[].icon` | (선택) 16×16 SVG 경로 `d` 한 줄 |
| `commands[].prompt` | 있으면 코드 없이 그 글을 앱 안 Claude에게 보내요. `claude` 권한 필요 |

칸마다 자세한 규칙은 아래 [자세히](#자세히)에 있어요.

### 권한

| 권한 | 할 수 있는 것 |
| - | - |
| (없음) | 알림 · 입력 창 · 사용자가 고른 파일 열기와 저장 · 이 추가 기능의 저장 값 |
| `deck.read` | 열린 덱의 목차 · 슬라이드 HTML · 테마 · 발표자 메모 읽기 |
| `deck.write` | 슬라이드 고치기 · 더하기 · 삭제 · 테마 · 발표자 메모 · 그림 넣기 |
| `claude` | 앱 안 Claude에게 요청 보내기 (사용자의 Claude 사용량을 써요) |
| `network` 칸 | 적은 출처에만 `fetch` |

## 코드가 도는 곳

`main.js`는 앱과 떨어진 격리 공간(Web Worker)에서 돌아요. 앱과는 전역 `decko` 객체로만 말해요.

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

| 알아 둘 것 | 내용 |
| - | - |
| 명령 등록 | `decko.command(id, 함수)`. `id`는 manifest의 `commands[].id`와 같아야 해요 |
| `await` | 모든 `decko` 함수는 Promise를 돌려줘요 |
| 없는 것 | 화면(DOM) · `window` · `document` · `DOMParser` · `import` · `require` |
| 값 남기기 | 전역 변수는 다음 실행에 남지 않아요. `decko.storage`에 둬요 |
| 되돌리기 | 명령 한 번은 변경 기록에 변경 하나로 남아요. <kbd>Ctrl</kbd>+<kbd>Z</kbd>로 한 장씩, 변경 기록으로 통째로 되돌려요 |
| 오류 | 던진 글이 알림으로 보여요. 사용자가 알 수 있는 말로 던져요 |
| 오래 걸리는 일 | `decko.ui.progress("3/10")`로 진행을 알려요 |

## `decko` API

### 덱 (`deck.read` · `deck.write`)

| 함수 | 돌려주는 것 · 하는 일 |
| - | - |
| `decko.deck.info()` | `{ title, width, height, current, slides: [{ id, no, layout, notes, hidden }] }`. `current` 는 지금 보는 슬라이드의 차례(0부터), `no` 는 1부터 |
| `decko.slides.read(id)` | 슬라이드 HTML 파일 글 전체 |
| `decko.slides.select(id, selector)` | 슬라이드 안에서 CSS 선택자에 맞는 요소들 `[{ tag, text, html, attrs }]` |
| `decko.slides.update(id, changes)` | 선택자로 고르고 고쳐요 (아래). 맞은 요소 수를 돌려줘요 |
| `decko.slides.write(id, html)` | 슬라이드 HTML 파일을 통째로 바꿔요 (`deck.write`) |
| `decko.slides.add(html, { after })` | 새 슬라이드. `html` 은 `<section class="slide">…</section>` 조각이나 문서 전체. `after` 는 그 뒤에 넣을 슬라이드 id (없으면 지금 슬라이드 뒤). 새 id 를 돌려줘요 |
| `decko.slides.remove(id)` | 슬라이드를 목록에서 빼요. 마지막 한 장은 빼지 않아요 |
| `decko.theme.read()` · `decko.theme.write(css)` | 모든 슬라이드가 함께 쓰는 `theme.css` |
| `decko.notes.write(id, text)` | 발표자 메모 (PPTX 의 슬라이드 노트가 돼요) |
| `decko.assets.add(name, bytes)` | 그림 · 파일을 덱의 `assets/` 에 넣고 슬라이드에서 쓸 경로(`../assets/…`)를 돌려줘요. `bytes` 는 `Uint8Array` |

`update`의 `changes`는 차례대로 적용해요. 한 항목은 이렇게 생겼어요.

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
| `decko.claude.ask(text)` | 앱 안 Claude 에게 요청을 보내고 그 턴이 끝날 때까지 기다려요. 대화칸에 사용자의 요청처럼 남아요. `@3` 은 슬라이드 3, `@3-5` 는 3~5 |

> [!TIP]
> 판단 · 글쓰기 · 배치가 필요한 일(요약 · 번역 · 다시 짜기)은 직접 HTML을 만들기보다 `claude.ask`로 맡기는 편이 결과가 좋아요.

### 화면 (권한 없음)

| 함수 | 하는 일 |
| - | - |
| `decko.ui.notify(text, { error })` | 아래 알림 |
| `decko.ui.progress(text)` | 진행 막대의 글 |
| `decko.ui.confirm(message)` | 확인 · 취소 창. `true` · `false` |
| `decko.ui.form({ title, message, fields, ok })` | 입력 창. 확인하면 `{ 칸 id: 값 }`, 취소하면 `null` |
| `decko.files.open({ extensions, text })` | 사용자가 파일을 골라요. `{ name, text }` (`text: true`) 또는 `{ name, bytes }`. 취소하면 `null` |
| `decko.files.save(name, data)` | 사용자가 저장할 자리를 골라요. `data` 는 글 또는 `Uint8Array`. 저장했으면 `true` |
| `decko.storage.get(key)` · `decko.storage.set(key, value)` | 이 추가 기능만 쓰는 값 (JSON 으로 바꿀 수 있는 것) |

`fields`의 한 칸은 `{ id, label, type, value, options, placeholder }`예요.

| `type` | 비고 |
| - | - |
| `text` · `textarea` · `number` · `checkbox` · `color` | |
| `select` | `options: [{ value, label }]` |

### 바깥 연결

`network` 칸에 적은 출처에는 보통의 `fetch`가 돼요.

> [!WARNING]
> 요청은 출처 없이(`Origin: null`) 가요. 그 서버가 CORS로 `*`를 허락해야 해요. API 키는 코드에 적지 말고, `decko.ui.form`으로 한 번 물어 `decko.storage`에 둬요.

## 슬라이드 HTML 꼴

| 규칙 | 내용 |
| - | - |
| 파일 | 슬라이드 하나가 `slides/<id>.html` 하나. 본문에 `<section class="slide">` 하나 |
| 크기 | 기본 1280×720 px (`deck.info()`의 `width` · `height`) |
| 색 · 글꼴 | `theme.css` 변수로 써요 (`var(--ink)`, `var(--accent)` 등) |
| 자리 | `position:absolute`와 px로 둬요 |
| 이름표 | 넣는 요소에 `x-<id>-…` 클래스를 붙여요 |
| 피할 것 | 그라데이션 · 글자 그림자 · 장식 이모지 |

까닭과 변수 전체 목록은 [자세히](#자세히)에 있어요.

## Claude 가 추가 기능을 만들 때

앱 안 Claude는 추가 기능 폴더 하나만 읽고 써요. 셸 · 웹은 쓰지 않아요.

1. 사용자의 바람을 명령 몇 개로 나눠요. 단추 하나가 한 가지 일을 해요.
2. `manifest.json`을 써요. `id`는 이미 정해져 있으니 바꾸지 않아요. 권한은 꼭 필요한 것만. Claude의 판단이 필요한 일이면 `prompt` 명령이나 `decko.claude.ask`를 써요.
3. 코드가 필요하면 `main.js`를 써요. 위 API만 써요. `import` · `require` · DOM은 없어요. 모든 `decko` 함수 앞에 `await`.
4. 다 쓰면 무엇을 만들었는지 · 단추 이름 · 요청한 권한과 그 까닭을 사용자에게 두세 줄로 말해요. 화면 글은 사용자의 말(한국어 사용자면 한국어)로 쓰고, 긴 대시(—)를 쓰지 않아요.

## 자세히

<details>
<summary>manifest.json 칸별 전체 규칙</summary>

| 칸 | 뜻 |
| - | - |
| `id` | 영문 소문자 · 숫자 · `.` `_` `-` 2~64자. 폴더 이름이 된다. 다른 추가 기능과 겹치지 않게 짓는다 (`회사.기능` 꼴 권장) |
| `network` | 코드가 `fetch` 로 부를 주소의 출처 목록. `https://` 만, 경로 없이 (`https://api.example.com`). 비우면 바깥에 연결하지 못한다 |
| `commands` | 리본에 설 단추. `id` 는 영문 · 숫자 · `-`, `title` 은 단추 이름(짧게), `description` 은 마우스를 올리면 보이는 설명 |
| `commands[].icon` | (선택) 16×16 SVG 경로 `d` 한 줄. 선으로 그린다(채우지 않음) |
| `commands[].prompt` | 이 칸이 있으면 코드 없이 그 글을 앱 안 Claude 에게 요청으로 보낸다. `{slide}` 는 지금 슬라이드 번호(`@3`)로 바뀐다. `claude` 권한이 있어야 한다 |

</details>

<details>
<summary>코드 실행 방식 자세히</summary>

- `main.js` 는 앱과 떨어진 격리 공간(작업자 · Web Worker)에서 돈다. 화면(DOM) · `window` · `document` · `DOMParser` 가 없다.
- 명령 하나를 누를 때마다 새 공간이 뜨고, 명령이 끝나면(돌려준 Promise 가 풀리면) 닫힌다. 전역 변수는 다음 실행에 남지 않으니 남길 값은 `decko.storage` 에 둔다.
- 명령 한 번이 슬라이드를 여러 장 고쳐도 변경 기록에는 「추가 기능 · <이름> · <명령>」 변경 하나로 남는다.
- 오류는 사용자가 알 수 있는 말로 던진다. 예: `throw new Error("표를 고른 슬라이드가 없습니다")`
- `decko.ui.progress` 로 알린 진행은 오른쪽 아래 진행 막대에 보이고, 사용자는 거기서 멈출 수 있다.

</details>

<details>
<summary>슬라이드 HTML 규칙의 까닭과 테마 변수</summary>

- 테마 변수: `var(--ink)` 글자 · `var(--paper)` 바탕 · `var(--accent)` 강조 · `var(--muted)` 흐린 글자 · `var(--line)` 선 · `var(--soft)` 옅은 면 · `var(--c1)`… 보조 색. 템플릿을 바꾸면 따라 바뀐다.
- 자리를 정하는 요소를 `position:absolute` 와 px 로 두어야 PowerPoint 로 내보낼 때 같은 자리에 도형 · 글상자로 나간다.
- 이름표 클래스(`x-<id>-…`)를 붙이면 다시 실행할 때 지난번 것을 찾아 지우거나 바꿀 수 있다.
- 그라데이션 · 글자 그림자 · 장식 이모지는 PowerPoint 에서 편집할 수 없는 그림이 된다. 꼭 필요할 때만 쓴다.

</details>

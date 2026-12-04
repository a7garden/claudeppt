# 움직이는 슬라이드

[← README](../README.md) · [사용 설명서](guide.md)

움직임, 3D, 조작이 들어간 장면을 슬라이드에 넣는 방법과, 그 움직임을 그대로 보내는 HTML 내보내기를 알려 드려요.

## 라이브 요소

움직이는 장면은 덱 안에 웹 문서로 따로 두고, 슬라이드에 창처럼 끼워 넣어요. 만드는 건 Claude가 알아서 해요.

| 어디서 | 어떻게 보여요 |
| - | - |
| 편집 화면 | 장면이 돌아요. 둘러싼 상자를 골라 옮기고, 보기 모드에서 장면을 만져요 |
| 쪽 목록 썸네일 | 멈춰 있어요 |
| 슬라이드 쇼 | 돌아요. 장면 자리를 끌면 만지고, 다른 자리를 누르면 다음 쪽 |
| HTML 내보내기 | 그대로 돌아요 |
| PPTX · PDF · 인쇄 · 쪽 그림 | 내보내는 순간의 한 장면으로 들어가요 |

> [!NOTE]
> PPTX · PDF로는 멈춘 그림이 들어가요. 내보내기 창과 끝난 알림이 미리 알려 줘요.

## 만들 방향

새 덱을 만들 때 주제 칸 옆 칩에서 고르고, 만든 뒤에는 제목 옆 ▾ 「덱 메뉴」의 「만들 방향」에서 바꿔요.
새 덱의 기본값은 처음 설정과 「설정 › 일반 › 새 덱 만들 방향」에서 정해요.

| 방향 | 이렇게 만들어요 |
| - | - |
| PowerPoint 편집 우선 | 움직임 · 3D는 바랄 때만 써요 |
| 웹 표현 우선 | 그라데이션, 효과, 움직임, 라이브 요소를 묻지 않고 써요 |

방향을 바꾸면 다음 요청부터 적용돼요. 알림의 「기존 슬라이드도 바꾸기」를 누르면 덱 전체를 그 방향으로 다듬고, 되돌릴 수도 있어요.

## HTML 내보내기

「내보내기 › HTML (웹 그대로)」로 브라우저에서 여는 파일 하나를 만들어요. 움직임과 전환이 그대로 살아 있어요.

| 하고 싶은 것 | 방법 |
| - | - |
| 쪽 넘기기 | <kbd>←</kbd> <kbd>→</kbd> · <kbd>Space</kbd> · 누름 · 휠 |
| 전체 화면 | <kbd>F</kbd> |
| 발표자 노트 | <kbd>N</kbd> |
| 슬라이드 목록 | <kbd>G</kbd> |
| 읽기 보기 | <kbd>R</kbd> · 막대의 읽기 보기 단추 |
| 3쪽으로 바로 가기 | 주소 끝에 `#3` |

휴대폰처럼 좁은 화면에서는 읽기 보기로 열려서, 슬라이드와 노트를 세로로 굴려 읽어요.

> [!WARNING]
> 이 PC에만 깔린 글꼴을 쓰면, 받는 PC에도 그 글꼴이 있어야 같게 보여요.

## 자세히

<details>
<summary>라이브 요소가 들어가는 모양</summary>

슬라이드 HTML 은 PowerPoint 로 편집 가능하게 나가는 것이 목표라 스크립트가 돌지 않아요(응답 CSP 가 런타임만 허락해요). 그래서 움직임 · 3D · 조작이 핵심인 장면은 덱의 `live/<이름>.html` 에 웹 문서로 따로 두고 슬라이드에 iframe 으로 넣어요.

```html
<div class="live" data-name="회전하는 지구" style="position:absolute;left:640px;top:120px;width:560px;height:480px">
	<iframe src="../live/globe.html" title="회전하는 지구" style="width:100%;height:100%;border:0;display:block"></iframe>
</div>
```

- 편집 화면에서 iframe 은 누름을 받지 않아 둘러싼 상자를 골라 옮겨요.
- 쪽 목록 썸네일은 배율 0.25 미만이라 멈춰요. 쪽마다 장면이 돌면 앱이 느려지기 때문이에요.
- PPTX · PDF · 인쇄 · 쪽 그림에 들어갈 그림은 `data-poster` 그림이나 문서의 `window.deckoPoster()` 로 정할 수 있어요. 내보내기 창 · 끝난 알림 · CLI 출력(`still`)이 미리 알려요.

</details>

<details>
<summary>안전하게 돌리는 방법</summary>

`live/` 문서는 `sandbox allow-scripts`(이름 없는 출처) · 바깥 주소 금지(`default-src 'self' data: blob:`) · 더 안쪽 창 금지 정책으로 내줘요. 앱 창은 슬라이드 창이 아닌 곳에서 온 말을 버리므로, 라이브 문서가 편집 메시지를 흉내 내지 못해요. 공유 덱에서는 연결도 막아요.

</details>

<details>
<summary>앱이 실은 라이브러리와 런타임</summary>

바깥 주소를 열지 못해 CDN 을 쓸 수 없으므로 앱이 라이브러리를 실어요(`<덱 폴더>/_lib/`, `src-tauri/runtime/lib/`). 오프라인 · 공유 덱 · HTML 내보내기에서 같게 돌아요.

| 파일 | 내용 | 쓰는 법 |
| - | - | - |
| `three.js` | three.js 0.187 (MIT) · three.core 까지 한 파일 ES 모듈 | importmap `"three": "../_lib/three.js"` |
| `three-addons.js` | OrbitControls · EffectComposer · RenderPass · UnrealBloomPass · OutputPass · RoundedBoxGeometry · mergeGeometries | importmap `"three/addons": "../_lib/three-addons.js"` |
| `d3.js` | d3 7.9.2 (ISC) | `<script src="../_lib/d3.js">` · 전역 `d3` |

앱이 붙이는 런타임(`src-tauri/runtime/live.js`)은 requestAnimationFrame 을 몰아 화면 밖 창(내보내기 · 쪽 그림)에서도 장면을 그리고, 그린 틀 그대로 캔버스(WebGL 포함)를 읽어 그림을 떠요.

</details>

<details>
<summary>만들 방향 자세히</summary>

- 「웹 표현 우선」은 `deck.json` 의 `"target": "web"` 이에요.
- Claude 가 PowerPoint 에 맞추려는 제약(납작한 색 · 효과 없는 글 · 그림자 없음)을 풀고, 겹친 그라데이션 · 필터 · 섞기 · 마스크 · 변형 · CSS 움직임 · 라이브 요소를 묻지 않아도 써요.
- 차트도 PowerPoint 차트 종류에 묶지 않고, 데이터에 맞으면 SVG(슬로프 차트 · 주석 단 꺾은선 · 작은 여러 차트 …)나 d3 라이브 요소로 그려요.
- 점검도 그라데이션 · 글자 효과를 짚지 않아요.
- 글은 그대로 슬라이드 HTML 에 두어 고치고 찾을 수 있어요.
- 방향을 바꿔도 지금 있는 슬라이드는 그대로예요. 「기존 슬라이드도 바꾸기」는 그 방향의 변환 요청을 덱 전체에 보내요.
  - 웹: 내용은 두고 효과 · 움직임 · 라이브 요소로 다듬기
  - PowerPoint: 그림으로 굳는 효과를 도형 · 글상자 · 단색으로 바꾸기
- 이 요청은 대화에 남고 변경 하나라 되돌릴 수 있어요.

</details>

<details>
<summary>터미널에서 움직임 확인하기</summary>

CLI `shot --frames 4 --every 500` 은 같은 쪽을 0.5초 간격으로 네 장 떠서, 바깥 Claude 도 움직임을 확인해요.

</details>

<details>
<summary>HTML 내보내기 자세히</summary>

- CLI 로는 `export <out.html>` 로 만들어요.
- 앱이 그린 쪽(차트 · 머리글/바닥글 · 마스터 층 포함)을 담아요. 그림 · 글꼴은 한 번만 담아 쪽마다 나눠 쓰고, 라이브 요소는 문서째(앱이 실은 라이브러리까지) 넣어요. 숨긴 슬라이드는 빠져요.
- 읽기 보기: 휴대폰처럼 좁은 화면 · 세로로 세운 태블릿에서는 맨 위에 덱 제목 · 슬라이드 수를 두고, 슬라이드를 세로로 이어 놓고 굴려 읽어요. 쪽마다 아래에 제목과 발표자 노트가 글로 붙어, 발표 없이 받은 사람도 설명을 함께 읽어요.
- 넓은 화면에서는 <kbd>R</kbd> · 막대의 읽기 보기 단추로 바꾸고, 손으로 바꾼 뒤에는 화면 크기가 바뀌어도 그대로 둬요. 쪽 창은 화면 가까이 온 것만 띄워요. 주소 끝 `#3` 은 읽기 보기에서도 3쪽으로 가요 (Figma Sites 의 브레이크포인트에서 가져왔어요 · 2026.12.03).
- `deck.json` 의 전환(밀어내기 · 덮기 · 벗기기 · 닦아내기 · 확대/축소 · 원형 · 밝기 변화)과 자동 넘김(`after`)을 따라요. 나누기 · 바퀴 · 블라인드 · 형태 변환은 밝기 변화로 대신해요.

</details>

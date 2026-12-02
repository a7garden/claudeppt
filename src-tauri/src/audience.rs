// 보는 사람 화면 — 발표자 보기로 연 슬라이드 쇼에서, 다른 모니터에 지금 슬라이드만 꽉 차게 띄우는 창 (PowerPoint 「모니터」 · 2026.12.01)
// 발표자 보기는 주 창(main)에 그대로 있고, 이 창은 주 창이 보내는 사건(event)대로 쪽 · 애니메이션 · 전환만 따라 그린다 (Audience.tsx).
// 모니터가 하나면 창을 띄우지 않는다 — 발표자 보기가 한 화면에 그대로 열린다.
//
// 권한: 이 창은 앱 명령을 하나도 부르지 못한다 (build.rs 의 app-commands 는 main 창에만 · capabilities/audience.json 은 사건 듣기 · 보내기만).
// 보는 사람 화면은 키 · 누르기를 주 창에 사건으로 넘길 뿐, 파일 · claude · 설정에 닿지 않는다.

use crate::{err, Res};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, Window};

pub const LABEL: &str = "audience";

/// 보는 사람 화면을 띄운 창 (2026.12.02 · 프레젠테이션 창이 여럿) — 그 창이 닫히면 함께 닫는다. 다른 창이 닫힐 때 닫으면 남의 쇼가 꺼진다
static OWNER: Mutex<Option<String>> = Mutex::new(None);

/// 앱 창이 닫힌다 — 그 창이 띄운 보는 사람 화면이면 닫는다 (windows.rs on_event)
pub fn owner_closed(app: &AppHandle, label: &str) {
	if OWNER.lock().unwrap().as_deref() != Some(label) {
		return;
	}
	if let Some(w) = app.get_webview_window(LABEL) {
		let _ = w.destroy();
	}
}

/// 모니터 하나 — 자리 · 크기는 물리 픽셀
#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct Screen {
	pub name: String,
	pub x: i32,
	pub y: i32,
	pub w: u32,
	pub h: u32,
	pub primary: bool,
	/// 주 창(발표자 보기)이 있는 모니터
	pub main: bool,
}

/// 보는 사람 화면을 띄울 모니터 — choice 는 "auto"(주 창이 없는 모니터) · "primary"(주 모니터) · 모니터 순번("0" · "1" …).
/// 모니터가 하나뿐이거나 고른 모니터가 주 창과 같은 모니터면 None — 발표자 보기를 덮지 않는다
pub fn pick(screens: &[Screen], choice: &str) -> Option<usize> {
	if screens.len() < 2 {
		return None;
	}
	let i = match choice {
		"primary" => screens.iter().position(|s| s.primary)?,
		"auto" | "" => screens.iter().position(|s| !s.main)?,
		n => n.parse::<usize>().ok().filter(|&i| i < screens.len())?,
	};
	if screens[i].main { None } else { Some(i) }
}

/// 모니터 목록 — main 은 쇼를 띄운 창(프레젠테이션 창이 여럿이면 그 창)이 있는 모니터
fn screens(app: &AppHandle, from: &Window) -> Res<Vec<Screen>> {
	let primary = app.primary_monitor().map_err(err)?;
	let main = from.current_monitor().ok().flatten();
	let same = |a: &tauri::Monitor, b: &Option<tauri::Monitor>| b.as_ref().is_some_and(|b| a.position() == b.position() && a.size() == b.size());
	Ok(app
		.available_monitors()
		.map_err(err)?
		.iter()
		.map(|m| Screen {
			name: m.name().cloned().unwrap_or_default(),
			x: m.position().x,
			y: m.position().y,
			w: m.size().width,
			h: m.size().height,
			primary: same(m, &primary),
			main: same(m, &main),
		})
		.collect())
}

/// 리본 「슬라이드 쇼 › 모니터」 목록
#[tauri::command]
pub fn monitors_list(app: AppHandle, window: Window) -> Res<Vec<Screen>> {
	screens(&app, &window)
}

/// 보는 사람 화면을 연다 — 띄웠으면 true, 모니터가 하나라 띄우지 않았으면 false
#[tauri::command]
pub fn audience_open(app: AppHandle, window: Window, choice: String) -> Res<bool> {
	let list = screens(&app, &window)?;
	let Some(i) = pick(&list, &choice) else { return Ok(false) };
	let s = &list[i];
	if let Some(w) = app.get_webview_window(LABEL) {
		let _ = w.destroy();
	}
	// 앱 화면(index.html)을 그대로 쓰되 처음 스크립트가 「보는 사람 화면」이라고 알린다 — main.tsx 가 그 화면만 그린다
	let w = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("index.html".into()))
		.title("ClaudePPT 슬라이드 쇼")
		.initialization_script("window.__CPPT_AUDIENCE__ = true;")
		.decorations(false)
		.skip_taskbar(true)
		.focused(false)
		.visible(false)
		.build()
		.map_err(err)?;
	// 전체 화면은 창이 있는 모니터에 걸린다 — 먼저 그 모니터로 옮긴다
	w.set_position(tauri::PhysicalPosition::new(s.x, s.y)).map_err(err)?;
	w.set_size(tauri::PhysicalSize::new(s.w, s.h)).map_err(err)?;
	w.set_fullscreen(true).map_err(err)?;
	w.show().map_err(err)?;
	*OWNER.lock().unwrap() = Some(window.label().to_string());
	Ok(true)
}

/// 쇼를 마치면 닫는다
#[tauri::command]
pub fn audience_close(app: AppHandle) -> Res<()> {
	if let Some(w) = app.get_webview_window(LABEL) {
		w.destroy().map_err(err)?;
	}
	Ok(())
}

#[cfg(test)]
mod tests {
	use super::*;

	fn s(x: i32, primary: bool, main: bool) -> Screen {
		Screen { name: String::new(), x, y: 0, w: 1920, h: 1080, primary, main }
	}

	#[test]
	fn picks_the_other_screen() {
		assert_eq!(pick(&[s(0, true, true)], "auto"), None, "모니터 하나면 띄우지 않는다");
		assert_eq!(pick(&[s(0, true, true), s(1920, false, false)], "auto"), Some(1), "자동은 주 창이 없는 모니터");
		assert_eq!(pick(&[s(0, true, false), s(1920, false, true)], "auto"), Some(0));
		assert_eq!(pick(&[s(0, true, false), s(1920, false, true)], "primary"), Some(0), "주 모니터");
		assert_eq!(pick(&[s(0, true, true), s(1920, false, false)], "primary"), None, "주 창을 덮는 고름은 띄우지 않는다");
		assert_eq!(pick(&[s(0, true, true), s(1920, false, false), s(3840, false, false)], "2"), Some(2), "순번");
		assert_eq!(pick(&[s(0, true, true), s(1920, false, false)], "7"), None, "없는 순번");
	}
}

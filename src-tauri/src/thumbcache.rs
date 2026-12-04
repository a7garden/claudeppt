// 쪽 목록 그림 저장소 (2026.12.04): 구운 쪽 그림을 앱 캐시 폴더에 남겨, 덱을 다시 열 때 굽지 않고 바로 보인다.
//
//   까닭    쪽 그림 하나를 굽는 데 0.2~2초가 든다(rt.js 굽기가 요소마다 계산된 서식을 모두 읽는다). 59쪽 덱을 열면 보이는 12장이
//           다 채워지기까지 7초쯤 회색 자리였다. 화면은 덱을 닫을 때 그림을 버리므로 열 때마다 처음부터 다시 구웠다.
//   열쇠    그림이 바뀌는 것을 모두 넣은 SHA-256: 런타임(rt.js) · 화면이 준 소금(층 · 머리글/바닥글 · 굽는 폭) · 쪽 HTML 바이트 ·
//           쪽이 부르는 서식(.css) 바이트 · 그 밖에 부르는 파일(그림 · 글꼴)의 크기와 고친 시각. 하나라도 바뀌면 다른 열쇠라 옛 그림을 쓰지 않는다.
//   자리    <앱 로컬 데이터>/thumbs/<열쇠>.png: 덱 폴더 밖이라 판(git) · 공유에 섞이지 않는다. 덱이 달라도 내용이 같으면 같은 그림이다.
//   담기    굽기 전에 받은 열쇠를 함께 보낸다. 굽는 사이 쪽이 바뀌었으면 다시 센 열쇠가 달라 담지 않는다(옛 그림이 새 열쇠에 붙지 않게).
//   크기    MAX_FILES 를 넘으면 오래 안 쓴 것부터 지운다. 꺼낼 때 고친 시각을 지금으로 바꿔 자주 쓰는 그림이 남는다.

use crate::{Res, err};
use base64::Engine;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use tauri::{AppHandle, Manager};

/// 남겨 둘 그림 수. 쪽 그림 하나가 20~80KB 라 많아야 200MB 남짓이다
const MAX_FILES: usize = 4000;
/// 담기를 이만큼 할 때마다 한 번 크기를 본다. 담을 때마다 폴더를 훑지 않게
const PRUNE_EVERY: usize = 64;
static PUTS: AtomicUsize = AtomicUsize::new(0);

#[derive(Serialize)]
pub struct Cached {
	/// 이 쪽의 지금 열쇠. 없으면(파일이 없다 · 덱이 안 열렸다) 굽기만 하고 담지 않는다
	key: Option<String>,
	/// 저장해 둔 PNG (base64). 없으면 굽는다
	png: Option<String>,
}

fn dir(app: &AppHandle) -> Res<PathBuf> {
	let d = app.path().app_local_data_dir().map_err(err)?.join("thumbs");
	std::fs::create_dir_all(&d).map_err(err)?;
	Ok(d)
}

fn root_of(app: &AppHandle, id: &str) -> Option<PathBuf> {
	app.state::<crate::AppState>().projects.lock().unwrap().get(id).cloned()
}

/// 쪽 파일(덱 기준 경로)이 부르는 상대 주소를 덱 기준 경로로 푼다. 덱 밖 · 바깥 주소 · data: 는 빼고 None
fn resolve(from: &str, href: &str) -> Option<String> {
	let href = href.trim();
	let href = href.split(['?', '#']).next()?;
	if href.is_empty() || href.contains(':') || href.starts_with('/') || href.starts_with('\\') {
		return None;
	}
	let decoded = percent_encoding::percent_decode_str(href).decode_utf8().ok()?;
	let mut parts: Vec<&str> = Path::new(from).parent().map(|p| p.components().filter_map(|c| match c {
		Component::Normal(s) => s.to_str(),
		_ => None,
	}).collect()).unwrap_or_default();
	for seg in decoded.split(['/', '\\']) {
		match seg {
			"" | "." => {}
			".." => { parts.pop()?; }
			s => parts.push(s),
		}
	}
	(!parts.is_empty()).then(|| parts.join("/"))
}

/// HTML · CSS 글에서 부르는 주소: src="…" · href="…" · url(…) · @import "…"
fn refs(text: &str) -> Vec<String> {
	// 런타임이 고친 요소는 outerHTML 로 쓰여 style 속성 안 따옴표가 &quot; 가 된다. 풀지 않으면 url(&quot;…&quot;) 를 「&quot」 로 읽어 그 그림을 열쇠에 넣지 못했다 (2026.12.04)
	let text = &text.replace("&quot;", "\"").replace("&#34;", "\"").replace("&#39;", "'");
	let mut out = Vec::new();
	let b = text.as_bytes();
	let mut i = 0;
	while i < b.len() {
		let rest = &text[i..];
		let lower_start = |p: &str| rest.len() >= p.len() && rest.as_bytes()[..p.len()].eq_ignore_ascii_case(p.as_bytes());
		let skip = if lower_start("src=") { 4 } else if lower_start("href=") { 5 } else if lower_start("url(") { 4 } else if lower_start("@import") { 7 } else { 0 };
		if skip == 0 {
			i += rest.chars().next().map_or(1, char::len_utf8);
			continue;
		}
		let mut j = i + skip;
		while j < b.len() && (b[j] == b' ' || b[j] == b'\t') { j += 1; }
		// @import url(…): 「url(」 까지 주소로 읽지 않게 넘긴다
		if skip == 7 && b.len() - j >= 4 && b[j..j + 4].eq_ignore_ascii_case(b"url(") {
			j += 4;
			while j < b.len() && (b[j] == b' ' || b[j] == b'\t') { j += 1; }
		}
		let quote = if j < b.len() && (b[j] == b'"' || b[j] == b'\'') { let q = b[j]; j += 1; Some(q) } else { None };
		let start = j;
		while j < b.len() {
			let c = b[j];
			if Some(c) == quote || (quote.is_none() && (c == b')' || c == b' ' || c == b'>' || c == b';' || c == b'\n')) { break; }
			j += 1;
		}
		if j > start { out.push(text[start..j].to_string()); }
		i = j.max(i + 1);
	}
	out
}

/// 쪽 그림의 열쇠. 쪽 파일이 없으면 None.
/// deps: 쪽 뒤에 깔리는 층 파일(마스터 · 레이아웃, 덱 기준 경로). 쪽 HTML 에 없는 그림 · 서식을 부르므로 함께 센다 (2026.12.04).
/// 빼면 레이아웃이 쓰는 그림을 같은 이름으로 바꿨을 때 층 HTML(소금)이 그대로라 옛 그림이 나왔다
fn key_of(root: &Path, file: &str, salt: &str, deps: &[String]) -> Option<String> {
	let full = crate::fsx::inside(&root.to_string_lossy(), file).ok()?;
	let html = std::fs::read(&full).ok()?;
	let mut h = Sha256::new();
	h.update(crate::rt_src().as_bytes());
	h.update([0]);
	h.update(salt.as_bytes());
	h.update([0]);
	h.update(&html);
	let mut seen = std::collections::BTreeSet::new();
	let mut todo: Vec<(String, String, u8)> = refs(&String::from_utf8_lossy(&html)).into_iter().map(|r| (file.to_string(), r, 0)).collect();
	// 층 파일은 덱 기준 경로다. 덱 뿌리("")에서 부른 것으로 푼다
	todo.extend(deps.iter().map(|d| (String::new(), d.clone(), 0)));
	while let Some((from, href, depth)) = todo.pop() {
		let Some(rel) = resolve(&from, &href) else { continue };
		if !seen.insert(rel.clone()) { continue; }
		h.update([1]);
		h.update(rel.as_bytes());
		let Ok(p) = crate::fsx::inside(&root.to_string_lossy(), &rel) else { continue };
		let lower = rel.to_ascii_lowercase();
		if lower.ends_with(".css") || lower.ends_with(".html") || lower.ends_with(".htm") {
			// 서식 · 문서(층 · 라이브 요소)는 내용으로 센다. 같은 크기로 색 하나만 바뀌어도 그림이 달라진다. 그것이 부르는 파일도 두 겹까지 본다
			if let Ok(text) = std::fs::read(&p) {
				h.update(&text);
				if depth < 2 { todo.extend(refs(&String::from_utf8_lossy(&text)).into_iter().map(|r| (rel.clone(), r, depth + 1))); }
			}
		} else if let Ok(m) = std::fs::metadata(&p) {
			// 그림 · 글꼴 · 라이브 문서는 크기와 고친 시각으로: 큰 그림을 매번 읽지 않는다
			h.update(m.len().to_le_bytes());
			if let Ok(t) = m.modified() && let Ok(d) = t.duration_since(std::time::UNIX_EPOCH) {
				h.update(d.as_nanos().to_le_bytes());
			}
		}
	}
	Some(h.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

/// 쪽 그림 꺼내기: 지금 열쇠와, 그 열쇠로 담아 둔 그림이 있으면 그것
#[tauri::command]
pub async fn thumb_cached(app: AppHandle, id: String, file: String, salt: String, deps: Vec<String>) -> Res<Cached> {
	let Some(root) = root_of(&app, &id) else { return Ok(Cached { key: None, png: None }) };
	let d = dir(&app)?;
	tauri::async_runtime::spawn_blocking(move || {
		let Some(key) = key_of(&root, &file, &salt, &deps) else { return Cached { key: None, png: None } };
		let p = d.join(format!("{key}.png"));
		let png = std::fs::read(&p).ok().map(|b| {
			// 쓴 그림은 고친 시각을 지금으로: 크기를 줄일 때 오래 안 쓴 것부터 지운다
			if let Ok(f) = std::fs::File::options().write(true).open(&p) { let _ = f.set_modified(std::time::SystemTime::now()); }
			base64::engine::general_purpose::STANDARD.encode(b)
		});
		Cached { key: Some(key), png }
	}).await.map_err(err)
}

/// 쪽 그림 담기: 굽기 전에 받은 열쇠(key)가 지금도 같을 때만. png 는 data:image/png;base64,… 또는 base64
#[tauri::command]
pub async fn thumb_store(app: AppHandle, id: String, file: String, salt: String, deps: Vec<String>, key: String, png: String) -> Res<bool> {
	let Some(root) = root_of(&app, &id) else { return Ok(false) };
	let d = dir(&app)?;
	tauri::async_runtime::spawn_blocking(move || -> Res<bool> {
		if key.len() != 64 || !key.bytes().all(|b| b.is_ascii_hexdigit()) || key_of(&root, &file, &salt, &deps).as_deref() != Some(key.as_str()) {
			return Ok(false);
		}
		let b64 = png.split_once(',').map_or(png.as_str(), |(_, b)| b);
		let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(err)?;
		// 담기마다 다른 임시 이름: 같은 그림(내용이 같은 두 쪽)을 함께 담아도 서로의 임시 파일을 덮지 않는다
		let n = PUTS.fetch_add(1, Ordering::Relaxed);
		let tmp = d.join(format!("{key}.{}.{n}.tmp", std::process::id()));
		std::fs::write(&tmp, &bytes).map_err(err)?;
		if let Err(e) = std::fs::rename(&tmp, d.join(format!("{key}.png"))) {
			let _ = std::fs::remove_file(&tmp);
			return Err(err(e));
		}
		if n.is_multiple_of(PRUNE_EVERY) { prune(&d, MAX_FILES); }
		Ok(true)
	}).await.map_err(err)?
}

/// 그림이 max 개를 넘으면 고친 시각이 오래된 것부터 지운다. 담다가 앱이 꺼져 남은 임시 파일(1시간 넘은 것)도 지운다
fn prune(d: &Path, max: usize) {
	let Ok(rd) = std::fs::read_dir(d) else { return };
	let hour_ago = std::time::SystemTime::now() - std::time::Duration::from_secs(3600);
	let mut files: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
	for e in rd.flatten() {
		let p = e.path();
		let Some(t) = e.metadata().ok().and_then(|m| m.modified().ok()) else { continue };
		match p.extension().and_then(|x| x.to_str()) {
			Some("png") => files.push((t, p)),
			Some("tmp") if t < hour_ago => { let _ = std::fs::remove_file(&p); }
			_ => {}
		}
	}
	if files.len() <= max { return; }
	files.sort_by_key(|(t, _)| *t);
	let n = files.len() - max;
	for (_, p) in files.into_iter().take(n) { let _ = std::fs::remove_file(p); }
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn resolves_relative_paths() {
		assert_eq!(resolve("slides/s1.html", "../theme.css").as_deref(), Some("theme.css"));
		assert_eq!(resolve("slides/s1.html", "../assets/%EA%B7%B8%EB%A6%BC.png?v=2").as_deref(), Some("assets/그림.png"));
		assert_eq!(resolve("theme.css", "assets/fonts/a.woff2").as_deref(), Some("assets/fonts/a.woff2"));
		assert_eq!(resolve("slides/s1.html", "../../밖.png"), None, "덱 밖은 뺀다");
		assert_eq!(resolve("slides/s1.html", "data:image/png;base64,AA"), None);
		assert_eq!(resolve("slides/s1.html", "https://x.com/a.png"), None);
		assert_eq!(resolve("slides/s1.html", "#marker"), None);
	}

	#[test]
	fn finds_refs() {
		let r = refs(r#"<link rel="stylesheet" href="../theme.css"><img src='../assets/a.png' style="background:url(../assets/b.png)"> @import "x.css"; url( "../c.svg" ) @import url(y.css);"#);
		assert_eq!(r, vec!["../theme.css", "../assets/a.png", "../assets/b.png", "x.css", "../c.svg", "y.css"]);
		assert_eq!(refs(r#"<div style="background-image: url(&quot;../assets/bg.png&quot;);">"#), vec!["../assets/bg.png"]);
	}

	#[test]
	fn key_follows_slide_css_and_assets() {
		let root = std::env::temp_dir().join(format!("decko-thumbkey-{}", std::process::id()));
		let _ = std::fs::remove_dir_all(&root);
		std::fs::create_dir_all(root.join("slides")).unwrap();
		std::fs::create_dir_all(root.join("assets")).unwrap();
		std::fs::write(root.join("theme.css"), ".slide{color:red}").unwrap();
		std::fs::write(root.join("assets/a.png"), b"12345").unwrap();
		std::fs::write(root.join("slides/s1.html"), r#"<link href="../theme.css"><img src="../assets/a.png">"#).unwrap();
		let k0 = key_of(&root, "slides/s1.html", "salt", &[]).unwrap();
		assert_eq!(key_of(&root, "slides/s1.html", "salt", &[]).unwrap(), k0, "같으면 같은 열쇠");
		assert_ne!(key_of(&root, "slides/s1.html", "other", &[]).unwrap(), k0, "소금(층 · 머리글 · 폭)이 다르면 다르다");
		std::fs::write(root.join("theme.css"), ".slide{color:blue}").unwrap();
		let k1 = key_of(&root, "slides/s1.html", "salt", &[]).unwrap();
		assert_ne!(k1, k0, "서식 내용이 바뀌면 다르다");
		std::fs::write(root.join("assets/a.png"), b"123456").unwrap();
		assert_ne!(key_of(&root, "slides/s1.html", "salt", &[]).unwrap(), k1, "그림 크기가 바뀌면 다르다");
		assert!(key_of(&root, "slides/없음.html", "salt", &[]).is_none());
		// 층(레이아웃) 파일과 그것이 부르는 그림도 따라간다
		std::fs::create_dir_all(root.join("layouts")).unwrap();
		std::fs::write(root.join("layouts/l1.html"), r#"<img src="../assets/bg.png">"#).unwrap();
		std::fs::write(root.join("assets/bg.png"), b"1").unwrap();
		let deps = vec!["layouts/l1.html".to_string()];
		let k2 = key_of(&root, "slides/s1.html", "salt", &deps).unwrap();
		std::fs::write(root.join("assets/bg.png"), b"22").unwrap();
		assert_ne!(key_of(&root, "slides/s1.html", "salt", &deps).unwrap(), k2, "레이아웃이 쓰는 그림이 바뀌면 다르다");
		let _ = std::fs::remove_dir_all(&root);
	}

	#[test]
	fn prune_keeps_newest() {
		let d = std::env::temp_dir().join(format!("decko-thumbprune-{}", std::process::id()));
		let _ = std::fs::remove_dir_all(&d);
		std::fs::create_dir_all(&d).unwrap();
		for i in 0..5 {
			let p = d.join(format!("{i}.png"));
			std::fs::write(&p, b"x").unwrap();
			let f = std::fs::File::options().write(true).open(&p).unwrap();
			f.set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_secs(1000 + i)).unwrap();
		}
		let old_tmp = d.join("x.1.2.tmp");
		std::fs::write(&old_tmp, b"x").unwrap();
		std::fs::File::options().write(true).open(&old_tmp).unwrap().set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_secs(5)).unwrap();
		prune(&d, 3);
		let mut left: Vec<String> = std::fs::read_dir(&d).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
		left.sort();
		assert_eq!(left, vec!["2.png", "3.png", "4.png"]);
		let _ = std::fs::remove_dir_all(&d);
	}
}

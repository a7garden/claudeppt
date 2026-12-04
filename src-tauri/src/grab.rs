// 턴 도구 image: 웹 주소의 그림을 턴의 작업 사본 assets/web/ 에 받아 둔다 (2026.12.04 · 사용자: GitHub 링크를 줬는데 그림을 못 따온다).
//
// 앱 안 Claude 는 셸이 없어 WebFetch 로 글은 읽어도 그림 파일은 덱에 둘 수 없었다. 슬라이드는 오프라인이라 웹 그림 주소를 그대로 걸 수도 없다.
// 이 도구가 받아 덱 안 파일로 두면 슬라이드가 ../assets/web/<이름> 으로 쓴다. 판(vcs work_finish 의 add -A)에 함께 들어간다.
//
//   울타리   웹 찾기를 켠 턴만 받는다(control.rs agent). 끈 턴이면 사람에게 켜라고 말하게 하는 글로 거절한다.
//            http(s) 만. localhost · 사설망 · 링크 로컬 주소는 받지 않는다(넘겨받기 도중에도 본다). 15 MB 까지.
//            그림인지는 머리 바이트로 가린다(PNG · JPEG · GIF · WebP). SVG 는 스크립트를 품을 수 있어 받지 않는다.
//            저장 자리는 작업 사본 안 assets/web/ 하나다. 이름은 주소에서 지은 영숫자 + 주소 지문이라 다른 곳을 덮지 못한다.
//   GitHub   github.com/<주인>/<저장소>/blob/<갈래>/<경로> 는 그림이 아니라 페이지라 raw.githubusercontent.com 주소로 바꿔 받는다.
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::net::IpAddr;
use std::path::Path;
use std::time::Duration;

const MAX: usize = 15 * 1024 * 1024;

/// control.rs agent 가 부른다 — MCP 꼴({content, isError?})로 답한다
pub fn run(dir: &str, args: &Value) -> Value {
	let url = args["url"].as_str().unwrap_or("").trim().to_string();
	let name = args["name"].as_str().map(String::from);
	let r = tauri::async_runtime::block_on(grab(Path::new(dir), &url, name.as_deref()));
	match r {
		Ok(text) => json!({ "ok": true, "data": { "content": [{ "type": "text", "text": text }] } }),
		Err(e) => json!({ "ok": true, "data": { "content": [{ "type": "text", "text": e }], "isError": true } }),
	}
}

/// 웹 찾기를 끈 턴에 돌려주는 거절
pub fn off() -> Value {
	json!({ "ok": true, "data": { "content": [{ "type": "text", "text": "Web search is off in Decko (Settings > Claude > Web search), so pictures cannot be downloaded. Tell the person they can turn it on, or attach the picture to the request." }], "isError": true } })
}

async fn grab(dir: &Path, url: &str, name: Option<&str>) -> Result<String, String> {
	let url = github_raw(url);
	let u = reqwest::Url::parse(&url).map_err(|_| format!("Not a web address: {url}"))?;
	public(&u)?;
	let client = reqwest::Client::builder()
		.user_agent("Decko image fetch")
		.timeout(Duration::from_secs(30))
		.redirect(reqwest::redirect::Policy::custom(|a| {
			if a.previous().len() >= 5 { a.stop() } else if public(a.url()).is_ok() { a.follow() } else { a.stop() }
		}))
		.build()
		.map_err(|e| e.to_string())?;
	let mut res = client.get(u).send().await.map_err(|e| format!("Could not download: {e}"))?;
	if !res.status().is_success() {
		return Err(format!("Could not download: the server answered {}", res.status()));
	}
	let fin = res.url().clone();
	if res.content_length().is_some_and(|n| n as usize > MAX) {
		return Err("The picture is larger than 15 MB.".into());
	}
	let mut bytes: Vec<u8> = vec![];
	while let Some(c) = res.chunk().await.map_err(|e| format!("Could not download: {e}"))? {
		bytes.extend_from_slice(&c);
		if bytes.len() > MAX {
			return Err("The picture is larger than 15 MB.".into());
		}
	}
	let Some(ext) = kind(&bytes) else {
		let head = String::from_utf8_lossy(&bytes[..bytes.len().min(512)]).to_ascii_lowercase();
		return Err(if head.contains("<svg") {
			"That is an SVG picture. SVG is not taken (it can carry scripts): find a PNG, JPG, GIF or WebP version.".into()
		} else if head.contains("<html") || head.contains("<!doctype") {
			"That address is a web page, not a picture. Read the page with WebFetch and pass the address of the picture itself (on GitHub, the image path in the README).".into()
		} else {
			"That address did not return a PNG, JPG, GIF or WebP picture.".into()
		});
	};
	let stem = stem_of(name.unwrap_or(""), fin.as_str());
	let hash: String = Sha256::digest(fin.as_str().as_bytes()).iter().take(4).map(|b| format!("{b:02x}")).collect();
	let rel = format!("assets/web/{stem}-{hash}.{ext}");
	let path = dir.join(&rel);
	std::fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
	std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
	let size = dims(&bytes).map(|(w, h)| format!("{w}×{h} px, ")).unwrap_or_default();
	Ok(format!(
		"Saved {rel} ({size}{} KB) from {fin}. In a slide file use src=\"../{rel}\" and keep its aspect ratio (object-fit). Add a source line for it (see Writing rules).",
		(bytes.len() + 1023) / 1024
	))
}

/// github.com 의 파일 페이지(blob) 주소 → 원본 파일 주소
fn github_raw(url: &str) -> String {
	let Some(rest) = url.strip_prefix("https://github.com/") else { return url.to_string() };
	let parts: Vec<&str> = rest.splitn(4, '/').collect();
	if parts.len() == 4 && parts[2] == "blob" {
		let path = parts[3].split(['?', '#']).next().unwrap_or("");
		return format!("https://raw.githubusercontent.com/{}/{}/{}", parts[0], parts[1], path);
	}
	url.to_string()
}

/// 받아도 되는 주소: http(s) 이고 이 PC · 사설망이 아닌 곳
fn public(u: &reqwest::Url) -> Result<(), String> {
	if !matches!(u.scheme(), "http" | "https") {
		return Err("Only http and https addresses are downloaded.".into());
	}
	let host = u.host_str().unwrap_or("").trim_start_matches('[').trim_end_matches(']').to_ascii_lowercase();
	let local = Err("Addresses on this PC or a private network are not downloaded.".to_string());
	if host.is_empty() || host == "localhost" || host.ends_with(".localhost") || host.ends_with(".local") || host.ends_with(".internal") {
		return local;
	}
	match host.parse::<IpAddr>() {
		Ok(IpAddr::V4(ip)) if ip.is_private() || ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() || ip.is_broadcast() || ip.octets()[0] == 100 && (ip.octets()[1] & 0xc0) == 64 => local,
		Ok(IpAddr::V6(ip)) if ip.is_loopback() || ip.is_unspecified() || (ip.segments()[0] & 0xfe00) == 0xfc00 || (ip.segments()[0] & 0xffc0) == 0xfe80 || ip.to_ipv4_mapped().is_some() => local,
		_ => Ok(()),
	}
}

/// 머리 바이트로 그림 종류
fn kind(b: &[u8]) -> Option<&'static str> {
	if b.starts_with(b"\x89PNG\r\n\x1a\n") {
		Some("png")
	} else if b.starts_with(&[0xFF, 0xD8, 0xFF]) {
		Some("jpg")
	} else if b.starts_with(b"GIF87a") || b.starts_with(b"GIF89a") {
		Some("gif")
	} else if b.len() > 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" {
		Some("webp")
	} else {
		None
	}
}

/// 가로 · 세로 (PNG · GIF · JPEG · WebP). 못 읽으면 None
fn dims(b: &[u8]) -> Option<(u32, u32)> {
	let be16 = |i: usize| Some(u16::from_be_bytes([*b.get(i)?, *b.get(i + 1)?]) as u32);
	let le16 = |i: usize| Some(u16::from_le_bytes([*b.get(i)?, *b.get(i + 1)?]) as u32);
	let be32 = |i: usize| Some(u32::from_be_bytes([*b.get(i)?, *b.get(i + 1)?, *b.get(i + 2)?, *b.get(i + 3)?]));
	match kind(b)? {
		"png" => Some((be32(16)?, be32(20)?)),
		"gif" => Some((le16(6)?, le16(8)?)),
		"jpg" => {
			let mut i = 2;
			while i + 9 < b.len() {
				if b[i] != 0xFF {
					return None;
				}
				let m = b[i + 1];
				if (0xC0..=0xCF).contains(&m) && m != 0xC4 && m != 0xC8 && m != 0xCC {
					return Some((be16(i + 7)?, be16(i + 5)?));
				}
				i += 2 + be16(i + 2)? as usize;
			}
			None
		}
		"webp" => match b.get(12..16)? {
			b"VP8X" => {
				let w = 1 + (b[24] as u32 | (b[25] as u32) << 8 | (b[26] as u32) << 16);
				let h = 1 + (*b.get(27)? as u32 | (*b.get(28)? as u32) << 8 | (*b.get(29)? as u32) << 16);
				Some((w, h))
			}
			b"VP8 " => Some((le16(26)? & 0x3fff, le16(28)? & 0x3fff)),
			b"VP8L" => {
				let v = u32::from_le_bytes([*b.get(21)?, *b.get(22)?, *b.get(23)?, *b.get(24)?]);
				Some(((v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1))
			}
			_ => None,
		},
		_ => None,
	}
}

/// 파일 이름 줄기: Claude 가 준 이름, 없으면 주소 끝. 영소문자 · 숫자 · - 만, 40자까지
fn stem_of(name: &str, url: &str) -> String {
	let from_url = url.split(['?', '#']).next().unwrap_or("").rsplit('/').next().unwrap_or("");
	let raw = if name.trim().is_empty() { from_url } else { name };
	let raw = raw.rsplit_once('.').filter(|(a, e)| !a.is_empty() && e.len() <= 4).map(|(a, _)| a).unwrap_or(raw);
	let mut s = String::new();
	for c in raw.chars() {
		let c = c.to_ascii_lowercase();
		if c.is_ascii_alphanumeric() {
			s.push(c);
		} else if !s.ends_with('-') && !s.is_empty() {
			s.push('-');
		}
	}
	let s: String = s.trim_end_matches('-').chars().take(40).collect();
	let s = s.trim_end_matches('-').to_string();
	if s.is_empty() { "image".into() } else { s }
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn github_file_pages_become_raw_addresses() {
		assert_eq!(github_raw("https://github.com/o/r/blob/main/docs/a b.png?raw=true"), "https://raw.githubusercontent.com/o/r/main/docs/a b.png");
		assert_eq!(github_raw("https://github.com/o/r"), "https://github.com/o/r");
		assert_eq!(github_raw("https://example.com/x.png"), "https://example.com/x.png");
	}

	#[test]
	fn refuses_this_pc_and_private_networks() {
		let ok = |s: &str| public(&reqwest::Url::parse(s).unwrap()).is_ok();
		assert!(ok("https://raw.githubusercontent.com/a.png"));
		assert!(ok("http://8.8.8.8/a.png"));
		for s in ["http://localhost:1420/a.png", "http://127.0.0.1/a", "http://10.0.0.5/a", "http://192.168.1.2/a", "http://169.254.169.254/latest", "http://[::1]/a", "http://[fd00::1]/a", "http://printer.local/a", "file:///C:/a.png", "http://100.64.0.1/a"] {
			assert!(!ok(s), "{s}");
		}
	}

	#[test]
	fn knows_pictures_by_their_first_bytes_and_reads_their_size() {
		let mut png = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
		png.extend_from_slice(&1200u32.to_be_bytes());
		png.extend_from_slice(&630u32.to_be_bytes());
		assert_eq!(kind(&png), Some("png"));
		assert_eq!(dims(&png), Some((1200, 630)));
		let gif = b"GIF89a\x40\x01\xf0\x00".to_vec();
		assert_eq!(dims(&gif), Some((320, 240)));
		// JPEG: SOI, APP0(길이 4), SOF0(높이 480 · 너비 640)
		let jpg = [0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0, 0xFF, 0xC0, 0, 17, 8, 0x01, 0xE0, 0x02, 0x80, 3, 0, 0, 0, 0];
		assert_eq!(dims(&jpg), Some((640, 480)));
		assert_eq!(kind(b"<svg xmlns=..."), None);
		assert_eq!(kind(b"<!doctype html>"), None);
	}

	#[test]
	fn names_files_from_the_address_safely() {
		assert_eq!(stem_of("", "https://x.com/img/Screen Shot 2024.PNG?raw=1"), "screen-shot-2024");
		assert_eq!(stem_of("메인 화면", "https://x.com/a.png"), "image");
		assert_eq!(stem_of("dashboard", "https://x.com/a.png"), "dashboard");
		assert_eq!(stem_of("", "https://x.com/../../evil"), "evil");
	}
}

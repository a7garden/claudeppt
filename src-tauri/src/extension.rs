// 추가 기능(확장) 꾸러미: 깔린 폴더 목록 · .deckox 받기(검사 → 사용자 승인 → 깔기) · 지우기 · .deckox 로 묶기.
//
// 자리      <앱 데이터>/extensions/<id>/manifest.json + main.js + 그 밖의 파일
// 받기      ext_stage 가 .deckox(zip)를 extensions/.staging/<토큰> 에 풀고 manifest 를 돌려준다. 화면이 권한을 보여 주고
//           사용자가 승인하면 ext_accept 가 제자리로 옮긴다(같은 id 가 있으면 바꿔 단다). 거절하면 ext_discard.
//           승인 전에는 깔린 목록(ext_list)에 들지 않는다: 풀기만 한 꾸러미의 코드가 돌 길이 없다
// 코드      여기서는 돌리지 않는다. 화면(src/lib/extHost.ts)이 격리된 iframe 안의 작업자(worker)에서 돌린다
//
// id 는 폴더 이름이 되므로 영문 소문자 · 숫자 · . _ - 만 받는다 (화면 extensions.ts validId 와 같은 규칙)
// 2026.12.01 : 처음 만들었다. 꾸러미 크기 20MB · 파일 500개는 슬라이드 조각 · 그림 몇 개를 담기에 넉넉한 값으로 정했다

use crate::{Res, err};
use serde::Serialize;
use serde_json::Value;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub const FORMAT: &str = "decko-extension/1";
const MAX_BYTES: u64 = 20 * 1024 * 1024;
const MAX_FILES: usize = 500;

fn root(app: &AppHandle) -> Res<PathBuf> {
	let d = app.path().app_data_dir().map_err(err)?.join("extensions");
	std::fs::create_dir_all(&d).map_err(err)?;
	Ok(d)
}

pub fn valid_id(id: &str) -> bool {
	let b = id.as_bytes();
	(2..=64).contains(&b.len())
		&& b.iter().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, b'.' | b'_' | b'-'))
		&& b[0].is_ascii_alphanumeric()
		&& b[b.len() - 1].is_ascii_alphanumeric()
		&& !id.contains("..")
}

/// 깔린 폴더: 폴더 이름과 manifest 의 id 가 다르면 쓰지 않는다 (지우기 · 묶기가 폴더 이름으로 찾는다)
fn read_manifest(dir: &Path) -> Res<Value> {
	let text = std::fs::read_to_string(dir.join("manifest.json")).map_err(|_| "manifest.json 이 없다".to_string())?;
	let v: Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|e| format!("manifest.json 을 읽지 못했다: {e}"))?;
	if v["format"].as_str() != Some(FORMAT) {
		return Err(format!("manifest.json 의 format 이 {FORMAT} 가 아니다"));
	}
	let id = v["id"].as_str().unwrap_or("");
	if !valid_id(id) {
		return Err(format!("쓸 수 없는 id: {id:?} (영문 소문자 · 숫자 · . _ - 2~64자)"));
	}
	Ok(v)
}

#[derive(Serialize)]
pub struct Item {
	id: String,
	dir: String,
	manifest: Option<Value>,
	error: Option<String>,
}

#[tauri::command]
pub fn ext_root(app: AppHandle) -> Res<String> {
	Ok(root(&app)?.to_string_lossy().into())
}

#[tauri::command]
pub fn ext_list(app: AppHandle) -> Res<Vec<Item>> {
	let r = root(&app)?;
	let mut out = vec![];
	for e in std::fs::read_dir(&r).map_err(err)?.flatten() {
		let p = e.path();
		let name = e.file_name().to_string_lossy().to_string();
		if !p.is_dir() || name.starts_with('.') {
			continue;
		}
		let (manifest, error) = match read_manifest(&p) {
			Ok(v) if v["id"].as_str() == Some(name.as_str()) => (Some(v), None),
			Ok(v) => (None, Some(format!("폴더 이름({name})과 id({})가 다르다", v["id"].as_str().unwrap_or("")))),
			Err(e) => (None, Some(e)),
		};
		out.push(Item { id: name, dir: p.to_string_lossy().into(), manifest, error });
	}
	out.sort_by(|a, b| a.id.cmp(&b.id));
	Ok(out)
}

#[derive(Serialize)]
pub struct Staged {
	token: String,
	manifest: Value,
	/** 같은 id 가 이미 깔려 있으면 그것의 manifest: 화면이 「업데이트」와 늘어난 권한을 보인다 */
	installed: Option<Value>,
}

/// .deckox 를 풀어 검사만 한다. 꾸러미가 폴더 하나를 통째로 담았으면(manifest 가 그 안에) 그 폴더를 꾸러미 뿌리로 본다
#[tauri::command(async)]
pub fn ext_stage(app: AppHandle, file: String) -> Res<Staged> {
	let r = root(&app)?;
	let token = uuid::Uuid::new_v4().simple().to_string();
	let stage = r.join(".staging").join(&token);
	let done = unzip(Path::new(&file), &stage).and_then(|_| {
		let base = package_root(&stage)?;
		// 옛 앱용 꾸러미(.cppx)도 받는다 (legacy.rs)
		crate::legacy::extension(&base);
		let manifest = read_manifest(&base)?;
		if base != stage {
			// 뿌리를 한 단계 올린다: accept 가 토큰 폴더를 그대로 옮긴다
			let tmp = r.join(".staging").join(format!("{token}-in"));
			std::fs::rename(&base, &tmp).map_err(err)?;
			std::fs::remove_dir_all(&stage).map_err(err)?;
			std::fs::rename(&tmp, &stage).map_err(err)?;
		}
		Ok(manifest)
	});
	match done {
		Ok(manifest) => {
			let id = manifest["id"].as_str().unwrap_or("").to_string();
			let installed = read_manifest(&r.join(&id)).ok();
			Ok(Staged { token, manifest, installed })
		}
		Err(e) => {
			let _ = std::fs::remove_dir_all(&stage);
			Err(e)
		}
	}
}

fn package_root(stage: &Path) -> Res<PathBuf> {
	if stage.join("manifest.json").is_file() {
		return Ok(stage.to_path_buf());
	}
	let dirs: Vec<PathBuf> = std::fs::read_dir(stage).map_err(err)?.flatten().map(|e| e.path()).collect();
	match dirs.as_slice() {
		[one] if one.is_dir() && one.join("manifest.json").is_file() => Ok(one.clone()),
		_ => Err("꾸러미 안에 manifest.json 이 없다".into()),
	}
}

fn unzip(file: &Path, dest: &Path) -> Res<()> {
	let mut za = zip::ZipArchive::new(std::fs::File::open(file).map_err(err)?).map_err(|_| "추가 기능 파일(.deckox)이 아니다".to_string())?;
	if za.len() > MAX_FILES {
		return Err(format!("파일이 너무 많다 ({} > {MAX_FILES})", za.len()));
	}
	let mut total = 0u64;
	for i in 0..za.len() {
		let mut f = za.by_index(i).map_err(err)?;
		// enclosed_name: ../ · 절대 경로로 꾸러미 밖에 쓰는 항목은 건너뛴다
		let Some(name) = f.enclosed_name() else { continue };
		let p = dest.join(name);
		if f.is_dir() {
			std::fs::create_dir_all(&p).map_err(err)?;
			continue;
		}
		// 적힌 크기를 믿지 않고 읽은 만큼 센다: 압축 폭탄
		let mut buf = vec![];
		let n = (&mut f).take(MAX_BYTES - total + 1).read_to_end(&mut buf).map_err(err)? as u64;
		total += n;
		if total > MAX_BYTES {
			return Err("꾸러미가 너무 크다 (풀면 20MB 넘음)".into());
		}
		if let Some(d) = p.parent() {
			std::fs::create_dir_all(d).map_err(err)?;
		}
		std::fs::write(&p, buf).map_err(err)?;
	}
	Ok(())
}

fn staged(app: &AppHandle, token: &str) -> Res<PathBuf> {
	if token.is_empty() || !token.chars().all(|c| c.is_ascii_hexdigit()) {
		return Err("잘못된 토큰".into());
	}
	let p = root(app)?.join(".staging").join(token);
	if !p.is_dir() {
		return Err("받은 꾸러미가 없다 (이미 깔았거나 버렸다)".into());
	}
	Ok(p)
}

/// 승인한 꾸러미를 제자리로. 같은 id 가 있으면 옛것을 비켜 두었다가 새것이 자리를 잡은 뒤 지운다: 옮기다 실패해도 옛것이 남는다.
/// 옛것의 data/ (그 추가 기능이 남긴 값)는 새것으로 옮겨 준다
#[tauri::command(async)]
pub fn ext_accept(app: AppHandle, token: String) -> Res<String> {
	let src = staged(&app, &token)?;
	let id = read_manifest(&src)?["id"].as_str().unwrap_or("").to_string();
	let r = root(&app)?;
	let dest = r.join(&id);
	let old = r.join(".staging").join(format!("{token}-old"));
	if dest.exists() {
		std::fs::rename(&dest, &old).map_err(|e| format!("깔린 추가 기능을 비키지 못했다 (파일이 열려 있나?): {e}"))?;
	}
	if let Err(e) = std::fs::rename(&src, &dest) {
		if old.exists() {
			let _ = std::fs::rename(&old, &dest);
		}
		return Err(err(e));
	}
	if old.join("data").is_dir() && !dest.join("data").exists() {
		let _ = std::fs::rename(old.join("data"), dest.join("data"));
	}
	let _ = std::fs::remove_dir_all(&old);
	Ok(id)
}

#[tauri::command(async)]
pub fn ext_discard(app: AppHandle, token: String) -> Res<()> {
	let p = staged(&app, &token)?;
	std::fs::remove_dir_all(p).map_err(err)
}

fn installed(app: &AppHandle, id: &str) -> Res<PathBuf> {
	if !valid_id(id) {
		return Err(format!("쓸 수 없는 id: {id:?}"));
	}
	let p = root(app)?.join(id);
	if !p.is_dir() {
		return Err(format!("깔린 추가 기능이 없다: {id}"));
	}
	Ok(p)
}

#[tauri::command(async)]
pub fn ext_remove(app: AppHandle, id: String) -> Res<()> {
	std::fs::remove_dir_all(installed(&app, &id)?).map_err(err)
}

/// .deckox 로 묶는다: 남에게 줄 꾸러미라 이 PC 에서만 쓰는 것(data/ 그 추가 기능이 남긴 값 · .decko/ Claude 로 만들 때의 임시 파일)은 뺀다
#[tauri::command(async)]
pub fn ext_pack(app: AppHandle, id: String, out: String) -> Res<()> {
	let base = installed(&app, &id)?;
	read_manifest(&base)?;
	let file = std::fs::File::create(&out).map_err(err)?;
	let mut zw = zip::ZipWriter::new(file);
	let opt = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
	let mut stack = vec![base.clone()];
	while let Some(d) = stack.pop() {
		for e in std::fs::read_dir(&d).map_err(err)?.flatten() {
			let p = e.path();
			let rel = p.strip_prefix(&base).unwrap().to_string_lossy().replace('\\', "/");
			if rel == "data" || rel == ".decko" || rel.starts_with("data/") || rel.starts_with(".decko/") {
				continue;
			}
			if p.is_dir() {
				stack.push(p);
			} else {
				zw.start_file(rel, opt).map_err(err)?;
				let mut buf = vec![];
				std::fs::File::open(&p).map_err(err)?.read_to_end(&mut buf).map_err(err)?;
				zw.write_all(&buf).map_err(err)?;
			}
		}
	}
	zw.finish().map_err(err)?;
	Ok(())
}

#[cfg(test)]
mod tests {
	use super::{package_root, unzip, valid_id};
	use std::io::Write;

	fn zip_of(entries: &[(&str, &str)]) -> std::path::PathBuf {
		let p = std::env::temp_dir().join(format!("deckox-test-{}.deckox", uuid::Uuid::new_v4().simple()));
		let mut zw = zip::ZipWriter::new(std::fs::File::create(&p).unwrap());
		for (name, body) in entries {
			zw.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
			zw.write_all(body.as_bytes()).unwrap();
		}
		zw.finish().unwrap();
		p
	}

	/// 폴더째 묶은 꾸러미는 그 폴더를 뿌리로 · 꾸러미 밖으로 나가는 항목(../)은 쓰지 않는다
	#[test]
	fn unpack() {
		let z = zip_of(&[("slide-numbers/manifest.json", "{}"), ("slide-numbers/main.js", "x"), ("../escape.txt", "no")]);
		let dest = std::env::temp_dir().join(format!("deckox-out-{}", uuid::Uuid::new_v4().simple()));
		unzip(&z, &dest).unwrap();
		assert_eq!(package_root(&dest).unwrap(), dest.join("slide-numbers"));
		assert!(!dest.parent().unwrap().join("escape.txt").exists());
		let bare = zip_of(&[("readme.txt", "x")]);
		let dest2 = dest.with_extension("2");
		unzip(&bare, &dest2).unwrap();
		assert!(package_root(&dest2).is_err(), "manifest 가 없으면 받지 않는다");
		assert!(unzip(&dest.join("slide-numbers").join("main.js"), &dest.with_extension("3")).is_err(), "zip 이 아니면 받지 않는다");
		for p in [&dest, &dest2] {
			let _ = std::fs::remove_dir_all(p);
		}
		let _ = std::fs::remove_file(z);
		let _ = std::fs::remove_file(bare);
	}

	#[test]
	fn ids() {
		for ok in ["slide-numbers", "com.example.tool", "a1", "x_y"] {
			assert!(valid_id(ok), "{ok}");
		}
		for bad in ["", "a", "Slide", "-a", "a-", "a..b", "../x", "a/b", "a\\b", "가나", ".hidden", "con:"] {
			assert!(!valid_id(bad), "{bad}");
		}
	}
}

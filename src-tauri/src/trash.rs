// 앱 휴지통 (2026.12.03) : 처음 화면에서 지운 프레젠테이션을 앱 안에 모아 두고, 복원하거나 영구 삭제한다.
//   전에는 Windows 휴지통으로 보냈다. 앱에서는 무엇을 지웠는지 보이지 않았고, 되살리려면 탐색기 휴지통을 열어 폴더 이름으로 찾아야 했다.
//   되살려도 앱의 폴더 · 즐겨찾기 자리는 잃었다.
//
//   자리      <앱 데이터>/trash/<id>/ 가 옮겨 온 프레젠테이션 폴더 그대로(.git 판 이력까지), <id>.json 이 원래 경로 · 지운 때 · 화면이 맡긴 값(keep)
//            저장 폴더가 아니라 앱 데이터에 두는 것은 설정에서 저장 폴더를 바꿔도 휴지통이 따라 사라지지 않게
//   keep     화면이 정해 맡기는 값 (폴더 · 즐겨찾기 · 최근 목록 자리). 여기서는 읽지 않고 복원할 때 돌려준다
//   옮기기    같은 드라이브면 이름 바꾸기 한 번 · 다른 드라이브면 복사한 뒤 원본을 지운다 (move_dir)
//
//   deck_trash     프레젠테이션 → 휴지통
//   trash_list     휴지통 목록 (지운 때 최근 것부터)
//   trash_restore  휴지통 → 원래 자리 (같은 이름이 있으면 「이름 2」 · 원래 드라이브가 없으면 저장 폴더)
//   trash_purge    영구 삭제

use crate::{AppState, Res, err};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Serialize, Deserialize)]
struct Meta {
	dir: String,
	at: i64,
	#[serde(default)]
	keep: Value,
}

#[derive(Serialize)]
pub struct TrashItem {
	id: String,
	/// 원래 경로
	dir: String,
	/// 휴지통 안 경로 (첫 쪽 미리보기를 이 폴더에서 읽는다)
	path: String,
	deck: Value,
	/// 지운 때 (ms)
	at: i64,
	keep: Value,
}

fn bin(app: &AppHandle) -> Res<PathBuf> {
	let d = app.path().app_data_dir().map_err(err)?.join("trash");
	std::fs::create_dir_all(&d).map_err(err)?;
	Ok(d)
}

/// 화면이 넘긴 id 가 휴지통 밖을 가리키지 못하게: 숫자 · 영문 소문자 · - 만
fn checked(id: &str) -> Res<&str> {
	if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit() || c.is_ascii_lowercase() || c == '-') {
		return Err("휴지통 항목 이름이 틀렸다".into());
	}
	Ok(id)
}

/// 그 폴더를 쥔 감시를 끈다. 감시가 폴더 핸들을 쥐고 있으면 옮기기 · 지우기가 「사용 중」으로 막힌다 (미리보기 카드가 잠깐 연 프레젠테이션도 id 는 남는다)
fn unwatch(app: &AppHandle, root: &Path) {
	let state = app.state::<AppState>();
	let ids: Vec<String> = state.projects.lock().unwrap().iter().filter(|(_, p)| p.as_path() == root).map(|(id, _)| id.clone()).collect();
	let mut ws = state.watchers.lock().unwrap();
	for id in &ids {
		ws.remove(id);
	}
}

fn now_ms() -> i64 {
	std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

/// 프레젠테이션 폴더를 앱 휴지통으로 옮긴다. deck.json 이 있는 폴더만 받는다. 화면이 다른 경로를 넘겨도 아무 폴더나 옮기지 못하게
#[tauri::command(async)]
pub fn deck_trash(app: AppHandle, dir: String, keep: Value) -> Res<TrashItem> {
	let root = PathBuf::from(&dir);
	if !root.is_dir() || !root.join("deck.json").is_file() {
		return Err("deck.json 이 없는 폴더다".into());
	}
	unwatch(&app, &root);
	let bin = bin(&app)?;
	let at = now_ms();
	let id = format!("{at}-{}", &uuid::Uuid::new_v4().simple().to_string()[..6]);
	let dest = bin.join(&id);
	// 기록을 먼저 쓴다. 옮긴 뒤 쓰다 끊기면 원래 경로를 모르는 폴더가 휴지통에 남는다
	let meta = bin.join(format!("{id}.json"));
	std::fs::write(&meta, serde_json::to_string(&Meta { dir: dir.clone(), at, keep: keep.clone() }).map_err(err)?).map_err(err)?;
	if let Err(e) = move_dir(&root, &dest) {
		if !dest.exists() {
			let _ = std::fs::remove_file(&meta);
		}
		return Err(e);
	}
	let deck = read_deck(&dest);
	Ok(TrashItem { id, dir, path: dest.to_string_lossy().into(), deck, at, keep })
}

#[tauri::command(async)]
pub fn trash_list(app: AppHandle) -> Res<Vec<TrashItem>> {
	let bin = bin(&app)?;
	let mut out = vec![];
	for e in std::fs::read_dir(&bin).map_err(err)?.flatten() {
		let p = e.path();
		if p.extension().is_none_or(|x| x != "json") {
			continue;
		}
		let Some(id) = p.file_stem().and_then(|s| s.to_str()).map(str::to_string) else { continue };
		let Ok(meta) = std::fs::read_to_string(&p).map_err(err).and_then(|s| serde_json::from_str::<Meta>(&s).map_err(err)) else { continue };
		let path = bin.join(&id);
		// 옮기다 끊긴 기록 (폴더가 없다) 은 건너뛴다
		if !path.join("deck.json").is_file() {
			continue;
		}
		out.push(TrashItem { id, dir: meta.dir, deck: read_deck(&path), path: path.to_string_lossy().into(), at: meta.at, keep: meta.keep });
	}
	out.sort_by(|a, b| b.at.cmp(&a.at));
	Ok(out)
}

/// 원래 자리로 되돌리고 되돌린 경로를 돌려준다. 그 자리에 이미 같은 이름이 있으면 「이름 2」,
/// 원래 드라이브 · 폴더를 만들 수 없으면(빼 둔 USB 등) 저장 폴더(fallback) 아래로
#[tauri::command(async)]
pub fn trash_restore(app: AppHandle, id: String, fallback: String) -> Res<String> {
	let id = checked(&id)?;
	let bin = bin(&app)?;
	let src = bin.join(id);
	let meta_p = bin.join(format!("{id}.json"));
	let meta: Meta = serde_json::from_str(&std::fs::read_to_string(&meta_p).map_err(|_| "휴지통에 없는 항목이다".to_string())?).map_err(err)?;
	if !src.is_dir() {
		return Err("휴지통에 없는 항목이다".into());
	}
	let orig = PathBuf::from(&meta.dir);
	let name = orig.file_name().map(|s| s.to_os_string()).unwrap_or_else(|| id.into());
	let parent = orig.parent().filter(|p| p.is_dir() || std::fs::create_dir_all(p).is_ok()).map(Path::to_path_buf).unwrap_or_else(|| PathBuf::from(&fallback));
	std::fs::create_dir_all(&parent).map_err(err)?;
	let target = free(&parent.join(name));
	unwatch(&app, &src);
	move_dir(&src, &target)?;
	let _ = std::fs::remove_file(meta_p);
	Ok(target.to_string_lossy().into())
}

#[tauri::command(async)]
pub fn trash_purge(app: AppHandle, id: String) -> Res<()> {
	let id = checked(&id)?;
	let bin = bin(&app)?;
	let src = bin.join(id);
	unwatch(&app, &src);
	remove_all(&src)?;
	let _ = std::fs::remove_file(bin.join(format!("{id}.json")));
	Ok(())
}

fn read_deck(dir: &Path) -> Value {
	std::fs::read_to_string(dir.join("deck.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null)
}

/// 없는 이름을 고른다. 있으면 「이름 2」 「이름 3」 (unpack_deck 과 같은 꼴)
fn free(p: &Path) -> PathBuf {
	if !p.exists() {
		return p.to_path_buf();
	}
	let base = p.to_string_lossy().to_string();
	(2..).map(|n| PathBuf::from(format!("{base} {n}"))).find(|x| !x.exists()).unwrap()
}

/// 폴더를 옮긴다. 다른 드라이브라 이름 바꾸기가 안 될 때만 복사하고 원본을 지운다.
/// 「사용 중」 같은 다른 실패에 복사로 넘어가지 않는 것은 원본을 지우다 반쯤 남기지 않게
fn move_dir(from: &Path, to: &Path) -> Res<()> {
	match std::fs::rename(from, to) {
		Ok(()) => Ok(()),
		Err(e) if is_cross_device(&e) => {
			if let Err(e) = copy_dir(from, to) {
				let _ = remove_all(to);
				return Err(format!("복사하지 못했다: {e}"));
			}
			remove_all(from).map_err(|e| format!("옮겼지만 원래 폴더를 다 지우지 못했다: {e}"))
		}
		Err(e) => Err(if e.kind() == std::io::ErrorKind::PermissionDenied { "폴더를 쓰는 프로그램이 있어 옮기지 못했다. 그 폴더를 연 탐색기 · 편집기를 닫고 다시 해 보세요".into() } else { e.to_string() }),
	}
}

fn is_cross_device(e: &std::io::Error) -> bool {
	// Windows ERROR_NOT_SAME_DEVICE · 유닉스 EXDEV
	matches!(e.raw_os_error(), Some(17) if cfg!(windows)) || matches!(e.raw_os_error(), Some(18) if !cfg!(windows))
}

fn copy_dir(from: &Path, to: &Path) -> std::io::Result<()> {
	std::fs::create_dir_all(to)?;
	for e in std::fs::read_dir(from)? {
		let e = e?;
		let (src, dst) = (e.path(), to.join(e.file_name()));
		if e.file_type()?.is_dir() { copy_dir(&src, &dst)? } else { std::fs::copy(&src, &dst).map(|_| ())? }
	}
	Ok(())
}

/// 폴더를 통째로 지운다. git 이 쓴 개체 파일은 읽기 전용이라 Windows 에서 remove_dir_all 이 막힌다. 그때는 읽기 전용을 풀고 다시 한다
fn remove_all(p: &Path) -> Res<()> {
	if !p.exists() || std::fs::remove_dir_all(p).is_ok() {
		return Ok(());
	}
	writable(p);
	std::fs::remove_dir_all(p).map_err(err)
}

#[allow(clippy::permissions_set_readonly_false)]
fn writable(p: &Path) {
	let Ok(rd) = std::fs::read_dir(p) else { return };
	for e in rd.flatten() {
		let q = e.path();
		if let Ok(m) = std::fs::symlink_metadata(&q) {
			if m.is_dir() {
				writable(&q);
			} else if m.permissions().readonly() {
				let mut perm = m.permissions();
				perm.set_readonly(false);
				let _ = std::fs::set_permissions(&q, perm);
			}
		}
	}
}

#[cfg(test)]
mod tests {
	use super::*;

	fn tmp(name: &str) -> PathBuf {
		let d = std::env::temp_dir().join(format!("cppt-trash-{name}-{}", uuid::Uuid::new_v4().simple()));
		std::fs::create_dir_all(&d).unwrap();
		d
	}

	#[test]
	fn id_must_stay_inside_bin() {
		assert!(checked("1733200000000-ab12cd").is_ok());
		for bad in ["", "..", "../x", "a/b", "a\\b", "C:", "ABC"] {
			assert!(checked(bad).is_err(), "{bad}");
		}
	}

	#[test]
	fn free_name_adds_number() {
		let d = tmp("free");
		let p = d.join("보고");
		assert_eq!(free(&p), p);
		std::fs::create_dir(&p).unwrap();
		assert_eq!(free(&p), d.join("보고 2"));
		std::fs::create_dir(d.join("보고 2")).unwrap();
		assert_eq!(free(&p), d.join("보고 3"));
		remove_all(&d).unwrap();
	}

	#[test]
	fn copy_then_remove_readonly_tree() {
		let d = tmp("copy");
		let src = d.join("src");
		std::fs::create_dir_all(src.join(".git/objects/ab")).unwrap();
		std::fs::write(src.join("deck.json"), "{}").unwrap();
		let obj = src.join(".git/objects/ab/cdef");
		std::fs::write(&obj, "x").unwrap();
		let mut perm = std::fs::metadata(&obj).unwrap().permissions();
		perm.set_readonly(true);
		std::fs::set_permissions(&obj, perm).unwrap();
		let dst = d.join("dst");
		copy_dir(&src, &dst).unwrap();
		assert_eq!(std::fs::read_to_string(dst.join(".git/objects/ab/cdef")).unwrap(), "x");
		remove_all(&src).unwrap();
		assert!(!src.exists());
		move_dir(&dst, &src).unwrap();
		assert!(src.join("deck.json").is_file() && !dst.exists());
		remove_all(&d).unwrap();
	}
}

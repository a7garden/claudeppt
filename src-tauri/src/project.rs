// 앱 설정 · 프로젝트 열고 닫기 · 저장 폴더(덱 폴더 모음) · 한 파일 묶음(.decko) 내보내기와 풀기.
//
// 프로젝트 = deck.json 이 있는 폴더 하나. 파일 꼴은 화면 쪽 src/lib/deck.ts 머리말에 적었다.
// .decko 는 그 폴더를 zip 으로 묶은 것 — 주고받거나 보관할 때 쓴다. 판 이력(.git)까지 함께 담긴다.

use crate::{AppState, Res, err, watch};
use serde::Serialize;
use serde_json::Value;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, State};

#[derive(Serialize)]
pub struct Paths {
	data: String,
	library: String,
}

fn data_dir(app: &AppHandle) -> Res<PathBuf> {
	let d = app.path().app_data_dir().map_err(err)?;
	std::fs::create_dir_all(&d).map_err(err)?;
	Ok(d)
}

#[tauri::command]
pub fn app_paths(app: AppHandle) -> Res<Paths> {
	let lib = crate::legacy::library(&dirs::document_dir().unwrap_or_else(|| dirs::home_dir().unwrap_or_default()));
	Ok(Paths { data: data_dir(&app)?.to_string_lossy().into(), library: lib.to_string_lossy().into() })
}

/// 설정은 화면 쪽이 모양을 정한다 — 여기서는 JSON 한 덩이로 읽고 쓰기만 한다.
#[tauri::command]
pub fn settings_load(app: AppHandle) -> Res<Value> {
	let p = data_dir(&app)?.join("settings.json");
	Ok(std::fs::read_to_string(p).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null))
}

#[tauri::command]
pub fn settings_save(app: AppHandle, value: Value) -> Res<()> {
	let p = data_dir(&app)?.join("settings.json");
	let tmp = p.with_extension("json.tmp");
	std::fs::write(&tmp, serde_json::to_string_pretty(&value).map_err(err)?).map_err(err)?;
	std::fs::rename(tmp, p).map_err(err)
}

/// 프로젝트를 deck:// 에 올리고 폴더 감시를 건다. 같은 폴더면 같은 id 를 돌려준다.
#[tauri::command]
pub fn project_open(app: AppHandle, state: State<AppState>, dir: String) -> Res<String> {
	let root = PathBuf::from(&dir);
	if !root.join("deck.json").exists() {
		return Err("deck.json 이 없는 폴더다".into());
	}
	let id = {
		let mut map = state.projects.lock().unwrap();
		if let Some((id, _)) = map.iter().find(|(_, p)| **p == root) {
			id.clone()
		} else {
			let id = uuid::Uuid::new_v4().simple().to_string()[..10].to_string();
			map.insert(id.clone(), root.clone());
			id
		}
	};
	let mut ws = state.watchers.lock().unwrap();
	match ws.get_mut(&id) {
		Some((_, n)) => *n += 1,
		None => {
			ws.insert(id.clone(), (watch::start(app, id.clone(), root)?, 1));
		}
	}
	Ok(id)
}

/// 연 수를 하나 뺀다 — 같은 폴더를 연 다른 곳(화면 · 처음 화면 카드 · CLI)이 남아 있으면 감시를 그대로 둔다
#[tauri::command]
pub fn project_close(state: State<AppState>, id: String) -> Res<()> {
	let mut ws = state.watchers.lock().unwrap();
	if let Some((_, n)) = ws.get_mut(&id) {
		*n = n.saturating_sub(1);
		if *n == 0 {
			ws.remove(&id);
		}
	}
	Ok(())
}

#[derive(Serialize)]
pub struct LibItem {
	dir: String,
	deck: Value,
	modified: i64,
}

/// 저장 폴더 바로 아래에서 deck.json 이 있는 폴더를 찾는다.
#[tauri::command(async)]
pub fn library_list(dir: String) -> Res<Vec<LibItem>> {
	let mut out = vec![];
	let Ok(rd) = std::fs::read_dir(&dir) else { return Ok(out) };
	for e in rd.flatten() {
		let p = e.path();
		let f = p.join("deck.json");
		let Ok(text) = std::fs::read_to_string(&f) else { continue };
		let deck = serde_json::from_str(&text).unwrap_or(Value::Null);
		let modified = std::fs::metadata(&f).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0);
		out.push(LibItem { dir: p.to_string_lossy().into(), deck, modified });
	}
	out.sort_by(|a, b| b.modified.cmp(&a.modified));
	Ok(out)
}

/// 프로젝트 폴더를 .decko 한 파일로 묶는다. 앱이 쓰는 임시 상태(.decko/run) 는 뺀다.
#[tauri::command(async)]
pub fn pack_deck(dir: String, out: String) -> Res<()> {
	let root = PathBuf::from(&dir);
	let file = std::fs::File::create(&out).map_err(err)?;
	let mut zw = zip::ZipWriter::new(file);
	let opt = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
	let mut stack = vec![root.clone()];
	while let Some(d) = stack.pop() {
		for e in std::fs::read_dir(&d).map_err(err)?.flatten() {
			let p = e.path();
			let rel = p.strip_prefix(&root).unwrap().to_string_lossy().replace('\\', "/");
			if rel.starts_with(".decko/run") {
				continue;
			}
			if p.is_dir() {
				zw.add_directory(format!("{rel}/"), opt).map_err(err)?;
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

/// .decko 를 dest 폴더에 푼다. dest 가 이미 있으면 뒤에 번호를 붙인다. 푼 폴더 경로를 돌려준다.
#[tauri::command(async)]
pub fn unpack_deck(file: String, dest: String) -> Res<String> {
	let mut target = PathBuf::from(&dest);
	let mut n = 2;
	while target.exists() {
		target = PathBuf::from(format!("{dest} {n}"));
		n += 1;
	}
	let mut za = zip::ZipArchive::new(std::fs::File::open(&file).map_err(err)?).map_err(err)?;
	for i in 0..za.len() {
		let mut f = za.by_index(i).map_err(err)?;
		let Some(name) = f.enclosed_name() else { continue };
		let p = target.join(name);
		if f.is_dir() {
			std::fs::create_dir_all(&p).map_err(err)?;
			continue;
		}
		if let Some(d) = p.parent() {
			std::fs::create_dir_all(d).map_err(err)?;
		}
		let mut buf = vec![];
		f.read_to_end(&mut buf).map_err(err)?;
		std::fs::write(&p, buf).map_err(err)?;
	}
	if !target.join("deck.json").exists() {
		return Err("묶음 안에 deck.json 이 없다".into());
	}
	// 풀어 낸 덱은 원본과 다른 덱이다 : 원본의 서명 기록 · 명부를 걷어, 첫 판에서 이 PC 를 승인자로 둔 새 기록을 시작하게 한다.
	// 그대로 두면 같은 덱 id 로 원본 자리를 차지해 팀원에게 이 사본을 내줄 수 있다 (sync.rs register). 팀원과 함께 쓰는 덱은 .deckob 로 받는다
	if target.join(".git").is_dir() {
		let refs = crate::vcs::run(&target, &["for-each-ref", "--format=%(refname)", "refs/decko/chain", "refs/decko/trunk", "refs/decko/pending", "refs/decko/props", "refs/decko/join", "refs/decko/sent", "refs/decko/sent-file", "refs/decko/given", "refs/decko/peers"]).unwrap_or_default();
		for r in refs.lines().filter(|l| !l.is_empty()) {
			let _ = crate::vcs::run(&target, &["update-ref", "-d", r]);
		}
		for f in ["decko-chain.json", "decko-sent.json", "decko-mailbox-seen.json"] {
			let _ = std::fs::remove_file(target.join(".git").join(f));
		}
	}
	Ok(target.to_string_lossy().into())
}

/// 탐색기에서 폴더를 연다. 파일이면 그 폴더를 열고 파일을 골라 둔다.
/// 2026.12.04 : macOS 는 Finder(open, 파일이면 -R 로 골라 둔다), 그 밖은 xdg-open 으로 연다. 전에는 어디서나 explorer 를 불러 macOS 에서 늘 실패했다
#[cfg(not(windows))]
#[tauri::command]
pub fn reveal(path: String) -> Res<()> {
	let p = Path::new(&path);
	#[cfg(target_os = "macos")]
	{
		let mut cmd = std::process::Command::new("open");
		if p.is_file() { cmd.arg("-R"); }
		cmd.arg(p).spawn().map_err(err)?;
	}
	#[cfg(not(target_os = "macos"))]
	{
		let dir = if p.is_file() { p.parent().unwrap_or(p) } else { p };
		std::process::Command::new("xdg-open").arg(dir).spawn().map_err(err)?;
	}
	Ok(())
}

#[cfg(windows)]
#[tauri::command]
pub fn reveal(path: String) -> Res<()> {
	let p = Path::new(&path);
	let mut cmd = std::process::Command::new("explorer");
	if p.is_file() {
		// 2026.12.04 : 경로에 빈칸이 있으면 .arg 가 「"/select,C:\a b\c.pdf"」로 통째 따옴표를 쳐 탐색기가 못 읽고 문서 폴더를 연다.
		// 탐색기는 「/select,"경로"」 꼴만 읽어 따옴표를 직접 붙인다 (경로에 " 는 올 수 없다). 슬래시도 탐색기가 못 읽어 바꾼다
		use std::os::windows::process::CommandExt;
		cmd.raw_arg(select_arg(&path));
	} else {
		cmd.arg(p);
	}
	let before = explorer::windows();
	cmd.spawn().map_err(err)?;
	// 2026.12.04 : 새 탐색기 창은 이미 떠 있는 explorer.exe 가 열어, 앞으로 나올 권한이 없어 앱 뒤에 열리고 작업 표시줄만 깜빡였다
	// (AllowSetForegroundWindow 로 권한을 넘겨도 마찬가지였다). 방금 눌린 앱은 앞 창을 바꿀 수 있어, 새 창을 찾아 직접 앞으로 꺼낸다
	let folder = if p.is_file() { p.parent() } else { Some(p) }.and_then(|d| d.file_name()).map(|n| n.to_string_lossy().into_owned());
	std::thread::spawn(move || explorer::raise(before, folder));
	Ok(())
}

/// 탐색기 창(CabinetWClass) 찾기 · 앞으로 꺼내기
#[cfg(windows)]
mod explorer {
	use std::time::{Duration, Instant};

	type Hwnd = isize;
	#[link(name = "user32")]
	unsafe extern "system" {
		fn EnumWindows(f: extern "system" fn(Hwnd, isize) -> i32, l: isize) -> i32;
		fn GetClassNameW(h: Hwnd, s: *mut u16, n: i32) -> i32;
		fn GetWindowTextW(h: Hwnd, s: *mut u16, n: i32) -> i32;
		fn IsWindowVisible(h: Hwnd) -> i32;
		fn IsIconic(h: Hwnd) -> i32;
		fn ShowWindow(h: Hwnd, c: i32) -> i32;
		fn SetForegroundWindow(h: Hwnd) -> i32;
	}

	fn text(h: Hwnd, class: bool) -> String {
		let mut b = [0u16; 512];
		let n = unsafe { if class { GetClassNameW(h, b.as_mut_ptr(), 512) } else { GetWindowTextW(h, b.as_mut_ptr(), 512) } };
		String::from_utf16_lossy(&b[..n.max(0) as usize])
	}

	extern "system" fn each(h: Hwnd, l: isize) -> i32 {
		if unsafe { IsWindowVisible(h) } != 0 && text(h, true) == "CabinetWClass" {
			unsafe { (*(l as *mut Vec<Hwnd>)).push(h) };
		}
		1
	}

	/// 떠 있는 탐색기 창: 위에 있는 것부터 (EnumWindows 차례)
	pub fn windows() -> Vec<Hwnd> {
		let mut v: Vec<Hwnd> = Vec::new();
		unsafe { EnumWindows(each, &mut v as *mut Vec<Hwnd> as isize) };
		v
	}

	/// 3 초 동안 새 탐색기 창을 기다려 앞으로 꺼낸다. 새 창이 없으면(탐색기가 그 폴더 창을 다시 쓴 때) 폴더 이름이 제목인 창을 꺼낸다
	pub fn raise(before: Vec<Hwnd>, folder: Option<String>) {
		let end = Instant::now() + Duration::from_secs(3);
		while Instant::now() < end {
			std::thread::sleep(Duration::from_millis(100));
			let now = windows();
			let pick = now.iter().find(|h| !before.contains(h)).or_else(|| {
				// 이미 있던 창을 다시 쓰면 새 창이 없다. 조금 기다린 뒤에만 제목으로 찾는다 (새 창이 뜨는 중일 수 있다)
				if Instant::now() + Duration::from_millis(2000) > end { now.iter().find(|h| folder.as_deref() == Some(text(**h, false).as_str())) } else { None }
			});
			if let Some(&h) = pick {
				unsafe {
					if IsIconic(h) != 0 {
						ShowWindow(h, 9); // SW_RESTORE
					}
					SetForegroundWindow(h);
				}
				return;
			}
		}
	}
}

/// 탐색기 「/select,"경로"」 인자: 슬래시는 역슬래시로
#[cfg_attr(not(windows), allow(dead_code))]
fn select_arg(path: &str) -> String {
	format!("/select,\"{}\"", path.replace('/', "\\"))
}

/// PDF 를 이 PC 의 기본 PDF 프로그램으로 연다 — 리본 「파일 › 인쇄」가 만든 인쇄용 PDF 를 거기서 인쇄한다 (2026.12.01).
/// 웹뷰의 window.print() 대신인 까닭: 프린터 · 양면 · 매수를 고르는 창이 PDF 프로그램 쪽이 늘 같게 뜬다.
/// 아무 파일이나 열지 않는다 — 있는 .pdf 파일만 (앱 화면의 말로 실행 파일을 띄우지 못하게)
#[tauri::command]
pub fn open_pdf(path: String) -> Res<()> {
	let p = Path::new(&path);
	if !p.is_file() || !p.extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf")) {
		return Err("PDF 파일이 아니다".into());
	}
	// 기본 PDF 프로그램으로 연다: Windows 탐색기 · macOS open · 그 밖 xdg-open
	let opener = if cfg!(windows) { "explorer" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
	std::process::Command::new(opener).arg(p).spawn().map_err(err)?;
	Ok(())
}

#[cfg(test)]
mod tests {
	#[test]
	fn select_arg_quotes_path() {
		assert_eq!(super::select_arg(r"C:\a b\덱_인쇄.pdf"), r#"/select,"C:\a b\덱_인쇄.pdf""#);
		assert_eq!(super::select_arg("C:/a b/c.pdf"), r#"/select,"C:\a b\c.pdf""#);
	}
}

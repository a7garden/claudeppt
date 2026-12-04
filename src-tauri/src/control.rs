// 바깥 제어 통로 — 앱 밖의 Claude Code 세션이 CLI(cli.rs)로 이 앱을 부린다.
//
//   통로     127.0.0.1 의 빈 포트 하나. 한 연결에 JSON 한 줄을 받고 JSON 한 줄로 답한 뒤 닫는다.
//            HTTP 가 아니라서 웹 페이지가 fetch 로 두드려도 첫 줄(「POST / HTTP/1.1」)이 JSON 이 아니라 받지 않는다.
//   열쇠     켤 때마다 새로 만드는 토큰. control.json(앱 데이터 폴더)에 포트 · 토큰 · pid 를 적는다.
//            슬라이드 HTML 안 스크립트가 포트를 찾아내도 토큰 없이는 받지 않는다.
//   처리     ping 말고는 화면(src/lib/remote.ts)에 「remote」 사건으로 넘기고, 화면이 remote_reply 로 답할 때까지 연결을 잡고 기다린다.
//            새로 만들기 · 가져오기 · 내보내기 · 쪽 그림은 웹뷰가 쪽을 그려야 해서 Rust 만으로는 못 한다.
//   준비     화면이 사건을 받을 수 있게 되면 remote_ready 를 부르고, 그때 control.json 을 쓴다 —
//            CLI 는 이 파일이 생기기를 기다려 앱이 다 뜬 것을 안다. 끌 때 지운다.
//   턴 도구  2026.12.03 : 앱 안 Claude 의 MCP 다리(cli.rs mcp)가 같은 통로로 슬라이드 그려 보기 · 재기를 부른다.
//            열쇠가 따로다(agent_token). 그 열쇠로는 agent_* 명령만, 지금 돌고 있는 턴의 작업 사본(agent_open 으로 올린 폴더)에만 받는다.
//            control.json 에 적지 않고 턴을 띄울 때 환경 변수로만 넘긴다. 「명령 받기」를 꺼도 돈다. 앱 안의 일이라 바깥 연결 설정과 상관없다.

use crate::{Res, err};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

/// tauri.conf.json 의 identifier. CLI 는 Tauri 없이 이 이름으로 앱 데이터 폴더를 찾는다
pub const IDENT: &str = "com.seesun.decko";
/// 한 명령을 기다리는 가장 긴 시간 — 큰 PPTX 가져오기 · 비교 검사가 몇 분 걸린다
const WAIT: Duration = Duration::from_secs(60 * 60);

pub fn data_dir() -> PathBuf {
	dirs::data_dir().unwrap_or_default().join(IDENT)
}

pub fn control_file() -> PathBuf {
	data_dir().join("control.json")
}

#[derive(Default)]
pub struct Control {
	port: Mutex<u16>,
	token: String,
	/// 요청 id → 답을 기다리는 연결
	pending: Mutex<HashMap<String, mpsc::Sender<Value>>>,
	/// 설정 「바깥 연결 › 바깥 제어」. 꺼도 통로는 닫지 않고 ping 에만 답한다 — 닫으면 CLI 가 앱이 꺼진 줄 알고 하나 더 띄운다
	enabled: AtomicBool,
	/// 최근 바깥 명령 — 설정 화면에 보인다. 오래된 것부터 버린다
	recent: Mutex<Vec<Value>>,
	/// 턴 도구의 열쇠 (머리말 「턴 도구」)
	agent_token: String,
	/// 턴 도구가 다룰 수 있는 작업 사본 → 그 폴더로 도는 턴 수. 같은 사본에 두 턴이 겹쳐 돌 수 있어 센다
	agent_dirs: Mutex<HashMap<String, usize>>,
	/// 그 가운데 웹 찾기를 켠 턴 수 — 그림 받기(grab.rs)는 이 사본에만 (2026.12.04)
	agent_web: Mutex<HashMap<String, usize>>,
}

impl Control {
	pub fn new() -> Self {
		let key = || uuid::Uuid::new_v4().simple().to_string();
		Control { token: key(), agent_token: key(), enabled: AtomicBool::new(true), ..Default::default() }
	}

	/// 턴을 띄우기 전에 그 작업 사본을 연다. 돌려준 (포트, 열쇠)를 MCP 다리의 환경 변수로 넘긴다
	pub fn agent_open(&self, dir: &std::path::Path, web: bool) -> (u16, String) {
		*self.agent_dirs.lock().unwrap().entry(dir_key(&dir.to_string_lossy())).or_default() += 1;
		if web {
			*self.agent_web.lock().unwrap().entry(dir_key(&dir.to_string_lossy())).or_default() += 1;
		}
		(*self.port.lock().unwrap(), self.agent_token.clone())
	}

	/// 턴이 끝나면 닫는다. 늦게 온 도구 호출이 끝난 턴의 사본을 그리지 못하게
	pub fn agent_close(&self, dir: &std::path::Path, web: bool) {
		let k = dir_key(&dir.to_string_lossy());
		let down = |m: &Mutex<HashMap<String, usize>>| {
			let mut m = m.lock().unwrap();
			if let Some(n) = m.get_mut(&k) {
				*n -= 1;
				if *n == 0 {
					m.remove(&k);
				}
			}
		};
		down(&self.agent_dirs);
		if web {
			down(&self.agent_web);
		}
	}
}

/// 폴더 견주기용: 대소문자 · 역슬래시 · 끝 구분자를 가리지 않는다 (Windows 경로)
fn dir_key(d: &str) -> String {
	d.replace('\\', "/").trim_end_matches('/').to_lowercase()
}

/// 턴 도구가 부를 수 있는 명령. 화면(remote.ts)에는 「agent_」를 붙여 넘긴다
pub const AGENT_CMDS: &[&str] = &["look", "measure", "pptx", "icon", "image", "fonts"];

/// 통로를 연다. control.json 은 화면이 준비된 뒤(remote_ready) 쓴다
pub fn start(app: &AppHandle) -> Res<()> {
	let listener = TcpListener::bind("127.0.0.1:0").map_err(err)?;
	*app.state::<Control>().port.lock().unwrap() = listener.local_addr().map_err(err)?.port();
	let app = app.clone();
	std::thread::spawn(move || {
		for s in listener.incoming().flatten() {
			let app = app.clone();
			std::thread::spawn(move || {
				let _ = serve(&app, s);
			});
		}
	});
	Ok(())
}

fn serve(app: &AppHandle, s: TcpStream) -> std::io::Result<()> {
	let mut out = s.try_clone()?;
	// 토큰을 보기 전이라 한 줄 길이를 묶는다 — 끝없이 보내 메모리를 채우지 못하게
	let mut line = String::new();
	BufReader::new(s.take(1 << 20)).read_line(&mut line)?;
	let reply = handle(app, &line);
	out.write_all(format!("{reply}\n").as_bytes())?;
	out.flush()
}

fn handle(app: &AppHandle, line: &str) -> Value {
	let Ok(req) = serde_json::from_str::<Value>(line) else { return json!({ "ok": false, "error": "요청이 JSON 한 줄이 아니다" }) };
	let ctl = app.state::<Control>();
	if req["token"].as_str() == Some(ctl.agent_token.as_str()) {
		return agent(app, &ctl, &req);
	}
	if req["token"].as_str() != Some(ctl.token.as_str()) {
		return json!({ "ok": false, "error": "토큰이 맞지 않는다" });
	}
	let cmd = req["cmd"].as_str().unwrap_or("");
	let on = ctl.enabled.load(Ordering::Relaxed);
	if cmd == "ping" {
		return json!({ "ok": true, "data": { "pid": std::process::id(), "version": app.package_info().version.to_string(), "enabled": on } });
	}
	if !on {
		return json!({ "ok": false, "error": "앱의 「설정 › 에이전트 › 명령 받기」가 꺼져 있다" });
	}
	let started = chrono::Local::now();
	let reply = forward(app, &ctl, cmd, &req["args"]);
	// 상태 묻기 · 바깥 작업 알림(touch)은 CLI 가 저절로 부르는 것이라 기록에 넣지 않는다.
	// 새로 고침은 앱 없이 한 일(commit · restore)을 알리는 것이라 그 일 이름(why)으로 남긴다
	let label = if cmd == "refresh" { req["args"]["why"].as_str().unwrap_or("") } else { cmd };
	if cmd != "status" && cmd != "touch" && !label.is_empty() {
		let mut r = ctl.recent.lock().unwrap();
		r.push(json!({
			"at": started.format("%H:%M:%S").to_string(),
			"cmd": label,
			"dir": req["args"]["dir"].as_str().or(req["args"]["path"].as_str()).unwrap_or(""),
			"ok": reply["ok"].as_bool() == Some(true),
			"error": reply["error"],
			"ms": (chrono::Local::now() - started).num_milliseconds(),
		}));
		let n = r.len();
		if n > 30 {
			r.drain(..n - 30);
		}
	}
	let _ = app.emit("remote-log", ());
	reply
}

/// 턴 도구: 명령은 AGENT_CMDS 만, 폴더는 지금 도는 턴의 작업 사본만. 바깥 명령 기록에는 남기지 않는다 (사람이 시킨 바깥 일이 아니다)
fn agent(app: &AppHandle, ctl: &Control, req: &Value) -> Value {
	let cmd = req["cmd"].as_str().unwrap_or("");
	if cmd == "ping" {
		return json!({ "ok": true, "data": {} });
	}
	if !AGENT_CMDS.contains(&cmd) {
		return json!({ "ok": false, "error": format!("턴 도구가 아니다: {cmd}") });
	}
	let dir = req["args"]["dir"].as_str().unwrap_or("");
	if dir.is_empty() || !ctl.agent_dirs.lock().unwrap().contains_key(&dir_key(dir)) {
		return json!({ "ok": false, "error": "이 폴더에서 도는 턴이 없다" });
	}
	// 그림 받기는 화면에 넘기지 않고 여기서 한다 (grab.rs). 웹 찾기를 켠 턴만
	if cmd == "image" {
		return if ctl.agent_web.lock().unwrap().contains_key(&dir_key(dir)) { crate::grab::run(dir, &req["args"]) } else { crate::grab::off() };
	}
	forward(app, ctl, &format!("agent_{cmd}"), &req["args"])
}

fn forward(app: &AppHandle, ctl: &Control, cmd: &str, args: &Value) -> Value {
	let id = uuid::Uuid::new_v4().simple().to_string();
	let (tx, rx) = mpsc::channel();
	ctl.pending.lock().unwrap().insert(id.clone(), tx);
	if app.emit("remote", json!({ "id": id, "cmd": cmd, "args": args })).is_err() {
		ctl.pending.lock().unwrap().remove(&id);
		return json!({ "ok": false, "error": "화면에 명령을 넘기지 못했다" });
	}
	match rx.recv_timeout(WAIT) {
		Ok(v) => v,
		Err(_) => {
			ctl.pending.lock().unwrap().remove(&id);
			json!({ "ok": false, "error": "앱이 답하지 않았다 (시간 초과)" })
		}
	}
}

/// 화면이 「remote」 사건을 받을 준비를 마쳤다 — 이제 CLI 가 찾아오게 control.json 을 쓴다
#[tauri::command]
pub fn remote_ready(state: State<Control>) -> Res<()> {
	let d = data_dir();
	std::fs::create_dir_all(&d).map_err(err)?;
	let v = json!({
		"port": *state.port.lock().unwrap(),
		"token": state.token,
		"pid": std::process::id(),
		"exe": std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default(),
	});
	let tmp = d.join("control.json.tmp");
	std::fs::write(&tmp, serde_json::to_string_pretty(&v).map_err(err)?).map_err(err)?;
	std::fs::rename(tmp, control_file()).map_err(err)
}

#[tauri::command]
pub fn remote_reply(state: State<Control>, id: String, reply: Value) -> Res<()> {
	if let Some(tx) = state.pending.lock().unwrap().remove(&id) {
		let _ = tx.send(reply);
	}
	Ok(())
}

/// 설정 화면 「바깥 연결」 — 통로 · 최근 명령 · 스킬 상태를 한 번에
#[tauri::command]
pub fn remote_info(state: State<Control>) -> Value {
	json!({
		"enabled": state.enabled.load(Ordering::Relaxed),
		"port": *state.port.lock().unwrap(),
		"control": control_file(),
		"recent": *state.recent.lock().unwrap(),
	})
}

#[tauri::command]
pub fn remote_set_enabled(state: State<Control>, on: bool) {
	state.enabled.store(on, Ordering::Relaxed);
}

/// 설정 화면 「에이전트」의 스킬 칸: 아는 에이전트마다의 자리와 사용자가 더한 폴더(extra)의 설치 상태 (2026.12.02)
#[tauri::command]
pub fn skill_list(extra: Vec<String>) -> Vec<Value> {
	let mut out: Vec<Value> = crate::cli::SKILL_AGENTS
		.iter()
		.map(|(id, _)| {
			let mut v = crate::cli::skill_state(crate::cli::agent_skill_dir(id));
			v["agent"] = json!(id);
			v
		})
		.collect();
	for d in extra {
		let mut v = crate::cli::skill_state(Some(std::path::PathBuf::from(d)));
		v["agent"] = json!("");
		out.push(v);
	}
	out
}

#[tauri::command]
pub fn skill_install(dir: String) -> Res<Value> {
	let p = std::path::PathBuf::from(dir);
	crate::cli::install_skill(Some(p.clone()))?;
	Ok(crate::cli::skill_state(Some(p)))
}

#[tauri::command]
pub fn skill_remove(dir: String) -> Res<()> {
	crate::cli::remove_skill(std::path::Path::new(&dir))
}

/// 앱이 뜰 때 깔린 에이전트 스킬을 이 판으로 맞춘다 (2026.12.02).
/// 스킬은 실행 파일에 담긴 SKILL.md · 꾸러미의 사본이라 앱만 새 판으로 올리면 에이전트는 옛 판의 명령을 읽는다.
/// 전에는 사용자가 설정의 스킬 화면을 열어 「업데이트」를 눌러야 맞았다. 깔지 않은 자리에 새로 깔지는 않는다.
/// 개발판(debug)은 하지 않는다 — 시험으로 띄울 때마다 설치한 앱의 스킬이 개발판 실행 파일을 부르게 바뀐다
pub fn refresh_skills(app: &AppHandle) {
	if cfg!(debug_assertions) {
		return;
	}
	let extra: Vec<String> = crate::project::settings_load(app.clone())
		.ok()
		.and_then(|v| serde_json::from_value(v["remote"]["skillDirs"].clone()).ok())
		.unwrap_or_default();
	for st in skill_list(extra) {
		if crate::cli::skill_refresh_wanted(&st, |p| std::path::Path::new(p).is_file()) {
			let dir = st["dir"].as_str().unwrap_or_default();
			if let Err(e) = crate::cli::install_skill(Some(PathBuf::from(dir))) {
				eprintln!("스킬을 맞추지 못했다 ({dir}): {e}");
			}
		}
	}
}

/// 끌 때 — 다른 창이 새로 쓴 control.json 은 남긴다 (pid 가 이 프로세스일 때만 지운다)
pub fn forget() {
	let f = control_file();
	let mine = std::fs::read_to_string(&f).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()).and_then(|v| v["pid"].as_u64()) == Some(std::process::id() as u64);
	if mine {
		let _ = std::fs::remove_file(f);
	}
}

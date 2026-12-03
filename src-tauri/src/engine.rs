// 대화 엔진: Claude Code 말고 Codex CLI · Gemini CLI 로도 턴을 돌린다 (2026.12.02).
//
// 화면은 Claude Code 의 stream-json 한 가지 꼴만 읽는다 (store.ts 대화 · 글꼴 찾기 · 점검 검토 · 색 묻기 · 수식 · 추가 기능).
// 그래서 다른 엔진의 출력 줄은 여기서 그 꼴로 옮겨 넘긴다(Tr). 화면은 어느 엔진이 돌았는지 몰라도 된다.
// 옮기는 사건: 세션 시작(init) · 답 글 · 생각 · 도구 시작과 결과 · 끝(result). 비용(total_cost_usd)은 다른 엔진이 주지 않아 비워 둔다.
//
// 엔진마다 다른 것
//   Codex   codex exec --json, 요청은 표준 입력(-)으로. 파일을 읽는 도구가 따로 없고 셸로 읽는다.
//           울타리는 Codex 샌드박스다: 쪽 고치기는 workspace-write(작업 폴더 안만 쓴다 · 네트워크 없음), 점검 · 글꼴 찾기는 read-only.
//           시스템 프롬프트를 갈아 끼우는 인자가 없어 새 세션의 첫 요청 앞에 붙인다. 이어 쓰는 턴은 지침이 바뀌었을 때만 다시 붙인다
//           (붙인 지침의 지문을 앱 데이터에 둔다). 명령 줄에 싣지 않는 까닭: 지침이 30KB 를 넘어 Windows 명령 줄 한도(32K)에 걸린다.
//           격리: --ignore-user-config · --ignore-rules 로 config.toml(MCP · 권한 · 모델) · 실행 규칙을 읽지 않는다. 사용자 스킬 · AGENTS.md 는 뗄 길이 없다.
//           격리를 끄면(「내 설정 사용」) 샌드박스도 사용자의 config.toml 을 따른다.
//           2026.12.02 실측 (codex-cli 0.164 · 이 PC): workspace-write 샌드박스가 셸을 띄우지 못하고(CreateProcessAsUserW 5) 쓰기도 막았다.
//           Windows 샌드박스를 설정하지 않은 PC 에서는 격리 상태로 고치지 못한다. 그때는 「내 설정 사용」으로 사용자의 권한을 쓴다.
//   Gemini  gemini --output-format stream-json, 요청은 표준 입력으로. GEMINI_SYSTEM_MD 로 시스템 프롬프트를 통째로 갈아 끼운다.
//           --approval-mode auto_edit: 파일 고치기만 저절로 허락한다. 셸 · 웹 읽기처럼 물어야 하는 도구는 답할 사람이 없어 headless 에서 빠진다.
//           점검 · 글꼴 찾기는 default(물어야 하는 쓰기 도구가 빠져 읽기만 남는다). 글꼴 찾기는 웹 도구를 미리 허락한다.
//           격리: -e none (확장을 끈다). settings.json 의 MCP · GEMINI.md 는 뗄 길이 없다.
//           이 PC 에 깔려 있지 않아 실제로 돌려 보지 않았다 (2026.12.02). 인자 · 사건 꼴은 Gemini CLI 문서의 headless 꼴을 따랐다.
//
// 세션 id 는 「codex:<id>」 · 「gemini:<id>」 로 엔진을 붙여 화면에 넘긴다. Claude 세션은 지금처럼 id 만이다.
// 다른 엔진의 세션을 이으려 하면 띄우지 않고 「No conversation found」로 돌려준다. 화면이 그 세션의 지난 대화를 요약해 새 세션으로 다시 돌린다
// (store.ts 「세션 기록을 claude 쪽에서도 프레젠테이션에서도 찾지 못했다」). 엔진을 바꾼 뒤에도 장표의 맥락이 끊기지 않는다.

use serde_json::{Value, json};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Engine {
	Claude,
	Codex,
	Gemini,
}

impl Engine {
	/// 화면 설정의 이름. 모르는 이름 · 빈 값은 Claude (옛 설정 · 팀원 PC)
	pub fn parse(s: Option<&str>) -> Engine {
		match s.map(str::trim) {
			Some("codex") => Engine::Codex,
			Some("gemini") => Engine::Gemini,
			_ => Engine::Claude,
		}
	}

	pub fn name(self) -> &'static str {
		match self {
			Engine::Claude => "claude",
			Engine::Codex => "codex",
			Engine::Gemini => "gemini",
		}
	}
}

/// 화면이 가진 세션 id → 엔진과 그 엔진의 id. 엔진 이름이 붙지 않은 것은 Claude 세션이다
pub fn split_sid(s: &str) -> (Engine, &str) {
	match s.split_once(':') {
		Some(("codex", id)) => (Engine::Codex, id),
		Some(("gemini", id)) => (Engine::Gemini, id),
		_ => (Engine::Claude, s),
	}
}

/// 띄울 것. npm 으로 깐 CLI 는 .cmd 를 거치지 않고 node 로 그 스크립트를 바로 띄운다:
/// cmd /C 는 따옴표가 둘 넘는 명령 줄의 처음 · 끝 따옴표를 떼어, 사용자 이름에 빈칸이 있는 PC 에서 인자가 깨진다
#[derive(Clone, Debug, PartialEq)]
pub struct Launch {
	pub program: PathBuf,
	pub pre: Vec<String>,
}

/// codex · gemini 를 찾는다. custom 이 있으면 그것만 본다. 찾은 것은 엔진마다 기억한다 (턴마다 where 를 띄우지 않게)
pub fn resolve(engine: Engine, custom: &str) -> Option<Launch> {
	if engine == Engine::Claude {
		return crate::claude::resolve(custom).map(|program| Launch { program, pre: vec![] });
	}
	if !custom.trim().is_empty() {
		return launch_of(Path::new(custom.trim()));
	}
	static FOUND: std::sync::Mutex<Vec<(&'static str, Launch)>> = std::sync::Mutex::new(Vec::new());
	let name = engine.name();
	if let Some((_, l)) = FOUND.lock().unwrap().iter().find(|(n, l)| *n == name && l.program.is_file()) {
		return Some(l.clone());
	}
	let found = on_path(name).into_iter().chain(known_places(engine, |k| std::env::var_os(k).map(PathBuf::from))).filter(|p| p.is_file()).find_map(|p| launch_of(&p))?;
	let mut f = FOUND.lock().unwrap();
	f.retain(|(n, _)| *n != name);
	f.push((name, found.clone()));
	Some(found)
}

/// where 가 주는 차례대로 .exe 먼저, 없으면 .cmd (npm)
fn on_path(name: &str) -> Vec<PathBuf> {
	let mut c = std::process::Command::new("where");
	crate::hidden(&mut c);
	let Ok(out) = c.arg(name).output() else { return vec![] };
	let text = String::from_utf8_lossy(&out.stdout).to_string();
	let lines: Vec<PathBuf> = text.lines().map(str::trim).filter(|l| !l.is_empty()).map(PathBuf::from).collect();
	let ext = |p: &PathBuf, e: &str| p.extension().is_some_and(|x| x.eq_ignore_ascii_case(e));
	lines.iter().filter(|p| ext(p, "exe")).chain(lines.iter().filter(|p| ext(p, "cmd"))).cloned().collect()
}

/// PATH 에 없을 때 볼 자리. 시작 메뉴로 띄운 앱은 CLI 를 막 깐 뒤에도 옛 PATH 를 물려받는다 (claude.rs known_places 와 같은 까닭)
///   Codex 앱 · 설치기   %LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe
///   npm 전역            %APPDATA%\npm\codex.cmd · gemini.cmd
fn known_places(engine: Engine, env: impl Fn(&str) -> Option<PathBuf>) -> Vec<PathBuf> {
	let mut v = vec![];
	if engine == Engine::Codex
		&& let Some(l) = env("LOCALAPPDATA")
	{
		v.push(l.join("Programs").join("OpenAI").join("Codex").join("bin").join("codex.exe"));
	}
	if let Some(a) = env("APPDATA") {
		v.push(a.join("npm").join(format!("{}.cmd", engine.name())));
	}
	v
}

/// 실행 파일 → 띄울 것. .cmd 는 npm 꾸러미로 보고 안의 스크립트 경로를 읽는다. .js 는 node 로
fn launch_of(p: &Path) -> Option<Launch> {
	let ext = p.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
	match ext.as_str() {
		"cmd" | "bat" => {
			let dir = p.parent()?;
			let script = shim_script(&std::fs::read_to_string(p).ok()?, dir)?;
			Some(Launch { program: node(dir)?, pre: vec![script.to_string_lossy().into()] })
		}
		"js" | "mjs" => Some(Launch { program: node(p.parent()?)?, pre: vec![p.to_string_lossy().into()] }),
		_ => p.is_file().then(|| Launch { program: p.to_path_buf(), pre: vec![] }),
	}
}

/// npm 이 만든 .cmd 안의 스크립트 경로: "%dp0%\node_modules\@google\gemini-cli\dist\index.js" %*
fn shim_script(text: &str, dir: &Path) -> Option<PathBuf> {
	let raw = text.split('"').find(|t| t.contains("node_modules") && (t.ends_with(".js") || t.ends_with(".mjs")))?;
	let rel = raw.replace("%dp0%", "").replace("%~dp0", "");
	let p = dir.join(rel.trim_start_matches(['\\', '/']));
	p.is_file().then_some(p)
}

/// npm 꾸러미 옆의 node.exe, 없으면 PATH 의 node
fn node(dir: &Path) -> Option<PathBuf> {
	let here = dir.join("node.exe");
	if here.is_file() {
		return Some(here);
	}
	on_path("node").into_iter().find(|p| p.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")))
}

/// 「설정 › 에이전트 › 모델」 드롭다운에 놓을 모델 (2026.12.02). 비운 값(기본 모델)과 「직접 입력」은 화면이 더한다.
///   Claude   Claude Code 의 별칭 — 늘 그 갈래의 최신 모델로 풀린다
///   Codex    Codex CLI 가 받아 둔 모델 목록(<CODEX_HOME>/models_cache.json)에서 「list」로 보이는 것만, 그 차례대로.
///            모델마다 받는 추론 강도가 달라 함께 넘긴다. 파일이 없으면(한 번도 안 띄웠다) 빈 목록 — 직접 입력으로 고른다
///   Gemini   Gemini CLI 는 목록을 남기지 않아 널리 쓰는 이름을 적어 둔다
pub fn models(engine: Engine) -> Vec<Value> {
	let named = |v: &[(&str, &str)]| v.iter().map(|(id, name)| json!({ "id": id, "name": name })).collect();
	match engine {
		Engine::Claude => named(&[("opus", "Opus"), ("sonnet", "Sonnet"), ("haiku", "Haiku"), ("fable", "Fable")]),
		Engine::Gemini => named(&[("gemini-2.5-pro", "Gemini 2.5 Pro"), ("gemini-2.5-flash", "Gemini 2.5 Flash"), ("gemini-2.5-flash-lite", "Gemini 2.5 Flash-Lite")]),
		Engine::Codex => {
			let home = std::env::var_os("CODEX_HOME").map(PathBuf::from).or_else(|| dirs::home_dir().map(|h| h.join(".codex")));
			codex_models(&home.and_then(|h| std::fs::read_to_string(h.join("models_cache.json")).ok()).unwrap_or_default())
		}
	}
}

fn codex_models(text: &str) -> Vec<Value> {
	let v: Value = serde_json::from_str(text).unwrap_or(Value::Null);
	let mut list: Vec<&Value> = v["models"].as_array().map(|a| a.iter().filter(|m| m["visibility"] == "list" && m["slug"].is_string()).collect()).unwrap_or_default();
	list.sort_by_key(|m| m["priority"].as_i64().unwrap_or(i64::MAX));
	list.into_iter()
		.map(|m| {
			let efforts: Vec<&Value> = m["supported_reasoning_levels"].as_array().map(|a| a.iter().map(|x| &x["effort"]).collect()).unwrap_or_default();
			json!({ "id": m["slug"], "name": m["display_name"].as_str().or(m["slug"].as_str()), "efforts": efforts })
		})
		.collect()
}

/// 다른 엔진에게 주는 지침 머리. 앱의 지침은 Claude Code 의 도구 이름으로 적혀 있다 (prompt.ts)
fn tool_note(engine: Engine) -> &'static str {
	match engine {
		Engine::Codex => "# Tools\nThese instructions name Claude Code's tools. Read, Glob and Grep mean reading, listing and searching files (you may use the shell only for that, and only inside the current folder). Edit and Write mean changing and creating files: use apply_patch. Never install anything, never use the network from the shell, and never touch files outside the current folder. When these instructions name the app's slide tools (look, measure, pptx, icon, fonts), they are the tools of the MCP server cppt.",
		_ => "# Tools\nThese instructions name Claude Code's tools. Read, Glob and Grep mean your tools for reading, listing and searching files; Edit and Write mean your tools for replacing text in a file and writing a whole file. Use them only inside the current folder.",
	}
}

/// 시스템 프롬프트 파일에 쓸 글 (Gemini 는 GEMINI_SYSTEM_MD 로 이 파일을 읽는다)
pub fn system_text(engine: Engine, system: &str) -> String {
	if engine == Engine::Claude { system.to_string() } else { format!("{system}\n\n{}", tool_note(engine)) }
}

/// 띄울 인자 · 환경 · 표준 입력. sys_file 은 claude.rs execute 가 프레젠테이션의 .claudeppt/run 에 써 둔 지침 파일이다
pub struct Prepared {
	pub args: Vec<String>,
	pub envs: Vec<(String, String)>,
	pub input: String,
}

pub struct Ask<'a> {
	pub engine: Engine,
	pub prompt: &'a str,
	pub system: &'a str,
	pub model: &'a str,
	pub effort: &'a str,
	/// 그 엔진의 세션 id (엔진 이름을 뗀 것)
	pub resume: Option<&'a str>,
	pub mode: crate::claude::Mode,
	/// 사용자 설정을 쓰는 쪽 고치기 (claude.rs execute 의 open)
	pub open: bool,
	/// 턴 도구 다리 (mcp.rs): 쪽 고치기에서 Codex 만 붙인다
	pub agent: Option<AgentServer>,
	/// 쪽 고치기의 웹 찾기
	pub web: bool,
}

/// 턴 도구 다리를 띄울 명령과 열쇠 (claude.rs agent_command · control.rs agent_open)
pub struct AgentServer {
	pub command: String,
	pub args: Vec<String>,
	pub port: u16,
	pub token: String,
}

/// TOML 글: JSON 의 따옴표 글(\\ · \" · \uXXXX)은 TOML 기본 글로도 맞다
fn toml_str(s: &str) -> String {
	serde_json::to_string(s).unwrap_or_default()
}

/// Codex 에 턴 도구 서버를 붙이는 -c 덮어쓰기. 2026.12.03 codex-cli 0.164 실측: 서버 단위로 승인해 두지 않으면
/// 「approval policy is never」로 호출이 막힌다. --ignore-user-config 여도 -c 는 받는다 (조사 보고서)
fn codex_agent(a: &AgentServer) -> Vec<String> {
	let args = format!("[{}]", a.args.iter().map(|x| toml_str(x)).collect::<Vec<_>>().join(", "));
	[
		format!("mcp_servers.cppt.command={}", toml_str(&a.command)),
		format!("mcp_servers.cppt.args={args}"),
		format!("mcp_servers.cppt.env.CPPT_AGENT_PORT={}", toml_str(&a.port.to_string())),
		format!("mcp_servers.cppt.env.CPPT_AGENT_TOKEN={}", toml_str(&a.token)),
		"mcp_servers.cppt.default_tools_approval_mode=\"approve\"".into(),
	]
	.into_iter()
	.flat_map(|c| ["-c".to_string(), c])
	.collect()
}

pub fn prepare(a: &Ask, sys_file: &Path) -> Prepared {
	use crate::claude::Mode;
	let s = |x: &str| x.to_string();
	let model = a.model.trim();
	match a.engine {
		Engine::Codex => {
			let mut args: Vec<String> = ["exec", "--json", "--skip-git-repo-check", "--color", "never"].map(s).to_vec();
			if !a.open {
				args.extend(["--ignore-user-config", "--ignore-rules"].map(s));
			}
			match a.mode {
				Mode::Edit if a.open => {}
				Mode::Edit => args.extend(["--sandbox", "workspace-write"].map(s)),
				Mode::Review | Mode::Fonts => args.extend(["--sandbox", "read-only"].map(s)),
			}
			if a.mode == Mode::Fonts || (a.web && a.mode == Mode::Edit) {
				args.extend(["-c".into(), "web_search=\"live\"".into()]);
			}
			if let Some(t) = a.agent.as_ref().filter(|_| a.mode == Mode::Edit) {
				args.extend(codex_agent(t));
			}
			if !model.is_empty() {
				args.extend(["-m".into(), model.into()]);
			}
			if let Some(e) = codex_effort(a.effort) {
				args.extend(["-c".into(), format!("model_reasoning_effort=\"{e}\"")]);
			}
			let text = system_text(a.engine, a.system);
			// 새 세션이면 늘, 이어 쓰면 지난번에 붙인 지침과 다를 때만 붙인다
			let head = match a.resume {
				None => Some(format!("<app_instructions>\n{text}\n</app_instructions>\n\n")),
				Some(id) if !seen_system(a.engine, id, &text) => Some(format!("<app_instructions>\nThe app's instructions changed. These replace the earlier ones.\n\n{text}\n</app_instructions>\n\n")),
				Some(_) => None,
			};
			if let Some(id) = a.resume {
				args.extend(["resume".into(), id.into()]);
			}
			args.push("-".into());
			Prepared { args, envs: vec![], input: format!("{}{}", head.unwrap_or_default(), a.prompt) }
		}
		Engine::Gemini => {
			let mut args: Vec<String> = ["--output-format", "stream-json", "--approval-mode", if a.mode == Mode::Edit { "auto_edit" } else { "default" }].map(s).to_vec();
			if !a.open {
				args.extend(["-e", "none"].map(s));
			}
			if a.mode == Mode::Fonts || (a.web && a.mode == Mode::Edit) {
				args.extend(["--allowed-tools", "google_web_search,web_fetch"].map(s));
			}
			if !model.is_empty() {
				args.extend(["-m".into(), model.into()]);
			}
			if let Some(id) = a.resume {
				args.extend(["--resume".into(), id.into()]);
			}
			Prepared { args, envs: vec![("GEMINI_SYSTEM_MD".into(), sys_file.to_string_lossy().into())], input: a.prompt.to_string() }
		}
		Engine::Claude => unreachable!("Claude 인자는 claude.rs execute 가 만든다"),
	}
}

/// 화면의 추론 강도 → Codex 의 값. max 는 Codex 에 없어 가장 높은 xhigh 로
fn codex_effort(e: &str) -> Option<&'static str> {
	match e.trim() {
		"low" => Some("low"),
		"medium" => Some("medium"),
		"high" => Some("high"),
		"xhigh" | "max" => Some("xhigh"),
		_ => None,
	}
}

fn system_mark(engine: Engine, id: &str) -> Option<PathBuf> {
	crate::claude::valid_sid(id).then(|| crate::control::data_dir().join("engines").join(format!("{}-{id}.sys", engine.name())))
}

fn seen_system(engine: Engine, id: &str, text: &str) -> bool {
	system_mark(engine, id).and_then(|p| std::fs::read_to_string(p).ok()).is_some_and(|h| h.trim() == crate::invite::hash(text))
}

/// 턴이 끝난 뒤: 이 세션에 붙인 지침의 지문을 남긴다 (Codex 만 지침을 요청에 붙인다)
pub fn remember_system(engine: Engine, id: &str, system: &str) {
	if engine != Engine::Codex {
		return;
	}
	if let Some(p) = system_mark(engine, id) {
		let _ = std::fs::create_dir_all(p.parent().unwrap());
		let _ = std::fs::write(p, crate::invite::hash(&system_text(engine, system)));
	}
}

// ── 출력 옮기기 ──

/// 다른 엔진의 출력 한 줄 → Claude Code stream-json 줄 몇 개
pub struct Tr {
	engine: Engine,
	/// 도구 id 머리. Codex 의 item id(item_0 …)는 턴마다 처음부터 센다. 화면의 표시(live.ts)는 id 로 찾아서 턴끼리 겹치면 안 된다
	tag: String,
	/// 내용 덩이 번호 (content_block 의 index)
	n: usize,
	/// 열려 있는 글 덩이 (Gemini 는 글을 조각으로 흘린다)
	text_open: Option<usize>,
	/// 마지막 말 덩이의 글. 끝(result)의 result 가 된다. 점검 · 색 묻기는 그것만 읽는다
	last: String,
	started: HashSet<String>,
	err: Option<String>,
	done: bool,
	pub sid: Option<String>,
}

fn ev(e: Value) -> String {
	json!({ "type": "stream_event", "event": e }).to_string()
}

impl Tr {
	pub fn new(engine: Engine) -> Tr {
		Tr { engine, tag: uuid::Uuid::new_v4().simple().to_string()[..8].to_string(), n: 0, text_open: None, last: String::new(), started: HashSet::new(), err: None, done: false, sid: None }
	}

	pub fn feed(&mut self, raw: &str) -> Vec<String> {
		let Ok(m) = serde_json::from_str::<Value>(raw) else { return vec![] };
		let mut out = vec![];
		match self.engine {
			Engine::Codex => self.codex(&m, &mut out),
			Engine::Gemini => self.gemini(&m, &mut out),
			Engine::Claude => out.push(raw.to_string()),
		}
		out
	}

	/// 프로세스가 끝났다. 끝 사건을 못 받았으면 여기서 하나 만든다: 오류 사건을 받았으면 그 글로, 말없이 0 으로 끝났으면 마지막 말로.
	/// 오류 사건 없이 0 이 아니게 끝난 것(멈춤으로 끔 · 시작 전 실패)은 만들지 않는다. Claude 가 꺼질 때처럼 화면이 종료 코드 · 오류 출력으로 다룬다
	pub fn end(&mut self, code: i32) -> Vec<String> {
		let mut out = vec![];
		self.close_text(&mut out);
		if !self.done {
			if let Some(e) = self.err.clone() {
				self.result(&mut out, true, e);
			} else if code == 0 {
				let last = self.last.clone();
				self.result(&mut out, false, last);
			}
		}
		out
	}

	fn init(&mut self, id: &str, out: &mut Vec<String>) {
		if self.sid.is_some() || !crate::claude::valid_sid(id) {
			return;
		}
		let sid = format!("{}:{id}", self.engine.name());
		out.push(json!({ "type": "system", "subtype": "init", "session_id": sid }).to_string());
		self.sid = Some(sid);
	}

	fn result(&mut self, out: &mut Vec<String>, is_error: bool, text: String) {
		self.done = true;
		out.push(json!({ "type": "result", "subtype": if is_error { "error" } else { "success" }, "is_error": is_error, "result": text, "session_id": self.sid }).to_string());
	}

	fn close_text(&mut self, out: &mut Vec<String>) {
		if let Some(i) = self.text_open.take() {
			out.push(ev(json!({ "type": "content_block_stop", "index": i })));
		}
	}

	/// 말 덩이 하나 통째로 (Codex 는 끝난 말만 준다)
	fn say(&mut self, text: &str, out: &mut Vec<String>) {
		if text.trim().is_empty() {
			return;
		}
		self.close_text(out);
		let i = self.next();
		out.push(ev(json!({ "type": "message_start" })));
		out.push(ev(json!({ "type": "content_block_start", "index": i, "content_block": { "type": "text", "text": "" } })));
		out.push(ev(json!({ "type": "content_block_delta", "index": i, "delta": { "type": "text_delta", "text": text } })));
		out.push(ev(json!({ "type": "content_block_stop", "index": i })));
		self.last = text.to_string();
	}

	/// 글 조각 (Gemini)
	fn piece(&mut self, text: &str, out: &mut Vec<String>) {
		if text.is_empty() {
			return;
		}
		let i = match self.text_open {
			Some(i) => i,
			None => {
				let i = self.next();
				out.push(ev(json!({ "type": "message_start" })));
				out.push(ev(json!({ "type": "content_block_start", "index": i, "content_block": { "type": "text", "text": "" } })));
				self.text_open = Some(i);
				self.last.clear();
				i
			}
		};
		out.push(ev(json!({ "type": "content_block_delta", "index": i, "delta": { "type": "text_delta", "text": text } })));
		self.last.push_str(text);
	}

	fn think(&mut self, text: &str, out: &mut Vec<String>) {
		if text.trim().is_empty() {
			return;
		}
		self.close_text(out);
		let i = self.next();
		out.push(ev(json!({ "type": "content_block_start", "index": i, "content_block": { "type": "thinking", "thinking": "" } })));
		out.push(ev(json!({ "type": "content_block_delta", "index": i, "delta": { "type": "thinking_delta", "thinking": text } })));
		out.push(ev(json!({ "type": "content_block_stop", "index": i })));
	}

	/// 도구 시작 · 입력. 같은 id 는 한 번만 세운다
	fn tool(&mut self, id: &str, name: &str, input: Value, out: &mut Vec<String>) {
		let id = format!("{}-{id}", self.tag);
		if !self.started.insert(id.clone()) {
			return;
		}
		self.close_text(out);
		let i = self.next();
		out.push(ev(json!({ "type": "content_block_start", "index": i, "content_block": { "type": "tool_use", "id": id, "name": name, "input": {} } })));
		out.push(ev(json!({ "type": "content_block_stop", "index": i })));
		out.push(json!({ "type": "assistant", "message": { "role": "assistant", "content": [{ "type": "tool_use", "id": id, "name": name, "input": input }] } }).to_string());
	}

	fn tool_done(&mut self, id: &str, is_error: bool, out: &mut Vec<String>) {
		let id = format!("{}-{id}", self.tag);
		out.push(json!({ "type": "user", "message": { "role": "user", "content": [{ "type": "tool_result", "tool_use_id": id, "is_error": is_error, "content": "" }] } }).to_string());
	}

	fn next(&mut self) -> usize {
		self.n += 1;
		self.n - 1
	}

	// codex exec --json 사건 (codex-cli 0.164 실측 · 2026.12.02):
	//   thread.started{thread_id} · turn.started · item.started / item.completed{item} · turn.completed{usage} · turn.failed{error} · error{message}
	//   item.type: agent_message{text} · reasoning{text} · command_execution{command, exit_code, status} · file_change{changes[{path, kind}], status}
	//              web_search{query} · mcp_tool_call{server, tool, arguments, status} · todo_list · error{message}(모델 바뀜 같은 알림이라 턴은 이어진다)
	fn codex(&mut self, m: &Value, out: &mut Vec<String>) {
		let t = m["type"].as_str().unwrap_or("");
		match t {
			"thread.started" => {
				if let Some(id) = m["thread_id"].as_str() {
					self.init(id, out);
				}
			}
			"item.started" | "item.updated" | "item.completed" => self.codex_item(&m["item"], t == "item.completed", out),
			"turn.completed" => {
				let last = self.last.clone();
				self.result(out, false, last);
			}
			"turn.failed" => {
				let msg = m["error"]["message"].as_str().unwrap_or("Codex turn failed").to_string();
				self.result(out, true, msg);
			}
			"error" => self.err = m["message"].as_str().map(String::from),
			_ => {}
		}
	}

	fn codex_item(&mut self, it: &Value, completed: bool, out: &mut Vec<String>) {
		let id = it["id"].as_str().unwrap_or("item");
		let failed = it["status"].as_str() == Some("failed") || it["status"].as_str() == Some("declined");
		match it["type"].as_str().unwrap_or("") {
			"agent_message" if completed => self.say(it["text"].as_str().unwrap_or(""), out),
			"reasoning" if completed => self.think(it["text"].as_str().unwrap_or(""), out),
			"command_execution" => {
				self.tool(id, "Bash", json!({ "command": it["command"] }), out);
				if completed {
					let bad = failed || it["exit_code"].as_i64().is_some_and(|c| c != 0);
					self.tool_done(id, bad, out);
				}
			}
			"file_change" => {
				let changes = it["changes"].as_array().cloned().unwrap_or_default();
				for (k, c) in changes.iter().enumerate() {
					let cid = format!("{id}.{k}");
					// add 는 새 파일, 나머지(update · delete)는 고침이다. 화면은 둘 다 그 쪽이 바뀐 것으로 본다 (trail.ts verbOf)
					let name = if c["kind"].as_str() == Some("add") { "Write" } else { "Edit" };
					self.tool(&cid, name, json!({ "file_path": c["path"] }), out);
					if completed {
						self.tool_done(&cid, failed, out);
					}
				}
			}
			"web_search" => {
				self.tool(id, "WebSearch", json!({ "query": it["query"] }), out);
				if completed {
					self.tool_done(id, failed, out);
				}
			}
			"mcp_tool_call" => {
				// Claude Code 와 같은 이름 꼴(mcp__<서버>__<도구>)로: 화면이 턴 도구를 「봄 · 잼」으로 그린다 (trail.ts)
				let name = format!("mcp__{}__{}", it["server"].as_str().unwrap_or("mcp"), it["tool"].as_str().unwrap_or("tool"));
				self.tool(id, &name, it["arguments"].clone(), out);
				if completed {
					self.tool_done(id, failed, out);
				}
			}
			_ => {}
		}
	}

	// gemini --output-format stream-json 사건 (Gemini CLI headless 문서의 꼴):
	//   init{session_id, model} · message{role, content, delta} · tool_use{tool_name, tool_id, parameters}
	//   tool_result{tool_id, status, output, error} · error{severity, message} · result{status, error, stats}
	fn gemini(&mut self, m: &Value, out: &mut Vec<String>) {
		match m["type"].as_str().unwrap_or("") {
			"init" => {
				if let Some(id) = m["session_id"].as_str() {
					self.init(id, out);
				}
			}
			"message" if m["role"].as_str() == Some("assistant") => self.piece(m["content"].as_str().unwrap_or(""), out),
			"tool_use" => {
				let id = m["tool_id"].as_str().unwrap_or("tool");
				let (name, input) = gemini_tool(m["tool_name"].as_str().unwrap_or(""), &m["parameters"]);
				self.tool(id, &name, input, out);
			}
			"tool_result" => {
				let id = m["tool_id"].as_str().unwrap_or("tool");
				let bad = m["status"].as_str().is_some_and(|s| s != "success");
				self.tool_done(id, bad, out);
			}
			"error" => {
				if m["severity"].as_str() != Some("warning") {
					self.err = m["message"].as_str().map(String::from);
				}
			}
			"result" => {
				self.close_text(out);
				let ok = m["status"].as_str().is_none_or(|s| s == "success");
				let text = if ok { self.last.clone() } else { m["error"]["message"].as_str().map(String::from).or(self.err.clone()).unwrap_or_else(|| "Gemini error".into()) };
				self.result(out, !ok, text);
			}
			_ => {}
		}
	}
}

/// Gemini 도구 → 화면이 아는 Claude Code 도구 이름과 입력 (작업 과정 줄 · 슬라이드 위 고치는 자리 표시가 이 이름을 본다)
fn gemini_tool(name: &str, p: &Value) -> (String, Value) {
	let file = || p.get("file_path").or_else(|| p.get("absolute_path")).or_else(|| p.get("path")).cloned().unwrap_or(Value::Null);
	match name {
		"read_file" => ("Read".into(), json!({ "file_path": file() })),
		"read_many_files" => ("Read".into(), json!({ "file_path": p["paths"].get(0).cloned().unwrap_or(Value::Null) })),
		"write_file" => ("Write".into(), json!({ "file_path": file(), "content": p["content"] })),
		"replace" | "edit" => ("Edit".into(), json!({ "file_path": file(), "old_string": p["old_string"], "new_string": p["new_string"] })),
		"glob" => ("Glob".into(), json!({ "pattern": p["pattern"], "path": p.get("path").or_else(|| p.get("dir_path")).cloned().unwrap_or(Value::Null) })),
		"list_directory" => ("Glob".into(), json!({ "pattern": "*", "path": p.get("dir_path").or_else(|| p.get("path")).cloned().unwrap_or(Value::Null) })),
		"search_file_content" | "grep" | "grep_search" => ("Grep".into(), json!({ "pattern": p["pattern"], "path": p.get("dir_path").or_else(|| p.get("path")).cloned().unwrap_or(Value::Null) })),
		"google_web_search" => ("WebSearch".into(), json!({ "query": p["query"] })),
		"web_fetch" => {
			// web_fetch 는 주소가 든 요청 글을 받는다. 글꼴 찾기 진행 줄에는 주소만 보인다
			let prompt = p["prompt"].as_str().unwrap_or("");
			let url = prompt.split_whitespace().find(|w| w.starts_with("http://") || w.starts_with("https://")).unwrap_or(prompt);
			("WebFetch".into(), json!({ "url": url }))
		}
		_ => (name.to_string(), p.clone()),
	}
}

#[cfg(test)]
mod tests {
	use super::*;

	fn lines(engine: Engine, input: &[&str], code: i32) -> (Vec<Value>, Tr) {
		let mut tr = Tr::new(engine);
		let mut v: Vec<String> = input.iter().flat_map(|l| tr.feed(l)).collect();
		v.extend(tr.end(code));
		(v.iter().map(|l| serde_json::from_str(l).unwrap()).collect(), tr)
	}

	#[test]
	fn sid_carries_engine() {
		assert_eq!(split_sid("codex:01a23524-7258"), (Engine::Codex, "01a23524-7258"));
		assert_eq!(split_sid("gemini:abc"), (Engine::Gemini, "abc"));
		assert_eq!(split_sid("0f8c2a6e-1b2c"), (Engine::Claude, "0f8c2a6e-1b2c"));
		assert_eq!(Engine::parse(None), Engine::Claude);
		assert_eq!(Engine::parse(Some("codex")), Engine::Codex);
		assert_eq!(Engine::parse(Some("뭔가")), Engine::Claude);
	}

	/// 2026.12.02 codex-cli 0.164 에서 받은 줄 그대로
	#[test]
	fn codex_turn_becomes_claude_stream() {
		let (v, tr) = lines(Engine::Codex, &[
			r#"{"type":"thread.started","thread_id":"01a23523-86ca-7270-801f-d4ac4e00ff17"}"#,
			r#"{"type":"turn.started"}"#,
			r#"{"type":"item.completed","item":{"id":"item_0","type":"error","message":"This session was recorded with model x"}}"#,
			r#"{"type":"item.completed","item":{"id":"item_0","type":"agent_message","text":"I'll update a.txt."}}"#,
			r#"{"type":"item.started","item":{"id":"item_1","type":"command_execution","command":"cat a.txt","aggregated_output":"","exit_code":null,"status":"in_progress"}}"#,
			r#"{"type":"item.completed","item":{"id":"item_1","type":"command_execution","command":"cat a.txt","aggregated_output":"hello","exit_code":0,"status":"completed"}}"#,
			r#"{"type":"item.completed","item":{"id":"item_2","type":"file_change","changes":[{"path":"C:\\d\\slides\\s1.html","kind":"update"},{"path":"C:\\d\\slides\\s2.html","kind":"add"}],"status":"completed"}}"#,
			r#"{"type":"item.completed","item":{"id":"item_3","type":"agent_message","text":"Done."}}"#,
			r#"{"type":"turn.completed","usage":{"input_tokens":1}}"#,
		], 0);
		assert_eq!(v[0]["subtype"], "init");
		assert_eq!(v[0]["session_id"], "codex:01a23523-86ca-7270-801f-d4ac4e00ff17");
		assert_eq!(tr.sid.as_deref(), Some("codex:01a23523-86ca-7270-801f-d4ac4e00ff17"));
		// 알림(error 항목)은 말로 내보내지 않는다
		let texts: Vec<&str> = v.iter().filter_map(|m| m["event"]["delta"]["text"].as_str()).collect();
		assert_eq!(texts, ["I'll update a.txt.", "Done."]);
		// 도구: 셸 하나 · 파일 둘. 시작(assistant)과 결과(user)가 짝을 이룬다
		let uses: Vec<(String, String)> = v.iter().filter(|m| m["type"] == "assistant").map(|m| (m["message"]["content"][0]["name"].as_str().unwrap().into(), m["message"]["content"][0]["id"].as_str().unwrap().into())).collect();
		assert_eq!(uses.iter().map(|u| u.0.as_str()).collect::<Vec<_>>(), ["Bash", "Edit", "Write"]);
		let done: Vec<&str> = v.iter().filter(|m| m["type"] == "user").map(|m| m["message"]["content"][0]["tool_use_id"].as_str().unwrap()).collect();
		assert_eq!(done, uses.iter().map(|u| u.1.as_str()).collect::<Vec<_>>());
		let edit = v.iter().find(|m| m["message"]["content"][0]["name"] == "Edit").unwrap();
		assert_eq!(edit["message"]["content"][0]["input"]["file_path"], "C:\\d\\slides\\s1.html");
		// 끝은 하나, 마지막 말이 답이다
		let res: Vec<&Value> = v.iter().filter(|m| m["type"] == "result").collect();
		assert_eq!(res.len(), 1);
		assert_eq!(res[0]["result"], "Done.");
		assert_eq!(res[0]["is_error"], false);
	}

	#[test]
	fn codex_models_keep_listed_ones_in_priority_order() {
		let text = r#"{"models":[
			{"slug":"b","display_name":"B","visibility":"list","priority":3,"supported_reasoning_levels":[{"effort":"low"},{"effort":"high"}]},
			{"slug":"hidden","display_name":"H","visibility":"hide","priority":1},
			{"slug":"a","visibility":"list","priority":2}
		]}"#;
		let v = codex_models(text);
		assert_eq!(v.iter().map(|m| m["id"].as_str().unwrap()).collect::<Vec<_>>(), ["a", "b"]);
		assert_eq!(v[0]["name"], "a", "이름이 없으면 slug");
		assert_eq!(v[1]["efforts"], serde_json::json!(["low", "high"]));
		assert!(codex_models("").is_empty());
	}

	#[test]
	fn codex_failure_and_crash_end_as_errors() {
		let (v, _) = lines(Engine::Codex, &[r#"{"type":"thread.started","thread_id":"abc-1"}"#, r#"{"type":"turn.failed","error":{"message":"usage limit"}}"#], 1);
		let res: Vec<&Value> = v.iter().filter(|m| m["type"] == "result").collect();
		assert_eq!(res.len(), 1, "끝 사건을 받았으면 프로세스가 끝날 때 또 만들지 않는다");
		assert_eq!(res[0]["is_error"], true);
		assert_eq!(res[0]["result"], "usage limit");
		// 끝 사건 없이 죽음
		let (v, _) = lines(Engine::Codex, &[r#"{"type":"error","message":"stream disconnected"}"#], 1);
		assert_eq!(v.last().unwrap()["type"], "result");
		assert_eq!(v.last().unwrap()["is_error"], true);
		assert_eq!(v.last().unwrap()["result"], "stream disconnected");
		// 멈춤으로 끔: 끝 사건을 지어내지 않는다
		let (v, _) = lines(Engine::Codex, &[r#"{"type":"thread.started","thread_id":"abc-1"}"#], 1);
		assert!(v.iter().all(|m| m["type"] != "result"));
	}

	#[test]
	fn tool_ids_differ_between_turns() {
		let one = r#"{"type":"item.completed","item":{"id":"item_1","type":"command_execution","command":"ls","exit_code":0,"status":"completed"}}"#;
		let (a, _) = lines(Engine::Codex, &[one], 0);
		let (b, _) = lines(Engine::Codex, &[one], 0);
		let id = |v: &Vec<Value>| v.iter().find(|m| m["type"] == "assistant").unwrap()["message"]["content"][0]["id"].as_str().unwrap().to_string();
		assert_ne!(id(&a), id(&b));
	}

	#[test]
	fn gemini_stream_becomes_claude_stream() {
		let (v, tr) = lines(Engine::Gemini, &[
			r#"{"type":"init","timestamp":"t","session_id":"0f8c2a6e-1b2c-4d5e-8f90-123456789abc","model":"gemini-2.5-pro"}"#,
			r#"{"type":"message","role":"user","content":"make it blue"}"#,
			r#"{"type":"message","role":"assistant","content":"Reading ","delta":true}"#,
			r#"{"type":"message","role":"assistant","content":"the slide.","delta":true}"#,
			r#"{"type":"tool_use","tool_name":"read_file","tool_id":"r1","parameters":{"file_path":"slides/s1.html"}}"#,
			r#"{"type":"tool_result","tool_id":"r1","status":"success","output":""}"#,
			r#"{"type":"tool_use","tool_name":"replace","tool_id":"e1","parameters":{"file_path":"slides/s1.html","old_string":"red","new_string":"blue"}}"#,
			r#"{"type":"tool_result","tool_id":"e1","status":"error","error":{"message":"no match"}}"#,
			r#"{"type":"message","role":"assistant","content":"Made it blue.","delta":true}"#,
			r#"{"type":"result","status":"success","stats":{}}"#,
		], 0);
		assert_eq!(tr.sid.as_deref(), Some("gemini:0f8c2a6e-1b2c-4d5e-8f90-123456789abc"));
		let uses: Vec<&str> = v.iter().filter(|m| m["type"] == "assistant").map(|m| m["message"]["content"][0]["name"].as_str().unwrap()).collect();
		assert_eq!(uses, ["Read", "Edit"]);
		let edit = v.iter().find(|m| m["message"]["content"][0]["name"] == "Edit").unwrap();
		assert_eq!(edit["message"]["content"][0]["input"]["new_string"], "blue");
		let errs: Vec<bool> = v.iter().filter(|m| m["type"] == "user").map(|m| m["message"]["content"][0]["is_error"].as_bool().unwrap()).collect();
		assert_eq!(errs, [false, true]);
		// 글 덩이는 도구 앞에서 닫히고 새 덩이로 다시 열린다
		let starts = v.iter().filter(|m| m["event"]["type"] == "content_block_start" && m["event"]["content_block"]["type"] == "text").count();
		let stops_before_tool = v.iter().position(|m| m["type"] == "assistant").map(|i| v[..i].iter().any(|m| m["event"]["type"] == "content_block_stop")).unwrap();
		assert_eq!(starts, 2);
		assert!(stops_before_tool);
		let res = v.iter().find(|m| m["type"] == "result").unwrap();
		assert_eq!(res["result"], "Made it blue.");
		assert_eq!(res["is_error"], false);
	}

	#[test]
	fn gemini_error_result() {
		let (v, _) = lines(Engine::Gemini, &[r#"{"type":"result","status":"error","error":{"type":"FatalAuthenticationError","message":"Please log in"}}"#], 1);
		let res: Vec<&Value> = v.iter().filter(|m| m["type"] == "result").collect();
		assert_eq!(res.len(), 1);
		assert_eq!(res[0]["is_error"], true);
		assert_eq!(res[0]["result"], "Please log in");
	}

	#[test]
	fn codex_args_follow_mode_and_isolation() {
		use crate::claude::Mode;
		let sys = Path::new("sys.md");
		let ask = |mode, open, resume| Ask { engine: Engine::Codex, prompt: "do it", system: "SYSTEM", model: "gpt-x", effort: "max", resume, mode, open, agent: None, web: false };
		let p = prepare(&ask(Mode::Edit, false, None), sys);
		let a = p.args.join(" ");
		assert!(a.starts_with("exec --json"));
		assert!(a.contains("--ignore-user-config --ignore-rules"));
		assert!(a.contains("--sandbox workspace-write"));
		assert!(a.contains("-m gpt-x"));
		assert!(a.contains("model_reasoning_effort=\"xhigh\""));
		assert!(a.ends_with(" -"), "요청은 표준 입력으로");
		assert!(p.input.starts_with("<app_instructions>\nSYSTEM"));
		assert!(p.input.ends_with("do it"));
		// 점검은 읽기만 · 내 설정 사용이면 샌드박스도 사용자 설정
		assert!(prepare(&ask(Mode::Review, false, None), sys).args.join(" ").contains("--sandbox read-only"));
		let open = prepare(&ask(Mode::Edit, true, None), sys).args.join(" ");
		assert!(!open.contains("--sandbox") && !open.contains("--ignore-user-config"));
		// 이어 쓰기: resume <id> - 가 맨 뒤
		let r = prepare(&ask(Mode::Edit, false, Some("01a23524-7258-7d51-861e-4298b03824a9")), sys).args;
		assert_eq!(r[r.len() - 3..], ["resume", "01a23524-7258-7d51-861e-4298b03824a9", "-"]);
	}

	#[test]
	fn codex_gets_the_agent_server_only_when_editing() {
		use crate::claude::Mode;
		let sys = Path::new("sys.md");
		let server = || AgentServer { command: r"C:\Program Files\ClaudePPT\claudeppt.exe".into(), args: vec!["mcp".into(), "--deck".into(), r"C:\w\s1".into()], port: 4321, token: "tok".into() };
		let ask = |mode, web| Ask { engine: Engine::Codex, prompt: "p", system: "S", model: "", effort: "", resume: None, mode, open: false, agent: Some(server()), web };
		let a = prepare(&ask(Mode::Edit, false), sys).args;
		// 역슬래시는 TOML 기본 글로 두 번
		assert!(a.contains(&r#"mcp_servers.cppt.command="C:\\Program Files\\ClaudePPT\\claudeppt.exe""#.to_string()));
		assert!(a.contains(&r#"mcp_servers.cppt.args=["mcp", "--deck", "C:\\w\\s1"]"#.to_string()));
		assert!(a.contains(&r#"mcp_servers.cppt.env.CPPT_AGENT_TOKEN="tok""#.to_string()));
		assert!(a.contains(&r#"mcp_servers.cppt.default_tools_approval_mode="approve""#.to_string()));
		assert!(!a.join(" ").contains("web_search"), "웹 찾기는 켤 때만");
		assert!(prepare(&ask(Mode::Edit, true), sys).args.join(" ").contains("web_search=\"live\""));
		// 점검 검토에는 붙지 않는다
		assert!(!prepare(&ask(Mode::Review, false), sys).args.join(" ").contains("mcp_servers"));
	}

	#[test]
	fn gemini_args_and_system_file() {
		use crate::claude::Mode;
		let sys = Path::new("C:/d/.claudeppt/run/system.md");
		let ask = |mode, resume| Ask { engine: Engine::Gemini, prompt: "do it", system: "S", model: "", effort: "high", resume, mode, open: false, agent: None, web: false };
		let p = prepare(&ask(Mode::Edit, Some("0f8c2a6e-1b2c-4d5e-8f90-123456789abc")), sys);
		assert_eq!(p.args.join(" "), "--output-format stream-json --approval-mode auto_edit -e none --resume 0f8c2a6e-1b2c-4d5e-8f90-123456789abc");
		assert_eq!(p.envs, [("GEMINI_SYSTEM_MD".to_string(), "C:/d/.claudeppt/run/system.md".to_string())]);
		assert_eq!(p.input, "do it", "지침은 파일로 가고 요청에 붙지 않는다");
		assert!(prepare(&ask(Mode::Fonts, None), sys).args.join(" ").contains("--approval-mode default -e none --allowed-tools google_web_search,web_fetch"));
	}

	#[test]
	fn npm_shim_runs_its_script_with_node() {
		let d = std::env::temp_dir().join(format!("cppt-engine-{}", std::process::id()));
		let _ = std::fs::remove_dir_all(&d);
		let js = d.join("node_modules").join("@google").join("gemini-cli").join("dist").join("index.js");
		std::fs::create_dir_all(js.parent().unwrap()).unwrap();
		std::fs::write(&js, "").unwrap();
		std::fs::write(d.join("node.exe"), "").unwrap();
		// npm 이 쓰는 .cmd 의 꼴
		std::fs::write(d.join("gemini.cmd"), "@ECHO off\r\nIF EXIST \"%dp0%\\node.exe\" (\r\n  SET \"_prog=%dp0%\\node.exe\"\r\n)\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & \"%_prog%\"  \"%dp0%\\node_modules\\@google\\gemini-cli\\dist\\index.js\" %*\r\n").unwrap();
		let l = launch_of(&d.join("gemini.cmd")).unwrap();
		assert_eq!(l.program, d.join("node.exe"));
		assert_eq!(PathBuf::from(&l.pre[0]), js);
		let _ = std::fs::remove_dir_all(&d);
	}

	#[test]
	fn known_places_per_engine() {
		let env = |k: &str| match k {
			"APPDATA" => Some(PathBuf::from(r"C:\Users\me\AppData\Roaming")),
			"LOCALAPPDATA" => Some(PathBuf::from(r"C:\Users\me\AppData\Local")),
			_ => None,
		};
		let s = |v: Vec<PathBuf>| v.iter().map(|p| p.to_string_lossy().replace('/', "\\")).collect::<Vec<_>>();
		assert_eq!(s(known_places(Engine::Codex, env)), [r"C:\Users\me\AppData\Local\Programs\OpenAI\Codex\bin\codex.exe", r"C:\Users\me\AppData\Roaming\npm\codex.cmd"]);
		assert_eq!(s(known_places(Engine::Gemini, env)), [r"C:\Users\me\AppData\Roaming\npm\gemini.cmd"]);
	}
}

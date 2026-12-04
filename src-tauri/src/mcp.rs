// 턴 도구 다리: 앱 안 Claude(또는 Codex)에게 슬라이드를 그려 보고 재는 도구를 MCP 로 준다 (2026.12.03).
//
// 앱 안 Claude 는 파일 도구만 있어 자기가 쓴 슬라이드가 어떻게 그려졌는지 몰랐다. 앱 밖 에이전트는 CLI 의 shot · audit · inspect 로 보며 고치는데,
// 앱 안 Claude 가 오히려 눈이 없었다. 조사와 실측: design/앱 안 Claude 도구/조사 보고서.md
//
//   띄우기   claude.rs 가 턴마다 MCP 설정을 만들어 `decko.exe mcp --deck <작업 사본>` 을 붙인다.
//            포트 · 열쇠는 환경 변수(DECKO_AGENT_PORT · DECKO_AGENT_TOKEN)로만 받는다. control.json 의 바깥 열쇠는 쓰지 않는다.
//   통로     표준 입출력으로 MCP(JSON-RPC 한 줄씩)를 말하고, tools/call 은 제어 통로(control.rs 「턴 도구」)로 앱에 넘긴다.
//            앱의 화면(remote.ts agent_*)이 그리고 재어 MCP 내용(글 · 그림)으로 답한다. 이 프로세스는 옮기기만 한다.
//   울타리   다룰 폴더는 띄울 때 받은 --deck 하나다. 도구 입력에는 경로를 받지 않는다 (슬라이드 번호 · 배율 · 찾을 말만).
//            앱도 지금 도는 턴의 작업 사본만 받는다 (control.rs agent). Codex 에서는 이 프로세스가 샌드박스 밖에서 돈다: 그래서 경로를 받지 않는다.
//
// 도구 설명이 쓰는 법을 들고 다닌다. 언제 · 몇 번 쓰는지는 여기 description 에 적는다 (시스템 프롬프트는 prompt.ts 「Checking your work」).

use serde_json::{Value, json};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpStream;
use std::time::Duration;

/// 도구 목록: 이름은 control.rs AGENT_CMDS 와 같다. Claude 에게는 mcp__decko__<이름> 으로 보인다
fn tools() -> Value {
	let slides = |what: &str| json!({ "type": "array", "items": { "type": "integer", "minimum": 1 }, "description": what });
	json!([
		{
			"name": "look",
			"description": "Render slides exactly as the app draws them and see the pictures, with the app's rule check for each slide (text overflowing its box or the slide, low contrast, margins, template fonts, colors and sizes). Use it after you finish writing or restyling a slide, and once more after fixing what you saw. Do not call it after every small edit. Up to 6 slides per call; slide numbers follow deck.json order (1 = first). If the deck has no slide numbers yet because you just added slides, update deck.json first.",
			"inputSchema": {
				"type": "object",
				"properties": {
					"slides": slides("Slide numbers to render, 1-based."),
					"scale": { "type": "number", "minimum": 0.25, "maximum": 1, "description": "Picture scale. Default 1 for one or two slides, 0.5 for more (an overview of the layout costs fewer tokens)." }
				},
				"required": ["slides"]
			}
		},
		{
			"name": "measure",
			"description": "Run the app's rule check without pictures: text overflowing its box or the slide, low contrast, margins, fonts, colors and sizes outside the template, title position, wording rules. Fast and cheap. Use it after a change that touched many slides, or to confirm a fix. Returns, per slide, what is wrong and how to fix it.",
			"inputSchema": {
				"type": "object",
				"properties": { "slides": slides("Slide numbers to check, 1-based. Omit for every slide.") }
			}
		},
		{
			"name": "pptx",
			"description": "Show how slides will come out in PowerPoint: elements that become a picture instead of an editable shape or text box (baked, with the reason), anything past the slide edge (overflow), live elements and CSS motion that become still. Use it when the person wants an editable PPTX and you used effects, transforms or live elements.",
			"inputSchema": {
				"type": "object",
				"properties": { "slides": slides("Slide numbers, 1-based. Omit for every slide.") }
			}
		},
		{
			"name": "icon",
			"description": "Find line icons in the app's built-in set (Lucide, about 640 icons for business, data, documents, people, safety, nature and arrows). Search with a Korean or English word ('보안', 'growth', 'calendar'). Returns ready <svg data-icon> elements to paste into slide HTML: size them with width and height, color them with the CSS color property. Prefer these over drawing icons yourself.",
			"inputSchema": {
				"type": "object",
				"properties": {
					"query": { "type": "string", "description": "A word or two describing the icon." },
					"limit": { "type": "integer", "minimum": 1, "maximum": 12, "description": "How many icons to return (default 6)." }
				},
				"required": ["query"]
			}
		},
		{
			"name": "image",
			"description": "Download a picture from a web address into the deck (assets/web/) so a slide can show it offline. Use it for pictures the request points to: screenshots in a project's GitHub README, a product's official images, a diagram on a page the person gave. Find the picture's own address first (read the page with WebFetch; on GitHub use the image path from the README, a blob link is fine too). PNG, JPG, GIF and WebP up to 15 MB; SVG is refused. Works only when web search is on in Decko. Returns the saved path and pixel size.",
			"inputSchema": {
				"type": "object",
				"properties": {
					"url": { "type": "string", "description": "The picture's web address (http or https)." },
					"name": { "type": "string", "description": "A short English file name for it, like 'dashboard' or 'login-screen'. Optional." }
				},
				"required": ["url"]
			}
		},
		{
			"name": "fonts",
			"description": "List font families installed on this PC. PowerPoint shows only installed fonts, so a font not listed here falls back to another one in the exported PPTX. Use it before you introduce a font the template does not name.",
			"inputSchema": {
				"type": "object",
				"properties": { "query": { "type": "string", "description": "Part of a font name to filter by (Korean or English). Omit to list all." } }
			}
		}
	])
}

struct Bridge {
	deck: String,
	port: u16,
	token: String,
}

impl Bridge {
	/// 앱에 명령 하나: 한 연결에 한 줄 (control.rs serve)
	fn call(&self, cmd: &str, mut args: Value) -> Result<Value, String> {
		args["dir"] = json!(self.deck);
		let addr = std::net::SocketAddr::from(([127, 0, 0, 1], self.port));
		let mut s = TcpStream::connect_timeout(&addr, Duration::from_secs(3)).map_err(|e| format!("The app did not answer ({e}). It may have been closed."))?;
		s.write_all(format!("{}\n", json!({ "token": self.token, "cmd": cmd, "args": args })).as_bytes()).map_err(|e| e.to_string())?;
		let mut line = String::new();
		BufReader::new(s).read_line(&mut line).map_err(|e| e.to_string())?;
		let r: Value = serde_json::from_str(&line).map_err(|_| "The app's answer could not be read.".to_string())?;
		if r["ok"].as_bool() == Some(true) { Ok(r["data"].clone()) } else { Err(r["error"].as_str().unwrap_or("The app reported a failure.").to_string()) }
	}
}

/// JSON-RPC 요청 하나 → 답 (알림이면 None)
fn answer(b: &Bridge, m: &Value) -> Option<Value> {
	let id = m.get("id")?.clone();
	let method = m["method"].as_str().unwrap_or("");
	let result = match method {
		"initialize" => json!({
			// 받은 판을 그대로 돌려준다: 이 다리는 tools 만 쓰고, 그 꼴은 판마다 같다
			"protocolVersion": m["params"]["protocolVersion"].as_str().unwrap_or("2025-06-18"),
			"capabilities": { "tools": {} },
			"serverInfo": { "name": "decko", "version": env!("CARGO_PKG_VERSION") },
		}),
		"ping" => json!({}),
		"tools/list" => json!({ "tools": tools() }),
		"tools/call" => {
			let name = m["params"]["name"].as_str().unwrap_or("");
			let args = m["params"]["arguments"].clone();
			let args = if args.is_object() { args } else { json!({}) };
			if !crate::control::AGENT_CMDS.contains(&name) {
				json!({ "content": [{ "type": "text", "text": format!("Unknown tool: {name}") }], "isError": true })
			} else {
				match b.call(name, args) {
					// 화면이 MCP 꼴 그대로({content, isError?}) 돌려준다
					Ok(v) if v["content"].is_array() => v,
					Ok(v) => json!({ "content": [{ "type": "text", "text": v.to_string() }] }),
					Err(e) => json!({ "content": [{ "type": "text", "text": e }], "isError": true }),
				}
			}
		}
		_ => return Some(json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": format!("Method not found: {method}") } })),
	};
	Some(json!({ "jsonrpc": "2.0", "id": id, "result": result }))
}

/// `decko.exe mcp --deck <폴더>`: 표준 입력이 닫힐 때까지(= 턴이 끝날 때까지) 돈다
pub fn serve(args: &[String]) -> i32 {
	let deck = args.windows(2).find(|w| w[0] == "--deck").map(|w| w[1].clone()).unwrap_or_default();
	let port = std::env::var("DECKO_AGENT_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(0);
	let token = std::env::var("DECKO_AGENT_TOKEN").unwrap_or_default();
	if deck.is_empty() || port == 0 || token.is_empty() {
		eprintln!("mcp: --deck 와 DECKO_AGENT_PORT · DECKO_AGENT_TOKEN 이 있어야 한다 (앱이 턴을 띄울 때 준다)");
		return 2;
	}
	let b = Bridge { deck, port, token };
	let stdin = std::io::stdin();
	let mut out = std::io::stdout().lock();
	for line in stdin.lock().lines() {
		let Ok(line) = line else { break };
		let Ok(m) = serde_json::from_str::<Value>(line.trim()) else { continue };
		if let Some(r) = answer(&b, &m) {
			if writeln!(out, "{r}").and_then(|_| out.flush()).is_err() {
				break;
			}
		}
	}
	0
}

#[cfg(test)]
mod tests {
	use super::*;

	fn bridge() -> Bridge {
		// 닫힌 포트: 앱에 넘기는 호출은 「답하지 않음」으로 실패한다
		Bridge { deck: "C:/d".into(), port: 1, token: "t".into() }
	}

	#[test]
	fn lists_the_agent_tools_in_mcp_shape() {
		let r = answer(&bridge(), &json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" })).unwrap();
		let names: Vec<&str> = r["result"]["tools"].as_array().unwrap().iter().map(|t| t["name"].as_str().unwrap()).collect();
		assert_eq!(names, crate::control::AGENT_CMDS);
		for t in r["result"]["tools"].as_array().unwrap() {
			assert_eq!(t["inputSchema"]["type"], "object");
			assert!(t["description"].as_str().unwrap().len() > 60);
			// 경로를 받는 입력이 없어야 한다 (머리말 「울타리」)
			assert!(!t["inputSchema"]["properties"].as_object().unwrap().keys().any(|k| k.contains("dir") || k.contains("path")));
		}
	}

	#[test]
	fn answers_initialize_with_the_clients_version_and_skips_notifications() {
		let r = answer(&bridge(), &json!({ "jsonrpc": "2.0", "id": 0, "method": "initialize", "params": { "protocolVersion": "2025-03-26" } })).unwrap();
		assert_eq!(r["result"]["protocolVersion"], "2025-03-26");
		assert!(r["result"]["capabilities"]["tools"].is_object());
		assert!(answer(&bridge(), &json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).is_none());
		let e = answer(&bridge(), &json!({ "jsonrpc": "2.0", "id": 2, "method": "resources/list" })).unwrap();
		assert_eq!(e["error"]["code"], -32601);
	}

	#[test]
	fn tool_failures_come_back_as_tool_errors_not_protocol_errors() {
		let r = answer(&bridge(), &json!({ "jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": { "name": "look", "arguments": { "slides": [1] } } })).unwrap();
		assert_eq!(r["result"]["isError"], true);
		let r = answer(&bridge(), &json!({ "jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": { "name": "export", "arguments": {} } })).unwrap();
		assert_eq!(r["result"]["isError"], true);
		assert!(r["result"]["content"][0]["text"].as_str().unwrap().contains("Unknown tool"));
	}
}

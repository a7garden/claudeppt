// PowerPoint 에 맡기는 일 — 이 PC 에 PowerPoint 가 깔려 있을 때만 된다. 없으면 오류를 돌려주고, 부른 쪽이 다른 길로 간다.
//   ppt_snapshot  가져온 PPTX 의 원본 쪽 그림을 쪽마다 PNG 로 source/pages/ 에 둔다.
//                 웹으로 옮긴 슬라이드가 원본과 다른 곳을 Claude 가 이 그림과 견주어 고친다 (Read 도구는 그림을 본다). 없으면 조용히 건너뛴다
//   ppt_pdf       내보낸 PPTX 를 PDF 로 저장한다 (리본 「파일 › PDF 로 내보내기」). 글자를 고르고 찾을 수 있고, 숨긴 슬라이드는 빠진다.
//                 PowerPoint 가 없으면 앱이 쪽 그림으로 PDF 를 만든다 (pdf.ts)

use crate::{Res, err};

/// PowerShell 로 PowerPoint 를 부른다. body 는 열린 프레젠테이션 $p 로 할 일이고, 마지막에 쓴 값을 돌려준다.
/// 이미 켜 둔 PowerPoint 를 끄지 않는다 — 우리가 연 파일만 닫고, 열린 프레젠테이션이 없을 때만 끈다.
/// 실패해도 finally 에서 닫는다 — 안 그러면 숨은 POWERPNT.EXE 가 파일을 잡은 채 남는다.
fn with_ppt(pptx: &str, body: &str, fail: &str) -> Res<String> {
	let script = format!(
		"$ErrorActionPreference='Stop';\
		 $pp = New-Object -ComObject PowerPoint.Application;\
		 $p = $null;\
		 try {{\
		   $p = $pp.Presentations.Open('{src}', $true, $false, $false);\
		   {body}\
		 }} finally {{\
		   if ($p) {{ $p.Close() }}; if ($pp.Presentations.Count -eq 0) {{ $pp.Quit() }}\
		 }}",
		src = q(pptx),
	);
	// PowerPoint 가 앞선 일을 닫는 중이면 COM 호출을 거절한다(RPC_E_CALL_REJECTED · 0x8001…) — 잠시 뒤 다시 부른다
	let mut last = String::new();
	for attempt in 0..4 {
		if attempt > 0 {
			std::thread::sleep(std::time::Duration::from_millis(1500 * attempt));
		}
		let mut c = std::process::Command::new("powershell");
		crate::hidden(&mut c);
		let o = c.args(["-NoProfile", "-NonInteractive", "-Command", &script]).output().map_err(err)?;
		if o.status.success() {
			return Ok(String::from_utf8_lossy(&o.stdout).trim().to_string());
		}
		// PowerShell 은 콘솔 코드 페이지(CP949)로 오류를 쓴다
		last = crate::fonts::decode(&o.stderr).lines().find(|l| !l.trim().is_empty()).unwrap_or(fail).to_string();
		if !last.contains("0x8001") {
			break;
		}
	}
	Err(last)
}

/// PowerShell 작은따옴표 글 안에 넣을 경로
fn q(s: &str) -> String {
	s.replace('\'', "''")
}

#[tauri::command]
pub async fn ppt_snapshot(pptx: String, out_dir: String, width: u32, height: u32) -> Res<u32> {
	tokio::task::spawn_blocking(move || {
		std::fs::create_dir_all(&out_dir).map_err(err)?;
		let body = format!(
			"$i = 1; foreach ($s in $p.Slides) {{ $s.Export((Join-Path '{out}' ($i.ToString() + '.png')), 'PNG', {width}, {height}); $i++ }}; Write-Output ($i - 1)",
			out = q(&out_dir),
		);
		Ok(with_ppt(&pptx, &body, "PowerPoint 로 그림을 뽑지 못했다")?.parse().unwrap_or(0))
	})
	.await
	.map_err(err)?
}

/// PPTX → PDF. 32 = ppSaveAsPDF. 숨긴 슬라이드는 PowerPoint 가 뺀다 (2026.12.01 이 PC 의 PowerPoint 로 확인)
#[tauri::command]
pub async fn ppt_pdf(pptx: String, pdf: String) -> Res<()> {
	tokio::task::spawn_blocking(move || {
		with_ppt(&pptx, &format!("$p.SaveAs('{}', 32)", q(&pdf)), "PowerPoint 로 PDF 를 만들지 못했다").map(|_| ())
	})
	.await
	.map_err(err)?
}

#[cfg(test)]
mod tests {
	/// PowerPoint 가 있는 PC 에서만 — CPPT_PDF_TEST=<pptx 경로> 를 주고 `cargo test --lib ppt_pdf_real -- --ignored`
	#[test]
	#[ignore]
	fn ppt_pdf_real() {
		let src = std::env::var("CPPT_PDF_TEST").expect("CPPT_PDF_TEST");
		let out = std::env::temp_dir().join("cppt-ppt-pdf-test.pdf");
		let _ = std::fs::remove_file(&out);
		let rt = tokio::runtime::Runtime::new().unwrap();
		rt.block_on(super::ppt_pdf(src, out.to_string_lossy().into_owned())).unwrap();
		let b = std::fs::read(&out).unwrap();
		assert!(b.starts_with(b"%PDF"), "PDF 가 아니다");
	}
}

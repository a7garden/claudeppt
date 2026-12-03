; 설치 프로그램 끼움 (tauri.conf.json bundle.windows.nsis.installerHooks)
;
; 2026.12.03 : 앱 이름을 ClaudePPT 에서 Decko 로 바꿨다. 설치 자리(%LOCALAPPDATA%\<앱 이름>)가 바뀌어
; 옛 앱의 자동 업데이트가 이 설치 프로그램을 돌리면 Decko 는 새 자리에 깔리고 ClaudePPT 가 그대로 남는다 (시작 메뉴 · 프로그램 목록 · claudeppt: 링크).
; 그래서 설치를 마치면 옛 앱을 그 제거 프로그램으로 조용히 지운다. 조용히 지우면 앱 데이터는 남는다(「앱 데이터 지우기」를 고르지 않은 것과 같다).
; 앱 데이터는 Decko 가 처음 뜰 때 새 자리로 옮긴다 (src/legacy.rs app). 옛 앱이 떠 있으면 제거 프로그램이 끈다.
; 업데이트로 깔면(/UPDATE) 설치 프로그램이 바로 가기를 새로 만들지 않는다. 옛 바로 가기가 있던 자리(시작 메뉴 · 바탕 화면)에 Decko 바로 가기를 만든다.
!macro NSIS_HOOK_POSTINSTALL
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ClaudePPT" "UninstallString"
  ReadRegStr $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ClaudePPT" "InstallLocation"
  ${If} $R0 != ""
  ${AndIf} $R1 != ""
    ; 설치 자리는 따옴표로 싸여 있다 ("C:\…\ClaudePPT")
    StrCpy $R2 $R1 1
    ${If} $R2 == '"'
      StrCpy $R1 $R1 "" 1
      StrCpy $R1 $R1 -1
    ${EndIf}
    StrCpy $R3 0
    StrCpy $R4 0
    ${If} ${FileExists} "$SMPROGRAMS\ClaudePPT.lnk"
      StrCpy $R3 1
    ${EndIf}
    ${If} ${FileExists} "$DESKTOP\ClaudePPT.lnk"
      StrCpy $R4 1
    ${EndIf}
    ; _?= : 제거 프로그램을 임시 폴더에 옮겨 띄우지 않고 그 자리에서 돌려, 끝날 때까지 기다린다. 그 대신 제거 프로그램 자신은 남아 뒤에서 지운다
    ExecWait '$R0 /S _?=$R1'
    Delete "$R1\uninstall.exe"
    RMDir "$R1"
    ; 옛 설치 자리 기록. 제거 프로그램은 「앱 데이터 지우기」를 고를 때만 지운다
    DeleteRegKey HKCU "Software\seesun\ClaudePPT"
    ${If} $R3 = 1
    ${AndIfNot} ${FileExists} "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
      !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}
    ${If} $R4 = 1
    ${AndIfNot} ${FileExists} "$DESKTOP\${PRODUCTNAME}.lnk"
      CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
      !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
!macroend

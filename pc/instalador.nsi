; Instalador do MiniBlox Pet: um clique, sem pedir administrador.
Unicode true
!define NOME "MiniBlox Pet"
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\MiniBloxPet"
Name "${NOME}"
OutFile "${SAIDA}"
Icon "icon.ico"
UninstallIcon "icon.ico"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${NOME}"
SetCompressor /SOLID lzma
ShowInstDetails nevershow
ShowUninstDetails nevershow
AutoCloseWindow true
BrandingText "${NOME} ${VERSAO}"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\PortugueseBR.nlf"
VIProductVersion "${VERSAO}.0"
VIAddVersionKey "ProductName" "${NOME}"
VIAddVersionKey "FileDescription" "Instalador do ${NOME}"
VIAddVersionKey "FileVersion" "${VERSAO}"
VIAddVersionKey "LegalCopyright" "GPLv3"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

!macro FECHAR
  nsExec::Exec 'taskkill /F /IM "${NOME}.exe"'
  Pop $0
  Sleep 700
!macroend

Section
  !insertmacro FECHAR
  SetOutPath "$INSTDIR"
  File /r "${PASTA}/*.*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${NOME}.exe"
  CreateShortcut "$SMPROGRAMS\${NOME}.lnk" "$INSTDIR\${NOME}.exe"
  WriteRegStr HKCU "${CHAVE}" "DisplayName" "${NOME}"
  WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}" "Publisher" "X-NEXUS"
  WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\${NOME}.exe"
  WriteRegStr HKCU "${CHAVE}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
  Exec '"$INSTDIR\${NOME}.exe"'
SectionEnd

Section "Uninstall"
  !insertmacro FECHAR
  Delete "$DESKTOP\${NOME}.lnk"
  Delete "$SMPROGRAMS\${NOME}.lnk"
  DeleteRegKey HKCU "${CHAVE}"
  ; so apaga a pasta se for mesmo a do programa
  IfFileExists "$INSTDIR\${NOME}.exe" 0 +2
  RMDir /r "$INSTDIR"
SectionEnd

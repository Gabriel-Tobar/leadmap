' Abre o LeadMap no navegador. Para desligar: Configuracoes, Dados e seguranca, Desligar.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = pasta
On Error Resume Next
instalado = sh.Run("cmd /c where node", 0, True)
If instalado <> 0 Then
  MsgBox "O LeadMap precisa do Node.js 22.18 ou mais novo. Instale em nodejs.org e abra de novo.", 48, "LeadMap"
  WScript.Quit
End If
If Not fso.FolderExists(pasta & "\node_modules") Then
  MsgBox "Primeira abertura: vou instalar os componentes. Leva cerca de um minuto.", 64, "LeadMap"
  sh.Run "cmd /c npm install --omit=dev", 1, True
End If
codigo = sh.Run("node src\server.ts --abrir", 0, True)
If codigo <> 0 Then MsgBox "O LeadMap nao conseguiu abrir. O motivo esta em dados\erros.log.", 48, "LeadMap"

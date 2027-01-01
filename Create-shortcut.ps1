$target=Join-Path $PSScriptRoot 'LeafStudy.cmd'
$shell=New-Object -ComObject WScript.Shell
$link=$shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'LeafStudy.lnk'))
$link.TargetPath=$target
$link.WorkingDirectory=$PSScriptRoot
$link.IconLocation=(Join-Path $PSScriptRoot 'app\logo.ico')
$link.WindowStyle=7
$link.Save()

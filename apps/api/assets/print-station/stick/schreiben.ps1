# Copies the finished folder (bauen.mjs) to the USB stick, and touches nothing else.
#
#   schreiben.ps1 -Before <file>                     shows which stick it would take; changes nothing
#   schreiben.ps1 -Before <file> -Folder <folder> -Serial <number shown> -Size <bytes shown>
#
# -Before: the list of drives from before the stick was plugged in (Get-Disk as JSON). Every
#   drive in it is off limits, whatever it is.
#
# It cannot format, partition or write to a drive directly: there is no such command in here.
# It only copies files into the drive letter of the one stick that passes every check, needs no
# administrator rights, and refuses to go on when anything is unclear.
param(
  [Parameter(Mandatory = $true)][string]$Before,
  [string]$Folder,
  [string]$Serial,
  [long]$Size,
  [switch]$ClearStick
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2

function Stop-Here([string]$why) { Write-Output "STOP: $why"; Write-Output 'Nothing was changed.'; exit 1 }

# The one drive that may be written to. Checked again right before every step that changes something.
function Get-Stick {
  $old = @((Get-Content -Raw -LiteralPath $Before | ConvertFrom-Json) | ForEach-Object { $_ })
  if ($old.Count -lt 1) { Stop-Here 'The list of drives from before is empty.' }
  $disks = @(Get-Disk)
  foreach ($o in $old) {
    if (-not ($disks | Where-Object { $_.UniqueId -eq $o.UniqueId })) { Stop-Here "A drive from the list is missing now: $($o.FriendlyName). Unclear, so not going on." }
  }
  $new = @($disks | Where-Object { $d = $_; -not ($old | Where-Object { $_.UniqueId -eq $d.UniqueId -or $_.Number -eq $d.Number }) })
  if ($new.Count -eq 0) { Stop-Here 'No new drive found. Is the stick plugged in?' }
  if ($new.Count -gt 1) { Stop-Here "More than one new drive: $(($new | ForEach-Object { $_.FriendlyName }) -join ', '). Please unplug everything but the stick." }
  $disk = $new[0]
  if ($disk.BusType -ne 'USB') { Stop-Here "$($disk.FriendlyName) is not a USB drive." }
  if ($disk.IsBoot -or $disk.IsSystem) { Stop-Here "$($disk.FriendlyName) holds Windows." }
  if ($disk.Size -gt 300GB -or $disk.Size -lt 1500MB) { Stop-Here "$($disk.FriendlyName) has $([math]::Round($disk.Size / 1GB)) GB. That does not look like the stick." }
  # Windows itself tells sticks and external hard disks apart.
  $device = Get-CimInstance Win32_DiskDrive -Filter "Index=$($disk.Number)"
  $kind = $device.MediaType
  if ($kind -ne 'Removable Media') { Stop-Here "Windows says $($disk.FriendlyName) is '$kind', not a stick." }
  $volumes = @($disk | Get-Partition | Where-Object { $_.DriveLetter } | Get-Volume)
  if ($volumes.Count -ne 1) { Stop-Here "$($disk.FriendlyName) has $($volumes.Count) drive letters, expected 1." }
  $volume = $volumes[0]
  $letter = [string]$volume.DriveLetter
  if ($letter -notmatch '^[D-Z]$' -or $volume.DriveType -ne 'Removable') { Stop-Here "Drive letter '$letter' is not a stick." }
  if ($letter -eq $env:SystemDrive.Substring(0, 1)) { Stop-Here 'That is the Windows drive.' }
  # Not Get-Disk's SerialNumber: many sticks report only "0" there.
  $number = ([string]$device.PNPDeviceID -split '\\')[-1] -replace '&\d+$', ''
  if ($number.Length -lt 4) { Stop-Here "$($disk.FriendlyName) has no serial number." }
  [pscustomobject]@{
    Name = $disk.FriendlyName; Serial = $number; Size = $disk.Size; Number = $disk.Number
    Letter = $letter; Label = $volume.FileSystemLabel; FileSystem = $volume.FileSystemType; Free = $volume.SizeRemaining
  }
}

$stick = Get-Stick
$root = "$($stick.Letter):\"
$there = @(Get-ChildItem -LiteralPath $root -Force | Where-Object { $_.Name -ne 'System Volume Information' })
Write-Output "Stick: $($stick.Name), $([math]::Round($stick.Size / 1GB, 1)) GB, drive $root, name '$($stick.Label)', $($stick.FileSystem)"
Write-Output "Serial: $($stick.Serial)  Size: $($stick.Size)"
Write-Output "On it now: $($there.Count) files and folders: $(($there | Select-Object -First 12 | ForEach-Object { $_.Name }) -join ', ')"
if ($stick.FileSystem -ne 'FAT32') { Write-Output 'It must be formatted as FAT32 first (in the Explorer).' }

if (-not $Folder) { Write-Output 'Only looked, nothing was changed.'; exit 0 }

if ($stick.FileSystem -ne 'FAT32') { Stop-Here 'Not FAT32.' }
if ($Serial -ne $stick.Serial -or $Size -ne $stick.Size) { Stop-Here 'This is not the stick that was confirmed.' }
if (-not (Test-Path -LiteralPath (Join-Path $Folder 'druck-pc\gesperrt.txt'))) { Stop-Here 'The folder has no list of locked computers.' }
$source = (Resolve-Path -LiteralPath $Folder).ProviderPath.TrimEnd('\')
$files = @(Get-ChildItem -LiteralPath $source -Recurse -File -Force)
$need = ($files | Measure-Object Length -Sum).Sum
if ($there.Count -and -not $ClearStick) { Stop-Here 'The stick is not empty.' }

function Confirm-SameStick {
  $now = Get-Stick
  if ($now.Serial -ne $stick.Serial -or $now.Size -ne $stick.Size -or $now.Letter -ne $stick.Letter -or $now.Number -ne $stick.Number) { Stop-Here 'The stick changed in the meantime.' }
}

if ($there.Count) {
  Confirm-SameStick
  foreach ($item in $there) {
    if (-not $item.FullName.StartsWith($root)) { Stop-Here "$($item.FullName) is not on the stick." }
    Remove-Item -LiteralPath $item.FullName -Recurse -Force
  }
  Write-Output "Removed the $($there.Count) old files and folders from the stick."
}
Confirm-SameStick
if ((Get-Volume -DriveLetter $stick.Letter).SizeRemaining -lt $need + 50MB) { Stop-Here 'Not enough room on the stick.' }

# The folders first: some are empty.
foreach ($dir in Get-ChildItem -LiteralPath $source -Recurse -Directory -Force) { [void][IO.Directory]::CreateDirectory($root + $dir.FullName.Substring($source.Length + 1)) }
foreach ($file in $files) {
  $to = $root + $file.FullName.Substring($source.Length + 1)
  [IO.File]::Copy($file.FullName, $to, $true)
}
Write-Output "Copied $($files.Count) files, $([math]::Round($need / 1MB)) MB. Checking them..."

$bad = 0
foreach ($file in $files) {
  $to = $root + $file.FullName.Substring($source.Length + 1)
  if ((Get-FileHash -LiteralPath $to).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) { $bad++; Write-Output "DIFFERENT: $to" }
}
if ($bad) { Write-Output "$bad files are wrong. Do not use the stick."; exit 1 }
Write-Output 'All files are the same. The stick is ready.'

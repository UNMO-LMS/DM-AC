# change9.ps1 - Team Chat: speech-bubble cards with a pop-in text animation after the shimmer. Needs change7.
# Frontend only. Run from the Code2 folder. Plain ASCII, so it can be saved under any name.
# Apply: .\change9.ps1     Undo: .\change9.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Dec([string]$b) { [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String(($b -replace "\s", ""))) }

$bubble  = "frontend\src\components\chat\MessageBubble.tsx"
$list    = "frontend\src\components\chat\MessageList.tsx"
$deleted = "frontend\src\components\chat\DeletedMessage.tsx"
$css     = "frontend\src\components\chat\teamChat.css"

$old1 = (Dec @'
cm91bmRlZC1bMTBweF8xMHB4XzNweF8xMHB4XSBweC0zIHB5LTIuNSI=
'@)
$new1 = (Dec @'
dGMtY2FyZCB0Yy1jYXJkLW91dCI=
'@)

$old2 = (Dec @'
cm91bmRlZC1bOXB4XzlweF85cHhfMnB4XSBweC1bMTFweF0gcHktWzlweF0gbWluLXctWzE4MHB4XSI=
'@)
$new2 = (Dec @'
dGMtY2FyZCB0Yy1jYXJkLWluIg==
'@)

$old3 = (Dec @'
cm91bmRlZC1bMTBweF8xMHB4XzNweF8xMHB4XSI=
'@)
$new3 = (Dec @'
dGMtY2FyZCB0Yy1jYXJkLW91dCI=
'@)

$old4 = (Dec @'
cm91bmRlZC1bOXB4XzlweF85cHhfMnB4XSI=
'@)
$new4 = (Dec @'
dGMtY2FyZCB0Yy1jYXJkLWluIg==
'@)

$old5 = (Dec @'
ICBvbkp1bXBUbz86IChpZDogc3RyaW5nKSA9PiB2b2lkOwp9
'@)
$new5 = (Dec @'
ICBvbkp1bXBUbz86IChpZDogc3RyaW5nKSA9PiB2b2lkOwogIC8qKiBXYWl0IGJlZm9yZSB0aGUgcG9wLWluLCBzbyB0aGUgbWVz
c2FnZXMgb2YgYSBmcmVzaGx5IG9wZW5lZCBjaGF0IGFycml2ZSBvbmUgYWZ0ZXIgYW5vdGhlci4gKi8KICBlbnRlckRlbGF5Pzog
bnVtYmVyOwp9
'@)

$old6 = (Dec @'
c2hvd0hlYWRlciwgb25KdW1wVG8gfSkgPT4gewo=
'@)
$new6 = (Dec @'
c2hvd0hlYWRlciwgb25KdW1wVG8sIGVudGVyRGVsYXkgPSAwIH0pID0+IHsKICBjb25zdCBbZGVsYXldID0gdXNlU3RhdGUoZW50
ZXJEZWxheSk7Cg==
'@)

$old7 = (Dec @'
ICAgIDxkaXYKICAgICAgY2xhc3NOYW1lPXtgdGMtbXNnIA==
'@)
$new7 = (Dec @'
ICAgIDxkaXYKICAgICAgc3R5bGU9e3sgIi0tdGMtZGVsYXkiOiBgJHtkZWxheX1tc2AgfSBhcyBSZWFjdC5DU1NQcm9wZXJ0aWVz
fQogICAgICBjbGFzc05hbWU9e2B0Yy1tc2cg
'@)

$old8 = (Dec @'
ICBjb25zdCBpc0luaXRpYWxMb2FkUmVmID0gdXNlUmVmKHRydWUpOwo=
'@)
$new8 = (Dec @'
ICBjb25zdCBpc0luaXRpYWxMb2FkUmVmID0gdXNlUmVmKHRydWUpOwogIC8vIE9ubHkgdGhlIGZpcnN0IHBhaW50IG9mIGEgY2hh
dCAocmlnaHQgYWZ0ZXIgdGhlIHNoaW1tZXIpIGlzIHN0YWdnZXJlZC4KICBjb25zdCBwb3BwZWRSb29tUmVmID0gdXNlUmVmPHN0
cmluZyB8IG51bGw+KG51bGwpOwogIHVzZUVmZmVjdCgoKSA9PiB7CiAgICBpZiAoIW1lc3NhZ2VzUGVuZGluZykgcG9wcGVkUm9v
bVJlZi5jdXJyZW50ID0gYWN0aXZlQ29udmVyc2F0aW9uSWQ7CiAgfSwgW21lc3NhZ2VzUGVuZGluZywgYWN0aXZlQ29udmVyc2F0
aW9uSWRdKTsK
'@)

$old9 = (Dec @'
ICAgICAgICAgICAgICAgIHNob3dIZWFkZXI9e3Nob3dIZWFkZXJ9Cg==
'@)
$new9 = (Dec @'
ICAgICAgICAgICAgICAgIHNob3dIZWFkZXI9e3Nob3dIZWFkZXJ9CiAgICAgICAgICAgICAgICBlbnRlckRlbGF5PXtwb3BwZWRS
b29tUmVmLmN1cnJlbnQgPT09IGFjdGl2ZUNvbnZlcnNhdGlvbklkID8gMCA6IE1hdGgubWF4KDAsIGlkeCAtIE1hdGgubWF4KDAs
IHZpc2libGUubGVuZ3RoIC0gNikpICogOTB9Cg==
'@)

$steps = @(
  @{ Name = "Step 1/10  Card shape for You"; File = $bubble; Old = $old1; New = $new1 }
  @{ Name = "Step 2/10  Card shape for sender"; File = $bubble; Old = $old2; New = $new2 }
  @{ Name = "Step 3/10  Deleted card shape (You)"; File = $deleted; Old = $old3; New = $new3 }
  @{ Name = "Step 4/10  Deleted card shape (sender)"; File = $deleted; Old = $old4; New = $new4 }
  @{ Name = "Step 5/10  Bubble: delay setting"; File = $bubble; Old = $old5; New = $new5 }
  @{ Name = "Step 6/10  Bubble: read the delay once"; File = $bubble; Old = $old6; New = $new6 }
  @{ Name = "Step 7/10  Bubble: apply the delay"; File = $bubble; Old = $old7; New = $new7 }
  @{ Name = "Step 8/10  List: remember which chat already popped in"; File = $list; Old = $old8; New = $new8 }
  @{ Name = "Step 9/10  List: stagger the last six messages"; File = $list; Old = $old9; New = $new9 }
)
$cssBlock = (Dec @'
Ci8qIENhcmRzOiByb3VuZCBsaWtlIGEgc3BlZWNoIGJ1YmJsZSwgd2l0aCBhIHNtYWxsIGNvcm5lciBvbiB0aGUgc2lkZSB0aGV5
IGhhbmcgZnJvbSAqLwoudGMtY2FyZCB7IGJvcmRlci1yYWRpdXM6IDE4cHg7IHBhZGRpbmc6IDhweCAxNHB4OyBhbmltYXRpb246
IHRjLWJ1YmJsZSA1NjBtcyBjdWJpYy1iZXppZXIoMC4zNCwgMS41NiwgMC42NCwgMSkgdmFyKC0tdGMtZGVsYXksIDBtcykgYmFj
a3dhcmRzOyB9Ci50Yy1jYXJkLWluIHsgYm9yZGVyLWJvdHRvbS1sZWZ0LXJhZGl1czogNHB4OyB0cmFuc2Zvcm0tb3JpZ2luOiBi
b3R0b20gbGVmdDsgfQoudGMtY2FyZC1vdXQgeyBib3JkZXItYm90dG9tLXJpZ2h0LXJhZGl1czogNHB4OyB0cmFuc2Zvcm0tb3Jp
Z2luOiBib3R0b20gcmlnaHQ7IH0KLnRjLXR5cGluZy1idWJibGUgeyBib3JkZXItcmFkaXVzOiAxOHB4IDE4cHggMThweCA0cHg7
IH0KCi8qIFBvcC1pbjogdGhlIGNhcmQgc3ByaW5ncyB1cCBvdXQgb2YgYSBibHVyLCB0aGUgbmFtZSBsaW5lIGZhZGVzIGluIHdp
dGggaXQgKi8KLnRjLW1zZyB7IGFuaW1hdGlvbjogbm9uZTsgfQoudGMtbXNnIC50Yy1oZWFkIHsgYW5pbWF0aW9uOiB0Yy1mYWRl
IDMwMG1zIGVhc2Utb3V0IHZhcigtLXRjLWRlbGF5LCAwbXMpIGJhY2t3YXJkczsgfQpAa2V5ZnJhbWVzIHRjLWJ1YmJsZSB7IGZy
b20geyBvcGFjaXR5OiAwOyBzY2FsZTogMC42OyB0cmFuc2xhdGU6IDAgOHB4OyBmaWx0ZXI6IGJsdXIoNnB4KTsgfSB0byB7IG9w
YWNpdHk6IDE7IHNjYWxlOiAxOyB0cmFuc2xhdGU6IDAgMDsgZmlsdGVyOiBibHVyKDApOyB9IH0KQG1lZGlhIChwcmVmZXJzLXJl
ZHVjZWQtbW90aW9uOiByZWR1Y2UpIHsgLnRjLWNhcmQsIC50Yy1tc2cgLnRjLWhlYWQgeyBhbmltYXRpb246IG5vbmU7IH0gfQo=
'@)

# Work in memory first; files are written only if every step matches.
$content = @{}
$crlf = @{}
foreach ($file in @($bubble, $list, $deleted, $css)) {
    $path = Join-Path $root $file
    if (-not (Test-Path $path)) { throw "Not found: $file. Run this from the Code2 folder. Nothing was changed." }
    $raw = [System.IO.File]::ReadAllText($path)
    $crlf[$file] = $raw.Contains("`r`n")
    $content[$file] = $raw.Replace("`r`n", "`n")
}

$changed = @{}
foreach ($s in $steps) {
    $s.Old = $s.Old.Replace("`r`n", "`n"); $s.New = $s.New.Replace("`r`n", "`n")
    if ($Undo) { $from = $s.New; $to = $s.Old } else { $from = $s.Old; $to = $s.New }
    $text = $content[$s.File]
    # New text can contain the old text (and the reverse), so check the target first.
    if ($text.Contains($to) -and ((-not $Undo) -or (-not $text.Contains($from)))) {
        Write-Host "$($s.Name)  -> already done, skipped" -ForegroundColor Yellow
        continue
    }
    $count = ($text.Length - $text.Replace($from, "").Length) / $from.Length
    if ($count -ne 1) { throw "$($s.Name): expected 1 match in $($s.File), found $count. Nothing was changed." }
    $content[$s.File] = $text.Replace($from, $to)
    $changed[$s.File] = $true
    Write-Host "$($s.Name)  -> OK" -ForegroundColor Green
}

$cssBlock = $cssBlock.Replace("`r`n", "`n")
$name = "Step 10/10  Shape and animation styles"
if ($content[$css].Contains($cssBlock) -ne $Undo.IsPresent) { Write-Host "$name  -> already done, skipped" -ForegroundColor Yellow }
else {
    if ($Undo) { $content[$css] = $content[$css].Replace($cssBlock, "") } else { $content[$css] = $content[$css] + $cssBlock }
    $changed[$css] = $true
    Write-Host "$name  -> OK" -ForegroundColor Green
}

foreach ($file in $changed.Keys) {
    $out = $content[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "Saved: $file"
}

if ($changed.Count -eq 0) { Write-Host "Nothing to change." -ForegroundColor Yellow }
else { Write-Host "Done. Refresh the chat page." -ForegroundColor Cyan }
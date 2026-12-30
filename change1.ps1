# change11.ps1 - Team Chat: light red conversation list, no side strip on the open chat. Needs change10.
# Frontend only. Run from the Code2 folder.
# Apply: .\change11.ps1     Undo: .\change11.ps1 -Undo     Overwrite files with local edits: .\change11.ps1 -Force
param([switch]$Undo, [switch]$Force)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root ".change-backups\team-chat-ui-11"

if (-not (Test-Path (Join-Path $root "frontend\src\components\chat\ChatShell.tsx"))) {
    throw "Run this from the Code2 folder. Nothing was changed."
}

function Get-Norm([string]$path) { [System.IO.File]::ReadAllText($path).Replace("`r`n", "`n") }
function Get-Hash([string]$text) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    ([System.BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($text)))).Replace("-", "")
}

if (-not (Select-String -Path (Join-Path $root "frontend\src\components\chat\teamChat.css") -Pattern "tc-split" -Quiet)) {
    throw "Run change10.ps1 first. Nothing was changed."
}

$files = @(
  @{ Path = 'frontend\src\components\chat\chatTheme.tsx'; Old = '36F8FFC6CD9FD1B002C751D5579D21E0E331A02BC4642EB573C22ACDF3F99313'; Bin = $false; New = @'
aW1wb3J0IFJlYWN0IGZyb20gInJlYWN0IjsKaW1wb3J0IHsgQ29uZmlnUHJvdmlkZXIgfSBmcm9tICJhbnRkIjsKCi8qKiBTaW5n
bGUgc291cmNlIG9mIHRydXRoIGZvciBUZWFtIENoYXQgY29sb3JzIGFuZCByYWRpaS4gQ2hhbmdlIGEgdmFsdWUgaGVyZSB0byBy
ZXN0eWxlIHRoZSB3aG9sZSBtb2R1bGUuICovCmV4cG9ydCBjb25zdCBjaGF0VG9rZW5zID0gewogIHByaW1hcnk6ICIjQTgxMDFC
IiwKICBwcmltYXJ5SG92ZXI6ICIjOEYwRTE4IiwKICBwcmltYXJ5U29mdDogIiNGQ0VCRUMiLAogIHNlbGVjdGVkOiAiI0ZDRTRF
NiIsCiAgb3V0Z29pbmc6ICIjRkZGNEYzIiwKICBvdXRnb2luZ0JvcmRlcjogIiNGMUREREMiLAogIHN1cmZhY2U6ICIjRkZGRkZG
IiwKICBjYW52YXM6ICIjRkFGQUZBIiwKICBpbnB1dDogIiNGM0Y1RjciLAogIGNoaXA6ICIjRjVGNkY4IiwKICBib3JkZXI6ICIj
RTlFQkVGIiwKICBkaXZpZGVyOiAiI0VFRUVFRSIsCiAgZGFyazogIiMxNzFEMkIiLAogIGhlYWRpbmc6ICIjMjAyNjMzIiwKICB0
ZXh0OiAiIzMwMzY0MCIsCiAgbXV0ZWQ6ICIjNzM3Qjg3IiwKICBzdWJ0bGU6ICIjOUNBM0FGIiwKICBpY29uOiAiIzU4NjI3MyIs
CiAgc2VuZGVyOiAiIzI1NUE5QiIsCiAgb25saW5lOiAiIzMyOTY1QiIsCiAgcmVhZDogIiMzNjkzQzIiLAogIHdhdmU6ICIjRDdE
RUU3IiwKICBkZWxldGVkV2lkdGg6ICIxNjlweCIsCiAgZGVsZXRlZEZvbnQ6ICIxMHB4IiwKICBtZXRhRm9udDogIjlweCIsCiAg
Zm9udDogIkludGVyLCBzeXN0ZW0tdWksIC1hcHBsZS1zeXN0ZW0sICdTZWdvZSBVSScsIHNhbnMtc2VyaWYiLAogIHRleHRUaXRs
ZTogIjEzcHgiLAogIHRleHRCb2R5OiAiMTFweCIsCiAgdGV4dFNtYWxsOiAiMTBweCIsCiAgdGV4dE1ldGE6ICI5cHgiLAogIGhl
YWRlckJnOiAiI0VFRjBGNSIsCiAgbGlzdEJnOiAiI0ZGRjVGNSIsCiAgbGlzdERpdmlkZXI6ICIjRjVFMUUyIiwKICBzcGxpdHRl
cjogIiNEREUxRTkiLAogIGhlYWRlckJvcmRlcjogIiNEREUxRTkiLAogIGhvdmVyOiAiI0Y0RjVGOCIsCiAgc2hhZGU6ICJyZ2Jh
KDE1LDIzLDQyLDAuMDYpIiwKICBzaGFkZVN0cm9uZzogInJnYmEoMTUsMjMsNDIsMC4xMikiLAogIGZhc3Q6ICIxODBtcyIsCiAg
c21vb3RoOiAiMjYwbXMiLAogIHNoaW1tZXJCYXNlOiAiI0U5RUJFRiIsCiAgc2hpbW1lckxpZ2h0OiAiI0Y3RjhGQSIsCn0gYXMg
Y29uc3Q7Cgpjb25zdCB0b1ZhciA9IChrZXk6IHN0cmluZykgPT4gYC0tdGMtJHtrZXkucmVwbGFjZSgvW0EtWl0vZywgKGMpID0+
IGAtJHtjLnRvTG93ZXJDYXNlKCl9YCl9YDsKCmNvbnN0IGNzc1ZhcmlhYmxlcyA9IGA6cm9vdHske09iamVjdC5lbnRyaWVzKGNo
YXRUb2tlbnMpCiAgLm1hcCgoW2tleSwgdmFsdWVdKSA9PiBgJHt0b1ZhcihrZXkpfToke3ZhbHVlfWApCiAgLmpvaW4oIjsiKX19
YDsKCmNvbnN0IGFudGRUaGVtZSA9IHsKICB0b2tlbjogewogICAgY29sb3JQcmltYXJ5OiBjaGF0VG9rZW5zLnByaW1hcnksCiAg
ICBjb2xvckVycm9yOiBjaGF0VG9rZW5zLnByaW1hcnksCiAgICBjb2xvckVycm9ySG92ZXI6IGNoYXRUb2tlbnMucHJpbWFyeUhv
dmVyLAogICAgY29sb3JFcnJvckJnOiBjaGF0VG9rZW5zLnByaW1hcnlTb2Z0LAogICAgY29sb3JUZXh0OiBjaGF0VG9rZW5zLnRl
eHQsCiAgICBjb2xvclRleHRQbGFjZWhvbGRlcjogY2hhdFRva2Vucy5tdXRlZCwKICAgIGNvbG9yQm9yZGVyOiBjaGF0VG9rZW5z
LmJvcmRlciwKICAgIGJvcmRlclJhZGl1czogOSwKICAgIGZvbnRGYW1pbHk6IGNoYXRUb2tlbnMuZm9udCwKICAgIGZvbnRTaXpl
OiAxMSwKICB9LAogIGNvbXBvbmVudHM6IHsKICAgIFNwbGl0dGVyOiB7IHNwbGl0QmFyU2l6ZTogMiwgc3BsaXRUcmlnZ2VyU2l6
ZTogMTAgfSwKICAgIFNrZWxldG9uOiB7IGdyYWRpZW50RnJvbUNvbG9yOiBjaGF0VG9rZW5zLnNoaW1tZXJCYXNlLCBncmFkaWVu
dFRvQ29sb3I6IGNoYXRUb2tlbnMuc2hpbW1lckxpZ2h0IH0sCiAgfSwKfTsKCi8qKiBQb3B1cHMgb3BlbmVkIGZyb20gdGhlIGZs
b2F0aW5nIHdpZGdldCBtdXN0IHN0YXkgaW5zaWRlIGl0LCBvciBpdHMgb3V0c2lkZS1jbGljayBoYW5kbGVyIGNsb3NlcyBpdC4g
Ki8KY29uc3QgcG9wdXBDb250YWluZXIgPSAobm9kZT86IEhUTUxFbGVtZW50KSA9PiBub2RlPy5jbG9zZXN0PEhUTUxFbGVtZW50
PigiLnRjLWZsb2F0aW5nIikgPz8gZG9jdW1lbnQuYm9keTsKCmV4cG9ydCBjb25zdCBDaGF0VGhlbWU6IFJlYWN0LkZDPHsgY2hp
bGRyZW46IFJlYWN0LlJlYWN0Tm9kZSB9PiA9ICh7IGNoaWxkcmVuIH0pID0+ICgKICA8Q29uZmlnUHJvdmlkZXIgdGhlbWU9e2Fu
dGRUaGVtZX0gZ2V0UG9wdXBDb250YWluZXI9e3BvcHVwQ29udGFpbmVyfT4KICAgIDxzdHlsZT57Y3NzVmFyaWFibGVzfTwvc3R5
bGU+CiAgICB7Y2hpbGRyZW59CiAgPC9Db25maWdQcm92aWRlcj4KKTsK
'@ }
  @{ Path = 'frontend\src\components\chat\teamChat.css'; Old = '3574F75BE812CCC4C4119028C8C6805B44223097089BB84FE80373A3EFC5B56E'; Bin = $false; New = @'
LnRjLXNjcm9sbCB7IHNjcm9sbGJhci13aWR0aDogdGhpbjsgc2Nyb2xsYmFyLWNvbG9yOiAjZDZkYWUwIHRyYW5zcGFyZW50OyB9
Ci50Yy1tc2cgeyBhbmltYXRpb246IHRjLXJpc2UgMjAwbXMgZWFzZS1vdXQ7IH0KLnRjLXBvcCB7IGFuaW1hdGlvbjogdGMtcmlz
ZSAxNjBtcyBlYXNlLW91dDsgfQpAa2V5ZnJhbWVzIHRjLXJpc2UgeyBmcm9tIHsgb3BhY2l0eTogMDsgdHJhbnNmb3JtOiB0cmFu
c2xhdGVZKDVweCk7IH0gdG8geyBvcGFjaXR5OiAxOyB0cmFuc2Zvcm06IG5vbmU7IH0gfQpAbWVkaWEgKHByZWZlcnMtcmVkdWNl
ZC1tb3Rpb246IHJlZHVjZSkgeyAudGMtbXNnLCAudGMtcG9wLCAuYW50LXNrZWxldG9uLWFjdGl2ZSAqIHsgYW5pbWF0aW9uOiBu
b25lICFpbXBvcnRhbnQ7IH0gfQoKLnRjLXJvb3QsIC50Yy1yb290IDppcyhoMSwgaDIsIGgzLCBwLCBzcGFuLCBkaXYsIGJ1dHRv
biwgaW5wdXQsIHRleHRhcmVhKSwgLnRjLW1lbnUgeyBmb250LWZhbWlseTogdmFyKC0tdGMtZm9udCk7IH0KCi8qIENvbnZlcnNh
dGlvbiBsaXN0OiBkaXZpZGVyIHdpdGggYSBmYWludCBzaGFkZSwgaG92ZXIgbGlmdCwgYWN0aXZlIGFjY2VudCAqLwoudGMtaXRl
bSB7IHBvc2l0aW9uOiByZWxhdGl2ZTsgbWFyZ2luLWJvdHRvbTogM3B4OyB0cmFuc2l0aW9uOiBiYWNrZ3JvdW5kLWNvbG9yIHZh
cigtLXRjLWZhc3QpLCBib3gtc2hhZG93IHZhcigtLXRjLWZhc3QpLCB0cmFuc2Zvcm0gdmFyKC0tdGMtZmFzdCk7IH0KLnRjLWl0
ZW06OmFmdGVyIHsgY29udGVudDogIiI7IHBvc2l0aW9uOiBhYnNvbHV0ZTsgbGVmdDogNTRweDsgcmlnaHQ6IDhweDsgYm90dG9t
OiAtMnB4OyBoZWlnaHQ6IDFweDsgYmFja2dyb3VuZDogdmFyKC0tdGMtbGlzdC1kaXZpZGVyKTsgYm94LXNoYWRvdzogMCAxcHgg
MnB4IHZhcigtLXRjLXNoYWRlKTsgfQoudGMtaXRlbTpub3QoW2RhdGEtYWN0aXZlPSJ0cnVlIl0pOmhvdmVyIHsgYmFja2dyb3Vu
ZDogdmFyKC0tdGMtaG92ZXIpOyBib3gtc2hhZG93OiAwIDNweCAxMHB4IHZhcigtLXRjLXNoYWRlKTsgdHJhbnNmb3JtOiB0cmFu
c2xhdGVZKC0xcHgpOyB9Ci50Yy1pdGVtW2RhdGEtYWN0aXZlPSJ0cnVlIl0geyBib3gtc2hhZG93OiAwIDJweCA4cHggdmFyKC0t
dGMtc2hhZGUpOyB9Ci50Yy1pdGVtOmZvY3VzLXZpc2libGUgeyBvdXRsaW5lOiAycHggc29saWQgdmFyKC0tdGMtcHJpbWFyeSk7
IG91dGxpbmUtb2Zmc2V0OiAtMnB4OyB9CgovKiBIZWFkZXIgc3RyaXAgb2YgdGhlIG9wZW4gY2hhdCAqLwoudGMtaGVhZGVyIHsg
cG9zaXRpb246IHJlbGF0aXZlOyB6LWluZGV4OiA1OyBiYWNrZ3JvdW5kOiB2YXIoLS10Yy1oZWFkZXItYmcpOyBib3JkZXItYm90
dG9tOiAxcHggc29saWQgdmFyKC0tdGMtaGVhZGVyLWJvcmRlcik7IGJveC1zaGFkb3c6IDAgMnB4IDZweCB2YXIoLS10Yy1zaGFk
ZSk7IH0KCi8qIE9wZW4sIGNsb3NlIGFuZCBmYWRlICovCi50Yy1vcGVuIHsgYW5pbWF0aW9uOiB0Yy1vcGVuIHZhcigtLXRjLXNt
b290aCkgZWFzZS1vdXQgYmFja3dhcmRzOyB9Ci50Yy1jbG9zZSB7IGFuaW1hdGlvbjogdGMtY2xvc2UgdmFyKC0tdGMtZmFzdCkg
ZWFzZS1pbiBmb3J3YXJkczsgfQoudGMtZmFkZSB7IGFuaW1hdGlvbjogdGMtZmFkZSB2YXIoLS10Yy1zbW9vdGgpIGVhc2Utb3V0
IGJhY2t3YXJkczsgfQoudGMtd2lkZ2V0LWluIHsgYW5pbWF0aW9uOiB0Yy13aWRnZXQgdmFyKC0tdGMtc21vb3RoKSBjdWJpYy1i
ZXppZXIoMC4yLCAwLjgsIDAuMiwgMSkgYmFja3dhcmRzOyB9Ci50Yy13aWRnZXQtb3V0IHsgYW5pbWF0aW9uOiB0Yy13aWRnZXQg
dmFyKC0tdGMtZmFzdCkgZWFzZS1pbiByZXZlcnNlIGZvcndhcmRzOyBwb2ludGVyLWV2ZW50czogbm9uZTsgfQoudGMtc3RhZ2dl
ciA+ICogeyBhbmltYXRpb246IHRjLXJpc2UgMzIwbXMgZWFzZS1vdXQgYmFja3dhcmRzOyB9Ci50Yy1zdGFnZ2VyID4gOm50aC1j
aGlsZCgyKSB7IGFuaW1hdGlvbi1kZWxheTogNjBtczsgfQoudGMtc3RhZ2dlciA+IDpudGgtY2hpbGQoMykgeyBhbmltYXRpb24t
ZGVsYXk6IDEyMG1zOyB9Ci50Yy1zdGFnZ2VyID4gOm50aC1jaGlsZCg0KSB7IGFuaW1hdGlvbi1kZWxheTogMTgwbXM7IH0KLnRj
LXN0YWdnZXIgPiA6bnRoLWNoaWxkKDUpIHsgYW5pbWF0aW9uLWRlbGF5OiAyNDBtczsgfQoKLyogRHJvcC1kb3duIG1lbnVzICov
Ci50Yy1tZW51IC5hbnQtZHJvcGRvd24tbWVudSB7IHRyYW5zZm9ybS1vcmlnaW46IHRvcCByaWdodDsgYW5pbWF0aW9uOiB0Yy1k
cm9wIHZhcigtLXRjLWZhc3QpIGVhc2Utb3V0OyBib3gtc2hhZG93OiAwIDEwcHggMjhweCB2YXIoLS10Yy1zaGFkZS1zdHJvbmcp
OyB9Ci50Yy1tZW51IC5hbnQtZHJvcGRvd24tbWVudS1pdGVtIHsgYW5pbWF0aW9uOiB0Yy1zbGlkZSB2YXIoLS10Yy1zbW9vdGgp
IGVhc2Utb3V0IGJhY2t3YXJkczsgfQoudGMtbWVudSAuYW50LWRyb3Bkb3duLW1lbnUtaXRlbTpudGgtY2hpbGQoMikgeyBhbmlt
YXRpb24tZGVsYXk6IDQwbXM7IH0KLnRjLW1lbnUgLmFudC1kcm9wZG93bi1tZW51LWl0ZW06bnRoLWNoaWxkKDMpIHsgYW5pbWF0
aW9uLWRlbGF5OiA4MG1zOyB9Ci50Yy1tZW51IC5hbnQtZHJvcGRvd24tbWVudS1pdGVtOm50aC1jaGlsZCg0KSB7IGFuaW1hdGlv
bi1kZWxheTogMTIwbXM7IH0KCkBrZXlmcmFtZXMgdGMtb3BlbiB7IGZyb20geyBvcGFjaXR5OiAwOyB0cmFuc2Zvcm06IHRyYW5z
bGF0ZVgoMTRweCk7IH0gdG8geyBvcGFjaXR5OiAxOyB0cmFuc2Zvcm06IG5vbmU7IH0gfQpAa2V5ZnJhbWVzIHRjLWNsb3NlIHsg
dG8geyBvcGFjaXR5OiAwOyB0cmFuc2Zvcm06IHRyYW5zbGF0ZVgoMTRweCk7IH0gfQpAa2V5ZnJhbWVzIHRjLWZhZGUgeyBmcm9t
IHsgb3BhY2l0eTogMDsgfSB0byB7IG9wYWNpdHk6IDE7IH0gfQpAa2V5ZnJhbWVzIHRjLXdpZGdldCB7IGZyb20geyBvcGFjaXR5
OiAwOyB0cmFuc2Zvcm06IHRyYW5zbGF0ZVkoMThweCkgc2NhbGUoMC45Nik7IH0gdG8geyBvcGFjaXR5OiAxOyB0cmFuc2Zvcm06
IG5vbmU7IH0gfQpAa2V5ZnJhbWVzIHRjLWRyb3AgeyBmcm9tIHsgb3BhY2l0eTogMDsgdHJhbnNmb3JtOiB0cmFuc2xhdGVZKC02
cHgpIHNjYWxlKDAuOTUpOyB9IHRvIHsgb3BhY2l0eTogMTsgdHJhbnNmb3JtOiBub25lOyB9IH0KQGtleWZyYW1lcyB0Yy1zbGlk
ZSB7IGZyb20geyBvcGFjaXR5OiAwOyB0cmFuc2Zvcm06IHRyYW5zbGF0ZVgoNnB4KTsgfSB0byB7IG9wYWNpdHk6IDE7IHRyYW5z
Zm9ybTogbm9uZTsgfSB9CgpAbWVkaWEgKHByZWZlcnMtcmVkdWNlZC1tb3Rpb246IHJlZHVjZSkgewogIC50Yy1vcGVuLCAudGMt
Y2xvc2UsIC50Yy1mYWRlLCAudGMtd2lkZ2V0LWluLCAudGMtd2lkZ2V0LW91dCwgLnRjLXN0YWdnZXIgPiAqLCAudGMtbWVudSAq
IHsgYW5pbWF0aW9uLWR1cmF0aW9uOiAxbXMgIWltcG9ydGFudDsgYW5pbWF0aW9uLWRlbGF5OiAwbXMgIWltcG9ydGFudDsgfQog
IC50Yy1pdGVtIHsgdHJhbnNpdGlvbjogbm9uZTsgdHJhbnNmb3JtOiBub25lICFpbXBvcnRhbnQ7IH0KfQoKLyogQ29udmVyc2F0
aW9uIGxpc3QgaGFzIGl0cyBvd24gdGludCwgc28gcm93cyBhbmQgY29udHJvbHMgc2l0IG9uIHdoaXRlICovCi50Yy1saXN0IHsg
YmFja2dyb3VuZDogdmFyKC0tdGMtbGlzdC1iZyk7IC0tdGMtaG92ZXI6IHZhcigtLXRjLXN1cmZhY2UpOyAtLXRjLWlucHV0OiB2
YXIoLS10Yy1zdXJmYWNlKTsgLS10Yy1jaGlwOiB2YXIoLS10Yy1zdXJmYWNlKTsgfQoKLyogT3BlbiBjaGF0OiB0aGUgZGFzaGJv
YXJkIGFydHdvcmssIGhlbGQgc3RpbGwgd2hpbGUgbWVzc2FnZXMgc2Nyb2xsIG92ZXIgaXQgKi8KLnRjLXdhbGwgeyBiYWNrZ3Jv
dW5kOiB2YXIoLS10Yy1jYW52YXMpIHZhcigtLXRjLXdhbGwpIGNlbnRlciAvIGNvdmVyIG5vLXJlcGVhdDsgfQoKLyogUmVzaXph
YmxlIGRpdmlkZXIgKi8KLnRjLXNwbGl0IC5hbnQtc3BsaXR0ZXItcGFuZWwgeyBwYWRkaW5nOiAwOyBvdmVyZmxvdzogaGlkZGVu
OyB9Ci50Yy1zcGxpdCAuYW50LXNwbGl0dGVyLWJhci1kcmFnZ2VyOjpiZWZvcmUgeyBiYWNrZ3JvdW5kOiB2YXIoLS10Yy1zcGxp
dHRlcikgIWltcG9ydGFudDsgdHJhbnNpdGlvbjogYmFja2dyb3VuZC1jb2xvciB2YXIoLS10Yy1mYXN0KTsgfQoudGMtc3BsaXQg
LmFudC1zcGxpdHRlci1iYXItZHJhZ2dlcjpob3Zlcjo6YmVmb3JlLCAudGMtc3BsaXQgLmFudC1zcGxpdHRlci1iYXItZHJhZ2dl
ci1hY3RpdmU6OmJlZm9yZSB7IGJhY2tncm91bmQ6IHZhcigtLXRjLXByaW1hcnkpICFpbXBvcnRhbnQ7IH0KLnRjLXNwbGl0LW5h
cnJvdyAuYW50LXNwbGl0dGVyLWJhciB7IGRpc3BsYXk6IG5vbmU7IH0K
'@ }
)

if ($Undo) {
    if (-not (Test-Path $backup)) { Write-Host "No backup found. Nothing to undo." -ForegroundColor Yellow; return }
    foreach ($f in $files) {
        $target = Join-Path $root $f.Path
        $saved = Join-Path $backup $f.Path
        if (Test-Path $saved) { Copy-Item $saved $target -Force; Write-Host "Restored $($f.Path)" }
        elseif ($f.Old -eq '' -and (Test-Path $target)) { Remove-Item $target; Write-Host "Removed $($f.Path)" }
    }
    Remove-Item $backup -Recurse -Force
    Write-Host "change11 undone." -ForegroundColor Cyan
    return
}

# Check every file first: nothing is written if one differs.
$todo = @()
$different = @()
foreach ($f in $files) {
    $target = Join-Path $root $f.Path
    $bytes = [System.Convert]::FromBase64String(($f.New -replace '\s', ''))
    if ($f.Bin) {
        if (Test-Path $target) {
            if ([System.Convert]::ToBase64String([System.IO.File]::ReadAllBytes($target)) -ceq [System.Convert]::ToBase64String($bytes)) { continue }
            $different += $f.Path
        }
        $todo += @{ Path = $f.Path; Bytes = $bytes }
        continue
    }
    $text = $utf8.GetString($bytes)
    $crlf = $false
    if (Test-Path $target) {
        $current = Get-Norm $target
        if ($current -ceq $text) { continue }
        $crlf = [System.IO.File]::ReadAllText($target).Contains("`r`n")
        if ($f.Old -eq '' -or (Get-Hash $current) -ne $f.Old) { $different += $f.Path }
    } elseif ($f.Old -ne '') {
        $different += "$($f.Path) (missing)"
    }
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    $todo += @{ Path = $f.Path; Text = $text }
}

if ($todo.Count -eq 0) { Write-Host "Already applied. Nothing to do." -ForegroundColor Yellow; return }
if ($different.Count -gt 0 -and -not $Force) {
    Write-Host "These files differ from the expected versions, so nothing was changed:" -ForegroundColor Red
    $different | ForEach-Object { Write-Host "  $_" }
    Write-Host "Your local edits would be lost. Share this list, or run with -Force (backup is kept)." -ForegroundColor Yellow
    return
}

foreach ($f in $todo) {
    $target = Join-Path $root $f.Path
    $saved = Join-Path $backup $f.Path
    if ((Test-Path $target) -and -not (Test-Path $saved)) {
        New-Item -ItemType Directory -Force -Path (Split-Path $saved) | Out-Null
        Copy-Item $target $saved
    }
    New-Item -ItemType Directory -Force -Path (Split-Path $target), $backup | Out-Null
    if ($f.Bytes) { [System.IO.File]::WriteAllBytes($target, $f.Bytes) }
    else { [System.IO.File]::WriteAllText($target, $f.Text, $utf8) }
    Write-Host "Updated $($f.Path)" -ForegroundColor Green
}
Write-Host "Done. Undo with: .\change11.ps1 -Undo" -ForegroundColor Cyan
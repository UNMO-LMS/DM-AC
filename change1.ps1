# change8.ps1 - Team Chat: Delete opens an alert (Delete for everyone / Delete for me / Cancel). Needs change7.
# Frontend only. Run from the Code2 folder. Plain ASCII, so it can be saved under any name.
# Apply: .\change8.ps1     Undo: .\change8.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Dec([string]$b) { [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String(($b -replace "\s", ""))) }

$actions = "frontend\src\components\chat\MessageActions.tsx"
$list    = "frontend\src\components\chat\MessageList.tsx"

$old1 = (Dec @'
aW1wb3J0IFJlYWN0LCB7IHVzZVN0YXRlIH0gZnJvbSAicmVhY3QiOwppbXBvcnQgeyBQb3BvdmVyIH0gZnJvbSAiYW50ZCI7Cmlt
cG9ydCB7IENoZXZyb25Eb3duLCBDb3B5LCBGb3J3YXJkLCBQbHVzLCBSZXBseSwgVHJhc2gyIH0gZnJvbSAibHVjaWRlLXJlYWN0
IjsKaW1wb3J0IHsgdXNlQ2hhdCB9IGZyb20gIi4uLy4uL2NvbnRleHRzL0NoYXRDb250ZXh0IjsKaW1wb3J0IHsgcXVvdGVUZXh0
IH0gZnJvbSAiLi9hdHRhY2htZW50cyI7CmltcG9ydCB0eXBlIHsgQ2hhdE1lc3NhZ2UgfSBmcm9tICIuLi8uLi90eXBlcy9jaGF0
LnR5cGVzIjsKCi8vIFRoZSBzZXJ2ZXIgb25seSBhY2NlcHRzIHRoZXNlIHJlYWN0aW9ucy4KY29uc3QgUVVJQ0sgPSBbIvCfkY0i
LCAi4p2k77iPIiwgIvCfmIIiLCAi8J+YriIsICLwn5mPIl07CmNvbnN0IE1PUkUgPSBbIvCfpbMiLCAi8J+YryIsICLwn5iiIiwg
IvCfmIoiLCAi8J+YjiIsICLwn5GOIiwgIvCflKUiLCAi8J+SryIsICLwn46JIiwgIvCfmoAiXTsKCi8qKiBPbmUgYXJyb3cgYXQg
dGhlIGVuZCBvZiB0aGUgbmFtZSBhbmQgdGltZSBsaW5lLiBFdmVyeSBvcHRpb24gb3BlbnMgZnJvbSBpdCBvbiBjbGljay4gKi8K
ZXhwb3J0IGNvbnN0IE1lc3NhZ2VBY3Rpb25zOiBSZWFjdC5GQzx7IG1lc3NhZ2U6IENoYXRNZXNzYWdlOyBpc093bjogYm9vbGVh
biB9PiA9ICh7IG1lc3NhZ2UsIGlzT3duIH0pID0+IHsKICBjb25zdCB7IHNldFJlcGx5VG8sIHNldEZvcndhcmRNb2RhbE1lc3Nh
Z2VJZCwgcmVhY3RUb01lc3NhZ2UsIGRlbGV0ZU1lc3NhZ2UgfSA9IHVzZUNoYXQoKTsKICBjb25zdCBbb3Blbiwgc2V0T3Blbl0g
PSB1c2VTdGF0ZShmYWxzZSk7CiAgY29uc3QgW3Nob3dNb3JlLCBzZXRTaG93TW9yZV0gPSB1c2VTdGF0ZShmYWxzZSk7CiAgY29u
c3QgW2NvbmZpcm1pbmcsIHNldENvbmZpcm1pbmddID0gdXNlU3RhdGUoZmFsc2UpOwoKICBjb25zdCBjaGFuZ2UgPSAobmV4dDog
Ym9vbGVhbikgPT4gewogICAgc2V0T3BlbihuZXh0KTsKICAgIGlmICghbmV4dCkgewogICAgICBzZXRTaG93TW9yZShmYWxzZSk7
CiAgICAgIHNldENvbmZpcm1pbmcoZmFsc2UpOwogICAgfQogIH07CgogIGNvbnN0IHJ1biA9IChhY3Rpb246ICgpID0+IHZvaWQp
ID0+ICgpID0+IHsKICAgIGNoYW5nZShmYWxzZSk7CiAgICBhY3Rpb24oKTsKICB9OwoKICBjb25zdCBpdGVtID0gKGxhYmVsOiBz
dHJpbmcsIG5vZGU6IFJlYWN0LlJlYWN0Tm9kZSwgb25DbGljazogKCkgPT4gdm9pZCwgZGFuZ2VyID0gZmFsc2UpID0+ICgKICAg
IDxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzc05hbWU9e2B0Yy1hY3QgJHtkYW5nZXIgPyAidGMtYWN0LWRhbmdlciIgOiAiIn1g
fSBvbkNsaWNrPXtvbkNsaWNrfT4KICAgICAge25vZGV9CiAgICAgIHtsYWJlbH0KICAgIDwvYnV0dG9uPgogICk7CgogIGNvbnN0
IGNvbnRlbnQgPSAoCiAgICA8ZGl2IGNsYXNzTmFtZT0idGMtYWN0aW9ucyI+CiAgICAgIDxkaXYgY2xhc3NOYW1lPSJncmlkIGdy
aWQtY29scy02IGdhcC0wLjUgcGItMS41IG1iLTEgYm9yZGVyLWIgYm9yZGVyLVt2YXIoLS10Yy1kaXZpZGVyKV0iPgogICAgICAg
IHsoc2hvd01vcmUgPyBbLi4uUVVJQ0ssIC4uLk1PUkVdIDogUVVJQ0spLm1hcCgoZW1vamkpID0+ICgKICAgICAgICAgIDxidXR0
b24KICAgICAgICAgICAga2V5PXtlbW9qaX0KICAgICAgICAgICAgdHlwZT0iYnV0dG9uIgogICAgICAgICAgICBhcmlhLWxhYmVs
PXtgUmVhY3QgJHtlbW9qaX1gfQogICAgICAgICAgICBjbGFzc05hbWU9e2B0Yy1lbW9qaSAke21lc3NhZ2UubXlSZWFjdGlvbnM/
LmluY2x1ZGVzKGVtb2ppKSA/ICJiZy1bdmFyKC0tdGMtcHJpbWFyeS1zb2Z0KV0iIDogIiJ9YH0KICAgICAgICAgICAgb25DbGlj
az17cnVuKCgpID0+IHZvaWQgcmVhY3RUb01lc3NhZ2UobWVzc2FnZS5pZCwgZW1vamkpKX0KICAgICAgICAgID4KICAgICAgICAg
ICAge2Vtb2ppfQogICAgICAgICAgPC9idXR0b24+CiAgICAgICAgKSl9CiAgICAgICAgeyFzaG93TW9yZSAmJiAoCiAgICAgICAg
ICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgYXJpYS1sYWJlbD0iTW9yZSByZWFjdGlvbnMiIGNsYXNzTmFtZT0idGMtZW1vamkiIG9u
Q2xpY2s9eygpID0+IHNldFNob3dNb3JlKHRydWUpfT4KICAgICAgICAgICAgPFBsdXMgY2xhc3NOYW1lPSJ3LTMuNSBoLTMuNSIg
Lz4KICAgICAgICAgIDwvYnV0dG9uPgogICAgICAgICl9CiAgICAgIDwvZGl2PgoKICAgICAge2l0ZW0oIlJlcGx5IiwgPFJlcGx5
IGNsYXNzTmFtZT0idy0zLjUgaC0zLjUiIC8+LCBydW4oKCkgPT4KICAgICAgICBzZXRSZXBseVRvKHsgbWVzc2FnZUlkOiBtZXNz
YWdlLmlkLCBzZW5kZXJOYW1lOiBtZXNzYWdlLnNlbmRlck5hbWUsIGNvbnRlbnQ6IHF1b3RlVGV4dChtZXNzYWdlKSB9KQogICAg
ICApKX0KICAgICAge2l0ZW0oIkNvcHkiLCA8Q29weSBjbGFzc05hbWU9InctMy41IGgtMy41IiAvPiwgcnVuKCgpID0+IHZvaWQg
bmF2aWdhdG9yLmNsaXBib2FyZD8ud3JpdGVUZXh0KG1lc3NhZ2UuY29udGVudCB8fCAiIikpKX0KICAgICAge2l0ZW0oIkZvcndh
cmQiLCA8Rm9yd2FyZCBjbGFzc05hbWU9InctMy41IGgtMy41IiAvPiwgcnVuKCgpID0+IHNldEZvcndhcmRNb2RhbE1lc3NhZ2VJ
ZChtZXNzYWdlLmlkKSkpfQogICAgICB7aXNPd24gJiYKICAgICAgICAoY29uZmlybWluZwogICAgICAgICAgPyBpdGVtKCJDbGlj
ayBhZ2FpbiB0byBkZWxldGUiLCA8VHJhc2gyIGNsYXNzTmFtZT0idy0zLjUgaC0zLjUiIC8+LCBydW4oKCkgPT4gZGVsZXRlTWVz
c2FnZShtZXNzYWdlLmlkKSksIHRydWUpCiAgICAgICAgICA6IGl0ZW0oIkRlbGV0ZSIsIDxUcmFzaDIgY2xhc3NOYW1lPSJ3LTMu
NSBoLTMuNSIgLz4sICgpID0+IHNldENvbmZpcm1pbmcodHJ1ZSksIHRydWUpKX0KICAgIDwvZGl2PgogICk7CgogIHJldHVybiAo
CiAgICA8UG9wb3ZlcgogICAgICBvcGVuPXtvcGVufQogICAgICBvbk9wZW5DaGFuZ2U9e2NoYW5nZX0KICAgICAgdHJpZ2dlcj0i
Y2xpY2siCiAgICAgIGFycm93PXtmYWxzZX0KICAgICAgcGxhY2VtZW50PXtpc093biA/ICJib3R0b21SaWdodCIgOiAiYm90dG9t
TGVmdCJ9CiAgICAgIGNvbnRlbnQ9e2NvbnRlbnR9CiAgICA+CiAgICAgIDxidXR0b24gdHlwZT0iYnV0dG9uIiBhcmlhLWxhYmVs
PSJNZXNzYWdlIG9wdGlvbnMiIGFyaWEtZXhwYW5kZWQ9e29wZW59IGNsYXNzTmFtZT0idGMtbW9yZSI+CiAgICAgICAgPENoZXZy
b25Eb3duIGNsYXNzTmFtZT0idy0zLjUgaC0zLjUiIC8+CiAgICAgIDwvYnV0dG9uPgogICAgPC9Qb3BvdmVyPgogICk7Cn07Cg==
'@)
$new1 = (Dec @'
aW1wb3J0IFJlYWN0LCB7IHVzZVJlZiwgdXNlU3RhdGUgfSBmcm9tICJyZWFjdCI7CmltcG9ydCB7IEJ1dHRvbiwgTW9kYWwsIFBv
cG92ZXIgfSBmcm9tICJhbnRkIjsKaW1wb3J0IHsgQ2hldnJvbkRvd24sIENvcHksIEZvcndhcmQsIFBsdXMsIFJlcGx5LCBUcmFz
aDIgfSBmcm9tICJsdWNpZGUtcmVhY3QiOwppbXBvcnQgeyB1c2VDaGF0IH0gZnJvbSAiLi4vLi4vY29udGV4dHMvQ2hhdENvbnRl
eHQiOwppbXBvcnQgeyBxdW90ZVRleHQgfSBmcm9tICIuL2F0dGFjaG1lbnRzIjsKaW1wb3J0IHsgaGlkZUZvck1lIH0gZnJvbSAi
Li9oaWRkZW5NZXNzYWdlcyI7CmltcG9ydCB0eXBlIHsgQ2hhdE1lc3NhZ2UgfSBmcm9tICIuLi8uLi90eXBlcy9jaGF0LnR5cGVz
IjsKCi8vIFRoZSBzZXJ2ZXIgb25seSBhY2NlcHRzIHRoZXNlIHJlYWN0aW9ucy4KY29uc3QgUVVJQ0sgPSBbIvCfkY0iLCAi4p2k
77iPIiwgIvCfmIIiLCAi8J+YriIsICLwn5mPIl07CmNvbnN0IE1PUkUgPSBbIvCfpbMiLCAi8J+YryIsICLwn5iiIiwgIvCfmIoi
LCAi8J+YjiIsICLwn5GOIiwgIvCflKUiLCAi8J+SryIsICLwn46JIiwgIvCfmoAiXTsKCi8qKiBPbmUgYXJyb3cgYXQgdGhlIGVu
ZCBvZiB0aGUgbmFtZSBhbmQgdGltZSBsaW5lLiBFdmVyeSBvcHRpb24gb3BlbnMgZnJvbSBpdCBvbiBjbGljay4gKi8KZXhwb3J0
IGNvbnN0IE1lc3NhZ2VBY3Rpb25zOiBSZWFjdC5GQzx7IG1lc3NhZ2U6IENoYXRNZXNzYWdlOyBpc093bjogYm9vbGVhbiB9PiA9
ICh7IG1lc3NhZ2UsIGlzT3duIH0pID0+IHsKICBjb25zdCB7IHNldFJlcGx5VG8sIHNldEZvcndhcmRNb2RhbE1lc3NhZ2VJZCwg
cmVhY3RUb01lc3NhZ2UsIGRlbGV0ZU1lc3NhZ2UsIGN1cnJlbnRVc2VySWQgfSA9IHVzZUNoYXQoKTsKICBjb25zdCBbb3Blbiwg
c2V0T3Blbl0gPSB1c2VTdGF0ZShmYWxzZSk7CiAgY29uc3QgW3Nob3dNb3JlLCBzZXRTaG93TW9yZV0gPSB1c2VTdGF0ZShmYWxz
ZSk7CiAgY29uc3QgW2NvbmZpcm1pbmcsIHNldENvbmZpcm1pbmddID0gdXNlU3RhdGUoZmFsc2UpOwogIGNvbnN0IGFycm93UmVm
ID0gdXNlUmVmPEhUTUxCdXR0b25FbGVtZW50PihudWxsKTsKICAvLyBJbnNpZGUgdGhlIGZsb2F0aW5nIHdpZGdldCB0aGUgYWxl
cnQgbXVzdCBzdGF5IGluIGl0LCBvciB0aGUgb3V0c2lkZS1jbGljayBoYW5kbGVyIGNsb3NlcyB0aGUgY2hhdC4KICBjb25zdCBh
bGVydENvbnRhaW5lciA9ICgpID0+IGFycm93UmVmLmN1cnJlbnQ/LmNsb3Nlc3Q8SFRNTEVsZW1lbnQ+KCIudGMtZmxvYXRpbmci
KSA/PyBkb2N1bWVudC5ib2R5OwoKICBjb25zdCBjaGFuZ2UgPSAobmV4dDogYm9vbGVhbikgPT4gewogICAgc2V0T3BlbihuZXh0
KTsKICAgIGlmICghbmV4dCkgc2V0U2hvd01vcmUoZmFsc2UpOwogIH07CgogIGNvbnN0IHJ1biA9IChhY3Rpb246ICgpID0+IHZv
aWQpID0+ICgpID0+IHsKICAgIGNoYW5nZShmYWxzZSk7CiAgICBhY3Rpb24oKTsKICB9OwoKICBjb25zdCBpdGVtID0gKGxhYmVs
OiBzdHJpbmcsIG5vZGU6IFJlYWN0LlJlYWN0Tm9kZSwgb25DbGljazogKCkgPT4gdm9pZCwgZGFuZ2VyID0gZmFsc2UpID0+ICgK
ICAgIDxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzc05hbWU9e2B0Yy1hY3QgJHtkYW5nZXIgPyAidGMtYWN0LWRhbmdlciIgOiAi
In1gfSBvbkNsaWNrPXtvbkNsaWNrfT4KICAgICAge25vZGV9CiAgICAgIHtsYWJlbH0KICAgIDwvYnV0dG9uPgogICk7CgogIGNv
bnN0IGNvbnRlbnQgPSAoCiAgICA8ZGl2IGNsYXNzTmFtZT0idGMtYWN0aW9ucyI+CiAgICAgIDxkaXYgY2xhc3NOYW1lPSJncmlk
IGdyaWQtY29scy02IGdhcC0wLjUgcGItMS41IG1iLTEgYm9yZGVyLWIgYm9yZGVyLVt2YXIoLS10Yy1kaXZpZGVyKV0iPgogICAg
ICAgIHsoc2hvd01vcmUgPyBbLi4uUVVJQ0ssIC4uLk1PUkVdIDogUVVJQ0spLm1hcCgoZW1vamkpID0+ICgKICAgICAgICAgIDxi
dXR0b24KICAgICAgICAgICAga2V5PXtlbW9qaX0KICAgICAgICAgICAgdHlwZT0iYnV0dG9uIgogICAgICAgICAgICBhcmlhLWxh
YmVsPXtgUmVhY3QgJHtlbW9qaX1gfQogICAgICAgICAgICBjbGFzc05hbWU9e2B0Yy1lbW9qaSAke21lc3NhZ2UubXlSZWFjdGlv
bnM/LmluY2x1ZGVzKGVtb2ppKSA/ICJiZy1bdmFyKC0tdGMtcHJpbWFyeS1zb2Z0KV0iIDogIiJ9YH0KICAgICAgICAgICAgb25D
bGljaz17cnVuKCgpID0+IHZvaWQgcmVhY3RUb01lc3NhZ2UobWVzc2FnZS5pZCwgZW1vamkpKX0KICAgICAgICAgID4KICAgICAg
ICAgICAge2Vtb2ppfQogICAgICAgICAgPC9idXR0b24+CiAgICAgICAgKSl9CiAgICAgICAgeyFzaG93TW9yZSAmJiAoCiAgICAg
ICAgICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgYXJpYS1sYWJlbD0iTW9yZSByZWFjdGlvbnMiIGNsYXNzTmFtZT0idGMtZW1vamki
IG9uQ2xpY2s9eygpID0+IHNldFNob3dNb3JlKHRydWUpfT4KICAgICAgICAgICAgPFBsdXMgY2xhc3NOYW1lPSJ3LTMuNSBoLTMu
NSIgLz4KICAgICAgICAgIDwvYnV0dG9uPgogICAgICAgICl9CiAgICAgIDwvZGl2PgoKICAgICAge2l0ZW0oIlJlcGx5IiwgPFJl
cGx5IGNsYXNzTmFtZT0idy0zLjUgaC0zLjUiIC8+LCBydW4oKCkgPT4KICAgICAgICBzZXRSZXBseVRvKHsgbWVzc2FnZUlkOiBt
ZXNzYWdlLmlkLCBzZW5kZXJOYW1lOiBtZXNzYWdlLnNlbmRlck5hbWUsIGNvbnRlbnQ6IHF1b3RlVGV4dChtZXNzYWdlKSB9KQog
ICAgICApKX0KICAgICAge2l0ZW0oIkNvcHkiLCA8Q29weSBjbGFzc05hbWU9InctMy41IGgtMy41IiAvPiwgcnVuKCgpID0+IHZv
aWQgbmF2aWdhdG9yLmNsaXBib2FyZD8ud3JpdGVUZXh0KG1lc3NhZ2UuY29udGVudCB8fCAiIikpKX0KICAgICAge2l0ZW0oIkZv
cndhcmQiLCA8Rm9yd2FyZCBjbGFzc05hbWU9InctMy41IGgtMy41IiAvPiwgcnVuKCgpID0+IHNldEZvcndhcmRNb2RhbE1lc3Nh
Z2VJZChtZXNzYWdlLmlkKSkpfQogICAgICB7aXRlbSgiRGVsZXRlIiwgPFRyYXNoMiBjbGFzc05hbWU9InctMy41IGgtMy41IiAv
PiwgcnVuKCgpID0+IHNldENvbmZpcm1pbmcodHJ1ZSkpLCB0cnVlKX0KICAgIDwvZGl2PgogICk7CgogIGNvbnN0IGNob29zZSA9
IChhY3Rpb246ICgpID0+IHZvaWQpID0+ICgpID0+IHsKICAgIHNldENvbmZpcm1pbmcoZmFsc2UpOwogICAgYWN0aW9uKCk7CiAg
fTsKCiAgcmV0dXJuICgKICAgIDw+CiAgICAgIDxQb3BvdmVyCiAgICAgICAgb3Blbj17b3Blbn0KICAgICAgICBvbk9wZW5DaGFu
Z2U9e2NoYW5nZX0KICAgICAgICB0cmlnZ2VyPSJjbGljayIKICAgICAgICBhcnJvdz17ZmFsc2V9CiAgICAgICAgcGxhY2VtZW50
PXtpc093biA/ICJib3R0b21SaWdodCIgOiAiYm90dG9tTGVmdCJ9CiAgICAgICAgY29udGVudD17Y29udGVudH0KICAgICAgPgog
ICAgICAgIDxidXR0b24gcmVmPXthcnJvd1JlZn0gdHlwZT0iYnV0dG9uIiBhcmlhLWxhYmVsPSJNZXNzYWdlIG9wdGlvbnMiIGFy
aWEtZXhwYW5kZWQ9e29wZW59IGNsYXNzTmFtZT0idGMtbW9yZSI+CiAgICAgICAgICA8Q2hldnJvbkRvd24gY2xhc3NOYW1lPSJ3
LTMuNSBoLTMuNSIgLz4KICAgICAgICA8L2J1dHRvbj4KICAgICAgPC9Qb3BvdmVyPgoKICAgICAgPE1vZGFsCiAgICAgICAgb3Bl
bj17Y29uZmlybWluZ30KICAgICAgICB0aXRsZT0iRGVsZXRlIG1lc3NhZ2U/IgogICAgICAgIHdpZHRoPXszMDB9CiAgICAgICAg
Y2VudGVyZWQKICAgICAgICBmb290ZXI9e251bGx9CiAgICAgICAgY2xvc2FibGU9e2ZhbHNlfQogICAgICAgIGdldENvbnRhaW5l
cj17YWxlcnRDb250YWluZXJ9CiAgICAgICAgb25DYW5jZWw9eygpID0+IHNldENvbmZpcm1pbmcoZmFsc2UpfQogICAgICA+CiAg
ICAgICAgPGRpdiBjbGFzc05hbWU9ImZsZXggZmxleC1jb2wgZ2FwLTIgcHQtMSI+CiAgICAgICAgICB7aXNPd24gJiYgKAogICAg
ICAgICAgICA8QnV0dG9uIHR5cGU9InByaW1hcnkiIGRhbmdlciBibG9jayBvbkNsaWNrPXtjaG9vc2UoKCkgPT4gdm9pZCBkZWxl
dGVNZXNzYWdlKG1lc3NhZ2UuaWQpKX0+CiAgICAgICAgICAgICAgRGVsZXRlIGZvciBldmVyeW9uZQogICAgICAgICAgICA8L0J1
dHRvbj4KICAgICAgICAgICl9CiAgICAgICAgICA8QnV0dG9uIGRhbmdlciBibG9jayBvbkNsaWNrPXtjaG9vc2UoKCkgPT4gaGlk
ZUZvck1lKGN1cnJlbnRVc2VySWQsIG1lc3NhZ2UuaWQpKX0+CiAgICAgICAgICAgIERlbGV0ZSBmb3IgbWUKICAgICAgICAgIDwv
QnV0dG9uPgogICAgICAgICAgPEJ1dHRvbiBibG9jayBvbkNsaWNrPXsoKSA9PiBzZXRDb25maXJtaW5nKGZhbHNlKX0+CiAgICAg
ICAgICAgIENhbmNlbAogICAgICAgICAgPC9CdXR0b24+CiAgICAgICAgPC9kaXY+CiAgICAgIDwvTW9kYWw+CiAgICA8Lz4KICAp
Owp9Owo=
'@)

$old2 = (Dec @'
aW1wb3J0IHsgdXNlVHlwZXIgfSBmcm9tICIuLi8uLi9saWIvY2hhdFR5cGluZyI7Cg==
'@)
$new2 = (Dec @'
aW1wb3J0IHsgdXNlVHlwZXIgfSBmcm9tICIuLi8uLi9saWIvY2hhdFR5cGluZyI7CmltcG9ydCB7IHVzZUhpZGRlbiB9IGZyb20g
Ii4vaGlkZGVuTWVzc2FnZXMiOwo=
'@)

$old3 = (Dec @'
ICBjb25zdCB0eXBlciA9IHVzZVR5cGVyKGFjdGl2ZUNvbnZlcnNhdGlvbklkKTsK
'@)
$new3 = (Dec @'
ICBjb25zdCB0eXBlciA9IHVzZVR5cGVyKGFjdGl2ZUNvbnZlcnNhdGlvbklkKTsKICBjb25zdCBoaWRkZW4gPSB1c2VIaWRkZW4o
Y3VycmVudFVzZXJJZCk7Cg==
'@)

$old4 = (Dec @'
ICBjb25zdCB2aXNpYmxlID0gbmVlZGxlCiAgICA/IG1lc3NhZ2VzLmZpbHRlcigobSkgPT4gW20uY29udGVudCwgLi4ubS5hdHRh
Y2htZW50cy5tYXAoKGEpID0+IGEuZmlsZU5hbWUpXS5qb2luKCIgIikudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhuZWVkbGUpKQog
ICAgOiBtZXNzYWdlczs=
'@)
$new4 = (Dec @'
ICBjb25zdCBzaG93biA9IG1lc3NhZ2VzLmZpbHRlcigobSkgPT4gIWhpZGRlbi5oYXMobS5pZCkpOwogIGNvbnN0IHZpc2libGUg
PSBuZWVkbGUKICAgID8gc2hvd24uZmlsdGVyKChtKSA9PiBbbS5jb250ZW50LCAuLi5tLmF0dGFjaG1lbnRzLm1hcCgoYSkgPT4g
YS5maWxlTmFtZSldLmpvaW4oIiAiKS50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKG5lZWRsZSkpCiAgICA6IHNob3duOw==
'@)

$old5 = (Dec @'
KSA6IG1lc3NhZ2VzLmxlbmd0aCA9PT0gMCA/ICg=
'@)
$new5 = (Dec @'
KSA6IHNob3duLmxlbmd0aCA9PT0gMCA/ICg=
'@)

$steps = @(
  @{ Name = "Step 1/6  Delete opens an alert with three choices"; File = $actions; Old = $old1; New = $new1 }
  @{ Name = "Step 2/6  Message list: import"; File = $list; Old = $old2; New = $new2 }
  @{ Name = "Step 3/6  Message list: leave out messages deleted for me"; File = $list; Old = $old3; New = $new3 }
  @{ Name = "Step 4/6  Message list: apply to search and normal view"; File = $list; Old = $old4; New = $new4 }
  @{ Name = "Step 5/6  Message list: empty chat text"; File = $list; Old = $old5; New = $new5 }
)
$newFiles = @(
  @{ File = "frontend\src\components\chat\hiddenMessages.ts"; Text = (Dec @'
aW1wb3J0IHsgdXNlU3luY0V4dGVybmFsU3RvcmUgfSBmcm9tICJyZWFjdCI7CmltcG9ydCB7IGlzRGVtb0lkIH0gZnJvbSAiLi4v
Li4vYXBpL2RlbW8vY2hhdERlbW8iOwoKLyoqICJEZWxldGUgZm9yIG1lIjogdGhlIG1lc3NhZ2UgaXMgb25seSBoaWRkZW4gZm9y
IHRoaXMgdXNlciBpbiB0aGlzIGJyb3dzZXIuIFRoZSBzZXJ2ZXIgY29weSBpcyBub3QgdG91Y2hlZC4gKi8KY29uc3Qga2V5ID0g
KHVzZXJJZDogdW5rbm93bikgPT4gYHRjLmhpZGRlbi52MS4ke3VzZXJJZH1gOwpjb25zdCBjYWNoZSA9IG5ldyBNYXA8c3RyaW5n
LCBTZXQ8c3RyaW5nPj4oKTsKY29uc3QgbGlzdGVuZXJzID0gbmV3IFNldDwoKSA9PiB2b2lkPigpOwoKZnVuY3Rpb24gbG9hZCh1
c2VySWQ6IHVua25vd24pOiBTZXQ8c3RyaW5nPiB7CiAgY29uc3QgayA9IGtleSh1c2VySWQpOwogIGxldCBzZXQgPSBjYWNoZS5n
ZXQoayk7CiAgaWYgKCFzZXQpIHsKICAgIHRyeSB7CiAgICAgIHNldCA9IG5ldyBTZXQ8c3RyaW5nPihKU09OLnBhcnNlKGxvY2Fs
U3RvcmFnZS5nZXRJdGVtKGspIHx8ICJbXSIpKTsKICAgIH0gY2F0Y2ggewogICAgICBzZXQgPSBuZXcgU2V0PHN0cmluZz4oKTsK
ICAgIH0KICAgIGNhY2hlLnNldChrLCBzZXQpOwogIH0KICByZXR1cm4gc2V0Owp9CgpleHBvcnQgZnVuY3Rpb24gaGlkZUZvck1l
KHVzZXJJZDogdW5rbm93biwgbWVzc2FnZUlkOiBzdHJpbmcpIHsKICBjb25zdCBuZXh0ID0gbmV3IFNldChsb2FkKHVzZXJJZCkp
LmFkZChtZXNzYWdlSWQpOwogIGNhY2hlLnNldChrZXkodXNlcklkKSwgbmV4dCk7CiAgdHJ5IHsKICAgIC8vIERlbW8gaWRzIHJl
cGVhdCBhZnRlciBhIHJlbG9hZCwgc28gdGhleSBhcmUgbmV2ZXIgc2F2ZWQuCiAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbShrZXko
dXNlcklkKSwgSlNPTi5zdHJpbmdpZnkoWy4uLm5leHRdLmZpbHRlcigoaWQpID0+ICFpc0RlbW9JZChpZCkpKSk7CiAgfSBjYXRj
aCB7CiAgICAvLyBTdG9yYWdlIGZ1bGwgb3IgYmxvY2tlZDogdGhlIG1lc3NhZ2Ugc3RheXMgaGlkZGVuIHVudGlsIHRoZSBwYWdl
IGlzIHJlbG9hZGVkLgogIH0KICBsaXN0ZW5lcnMuZm9yRWFjaCgobm90aWZ5KSA9PiBub3RpZnkoKSk7Cn0KCmNvbnN0IHN1YnNj
cmliZSA9IChub3RpZnk6ICgpID0+IHZvaWQpID0+IHsKICBsaXN0ZW5lcnMuYWRkKG5vdGlmeSk7CiAgcmV0dXJuICgpID0+IHZv
aWQgbGlzdGVuZXJzLmRlbGV0ZShub3RpZnkpOwp9OwoKZXhwb3J0IGZ1bmN0aW9uIHVzZUhpZGRlbih1c2VySWQ6IHVua25vd24p
OiBTZXQ8c3RyaW5nPiB7CiAgcmV0dXJuIHVzZVN5bmNFeHRlcm5hbFN0b3JlKHN1YnNjcmliZSwgKCkgPT4gbG9hZCh1c2VySWQp
KTsKfQo=
'@) }
)

# Work in memory first; files are written only if every step matches.
$content = @{}
$crlf = @{}
foreach ($file in @($actions, $list)) {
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

# New files. An existing file with different content is never overwritten or deleted.
foreach ($f in $newFiles) {
    $f.Text = $f.Text.Replace("`r`n", "`n")
    $path = Join-Path $root $f.File
    if ((Test-Path $path) -and ([System.IO.File]::ReadAllText($path).Replace("`r`n", "`n") -cne $f.Text)) {
        throw "$($f.File) exists with different content. Nothing was changed."
    }
}

foreach ($file in $changed.Keys) {
    $out = $content[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "Saved: $file"
}

foreach ($f in $newFiles) {
    $path = Join-Path $root $f.File
    $exists = Test-Path $path
    if ($Undo -and $exists) { Remove-Item $path; $changed[$f.File] = $true; Write-Host "Step 6/6  Removed: $($f.File)" }
    elseif ((-not $Undo) -and (-not $exists)) { [System.IO.File]::WriteAllText($path, $f.Text, $utf8); $changed[$f.File] = $true; Write-Host "Step 6/6  New file: $($f.File)" }
}

if ($changed.Count -eq 0) { Write-Host "Nothing to change." -ForegroundColor Yellow }
else { Write-Host "Done. Refresh the chat page." -ForegroundColor Cyan }
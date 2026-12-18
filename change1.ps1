<#
 change107.ps1 - Ticket #105 (part 2): message icon click par chat wala POORA card dikhe (upar se)
 Sirf FRONTEND (backend / mariadb / mariadb-data ko haath nahi lagta)

 Masla : Icon click par page chat card ke neeche tak scroll ho jata hai, card ka upar wala hissa
         (GRN Details buttons + tabs) sticky header ke peeche chhup jata hai.
 Wajah : .job-right-card "sticky top-4" hai, isliye card ko khud scroll-target banane se woh header
         ke neeche atak jata tha. Ab card ke PARENT row ko header ke neeche align karte hain.
 Fix   : - target = card ka parent row (dono cards upar se nazar aate hain)
         - pehli baar smooth scroll, phir 700ms baad agar thoda hata ho to instant re-align
           (jab tak user khud scroll / touch / key na kare)

 MODULE 1 (Job Detail page) : frontend\src\pages\jobs\JobDetail.tsx
    STEP 1  change105 wala effect ho to usay naye (change107) effect se badal do,
            warna naya effect add kar do.

 Chalane ka tareeqa (Code2 folder me):  .\change107.ps1
 Idempotent hai. Koi backup nahi banta.
#>
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$rel  = 'frontend\src\pages\jobs\JobDetail.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw "File nahi mili: $rel (script Code2 folder se chalayen)" }

$text = [System.IO.File]::ReadAllText($path)

if ($text.Contains('change107: chats tab')) {
    Write-Host "[SKIP] change107 pehle se laga hua hai." -ForegroundColor Yellow
    return
}

$nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }

$block = @(
    '  /* change107: chats tab khulte hi poora right card (tabs + chat) header ke neeche upar se dikhao */',
    '  useEffect(() => {',
    '    if (tabParam !== "chats" || loading) return;',
    '    const HEADER = 112; // sticky header ki unchai + thora gap',
    '    let userMoved = false;',
    '    const stop = () => { userMoved = true; };',
    '    const getRow = (): HTMLElement | null => {',
    '      const chat = document.querySelector(".jc-layout");',
    '      const card = (chat?.closest(".job-right-card") || document.querySelector(".job-right-card")) as HTMLElement | null;',
    '      // card sticky hai, isliye uska parent row target banate hain',
    '      return (card?.parentElement as HTMLElement | null) || card;',
    '    };',
    '    const align = (smooth: boolean) => {',
    '      const row = getRow();',
    '      if (!row || userMoved) return;',
    '      if (!smooth && Math.abs(row.getBoundingClientRect().top - HEADER) <= 8) return;',
    '      row.style.scrollMarginTop = HEADER + "px";',
    '      row.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });',
    '    };',
    '    window.addEventListener("wheel", stop, { passive: true });',
    '    window.addEventListener("touchmove", stop, { passive: true });',
    '    window.addEventListener("keydown", stop);',
    '    const t1 = window.setTimeout(() => align(true), 120);',
    '    const t2 = window.setTimeout(() => align(false), 800);',
    '    return () => {',
    '      window.clearTimeout(t1);',
    '      window.clearTimeout(t2);',
    '      window.removeEventListener("wheel", stop);',
    '      window.removeEventListener("touchmove", stop);',
    '      window.removeEventListener("keydown", stop);',
    '    };',
    '  }, [tabParam, loading, searchParams.get("chatOp")]);'
) -join $nl

# Case A: change105 wala purana effect maujood hai -> replace
$rx = [regex]::new('(?s)[ \t]*/\* change105: chats tab.*?\[tabParam, loading, searchParams\.get\("chatOp"\)\]\);')
if ($rx.IsMatch($text)) {
    $text = $rx.Replace($text, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $block })
    [System.IO.File]::WriteAllText($path, $text, $utf8)
    Write-Host "[OK] STEP 1: purana change105 effect naye change107 effect se badal diya." -ForegroundColor Green
}
else {
    # Case B: change105 laga hi nahi tha -> naya effect add
    $anchor = '}, [tabParam, loading]);'
    $count = ([regex]::Matches($text, [regex]::Escape($anchor))).Count
    if ($count -ne 1) { throw "STEP 1: anchor '$anchor' $count baar mila (1 chahiye). JobDetail.tsx badli hui hai - mujhe local JobDetail.tsx bhejein." }
    $text = $text.Replace($anchor, $anchor + $nl + $nl + $block)
    [System.IO.File]::WriteAllText($path, $text, $utf8)
    Write-Host "[OK] STEP 1: JobDetail.tsx me naya change107 effect add ho gaya." -ForegroundColor Green
}

Write-Host ""
Write-Host "change107 complete. Browser refresh karke message icon click karke dekhein." -ForegroundColor Cyan
<#
 change1.ps1 - Chat icon click: jhatke se upar jane ki jagah smooth animation se scroll
 Sirf FRONTEND (backend / mariadb / mariadb-data ko haath nahi lagta). Koi backup folder/file nahi banta.

 Masla : Operations list ke message icon par click se page seedha upar jump hota tha
         (3 alag scroll chal rahe the: smooth + smooth + aakhir me instant snap).
 Fix   : Sirf ek eased (rAF) animation. User wheel/touch/keyboard kare to animation ruk jati hai.
         Same icon dobara click karne par bhi animation chalti hai. prefers-reduced-motion ka khayal.

 MODULE 1 (Job Details) : frontend\src\pages\jobs\JobDetail.tsx
    STEP 1  helper animateScrollToElement() add
    STEP 2  state chatScrollNonce add
    STEP 3  openOperationChat() - purana setTimeout scrollIntoView hata diya
    STEP 4  scroll effect - instant "auto" snap hata kar smooth animation

 Chalane ka tareeqa (Code2 folder me):  .\change1.ps1
 Idempotent hai (dobara chalane par kuch nahi badalta).
#>
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$rel  = 'frontend\src\pages\jobs\JobDetail.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw "File nahi mili: $rel (script Code2 folder se chalayen)" }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = [System.IO.File]::ReadAllText($path)
$crlf = $text.Contains("`r`n")
if ($crlf) { $text = $text.Replace("`r`n", "`n") }

if ($text.Contains('change1: eased smooth scroll')) {
  Write-Host 'change1 pehle se laga hua hai - kuch nahi badla.' -ForegroundColor Yellow
  return
}

$oldA = @'
  /* change107: chats tab khulte hi poora right card (tabs + chat) header ke neeche upar se dikhao */
  useEffect(() => {
    if (tabParam !== "chats" || loading) return;
    const HEADER = 112; // sticky header ki unchai + thora gap
    let userMoved = false;
    const stop = () => { userMoved = true; };
    const getRow = (): HTMLElement | null => {
      const chat = document.querySelector(".jc-layout");
      const card = (chat?.closest(".job-right-card") || document.querySelector(".job-right-card")) as HTMLElement | null;
      // card sticky hai, isliye uska parent row target banate hain
      return (card?.parentElement as HTMLElement | null) || card;
    };
    const align = (smooth: boolean) => {
      const row = getRow();
      if (!row || userMoved) return;
      if (!smooth && Math.abs(row.getBoundingClientRect().top - HEADER) <= 8) return;
      row.style.scrollMarginTop = HEADER + "px";
      row.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", stop);
    const t1 = window.setTimeout(() => align(true), 120);
    const t2 = window.setTimeout(() => align(false), 800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [tabParam, loading, searchParams.get("chatOp")]);
'@
$newA = @'
  /* change1: chats tab / chat icon click par right card ko header ke neeche smooth animation se laao */
  useEffect(() => {
    if (tabParam !== "chats" || loading) return;
    const HEADER = 112; // sticky header ki unchai + thora gap
    let cancelAnim: () => void = () => {};
    const stop = () => cancelAnim();
    const getRow = (): HTMLElement | null => {
      const chat = document.querySelector(".jc-layout");
      const card = (chat?.closest(".job-right-card") || document.querySelector(".job-right-card")) as HTMLElement | null;
      // card sticky hai, isliye uska parent row target banate hain
      return (card?.parentElement as HTMLElement | null) || card;
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", stop);
    // tab content mount hone ke baad (layout settle) ek hi baar animate
    const t1 = window.setTimeout(() => {
      const row = getRow();
      if (row) cancelAnim = animateScrollToElement(row, HEADER, 650);
    }, 280);
    return () => {
      window.clearTimeout(t1);
      cancelAnim();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [tabParam, loading, searchParams.get("chatOp"), chatScrollNonce]);
'@
$oldB = @'
  /** Operations list ke chat icon se: Chats tab + us operation ki chat select + scroll */
  const openOperationChat = (opId: number | string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", "chats");
    next.set("chatOp", String(opId));
    setSearchParams(next, { replace: true });
    window.setTimeout(() => {
      document.querySelector(".jc-layout")?.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
    }, 250);
  };
'@
$newB = @'
  /** Operations list ke chat icon se: Chats tab + us operation ki chat select (scroll animation effect me hota hai) */
  const openOperationChat = (opId: number | string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", "chats");
    next.set("chatOp", String(opId));
    setSearchParams(next, { replace: true });
    setChatScrollNonce((n) => n + 1);
  };
'@
$oldC = @'
const BASE_TABS: { id: JobTab; label: string }[] = [
'@
$newC = @'
/* change1: eased smooth scroll (rAF) - chat icon click par jhatke ke bajaye animation se scroll */
function findScrollParent(el: HTMLElement | null): HTMLElement | Window {
  let p = el?.parentElement || null;
  while (p) {
    const oy = window.getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
    p = p.parentElement;
  }
  return window;
}

function animateScrollToElement(target: HTMLElement, offset: number, duration = 650): () => void {
  const scroller = findScrollParent(target);
  const isWin = scroller === window;
  const startTop = isWin ? window.scrollY : (scroller as HTMLElement).scrollTop;
  const scrollerTop = isWin ? 0 : (scroller as HTMLElement).getBoundingClientRect().top;
  const targetTop = startTop + (target.getBoundingClientRect().top - scrollerTop) - offset;
  const dist = targetTop - startTop;
  if (Math.abs(dist) < 2) return () => {};
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const set = (v: number) => (isWin ? window.scrollTo(0, v) : ((scroller as HTMLElement).scrollTop = v));
  if (reduce) { set(targetTop); return () => {}; }
  let raf = 0;
  let cancelled = false;
  const t0 = performance.now();
  const step = (now: number) => {
    if (cancelled) return;
    const t = Math.min(1, (now - t0) / duration);
    set(startTop + dist * ease(t));
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => { cancelled = true; cancelAnimationFrame(raf); };
}

const BASE_TABS: { id: JobTab; label: string }[] = [
'@
$oldD = @'
  const [chatOpen, setChatOpen] = useState(false);
'@
$newD = @'
  const [chatOpen, setChatOpen] = useState(false);
  const [chatScrollNonce, setChatScrollNonce] = useState(0);
'@

function Swap([string]$t, [string]$old, [string]$new, [string]$label) {
  $old = $old.TrimEnd("`n"); $new = $new.TrimEnd("`n")
  $i = $t.IndexOf($old)
  if ($i -lt 0) { throw "$label : purana code match nahi hua (file badal chuki hai?)" }
  if ($t.IndexOf($old, $i + 1) -ge 0) { throw "$label : ek se zyada jagah match hua" }
  return $t.Substring(0, $i) + $new + $t.Substring($i + $old.Length)
}

$text = Swap $text $oldC $newC 'STEP 1 helper'
$text = Swap $text $oldD $newD 'STEP 2 state'
$text = Swap $text $oldB $newB 'STEP 3 openOperationChat'
$text = Swap $text $oldA $newA 'STEP 4 scroll effect'

if ($crlf) { $text = $text.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($path, $text, $utf8)
Write-Host 'change1 lag gaya: chat icon click ab smooth animation se scroll karega.' -ForegroundColor Green
Write-Host '  -> frontend\src\pages\jobs\JobDetail.tsx'
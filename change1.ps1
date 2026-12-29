# change1.ps1 - Naya "Machine rhythm" (beat machine style schedule) card (sirf frontend)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
$page = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
$board = Join-Path $dir 'DashboardBoard.tsx'
if (-not (Test-Path $page)) { throw 'DashboardOverview.tsx nahi mila. Script Code2 folder mein rakh kar chalayein.' }

function Edit-Once([string]$text, [string]$anchor, [string]$new) {
    $i = $text.IndexOf($anchor, [StringComparison]::Ordinal)
    if ($i -lt 0) { throw "Code nahi mila: $anchor (koi file change nahi hui)" }
    return $text.Remove($i, $anchor.Length).Insert($i, $new)
}

$card = @'
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { schedulingService } from "../../api/schedulingService";
import { machineService } from "../../api/machineService";
import type { ScheduleAssignment, ScheduleMachine } from "../../types/scheduling.types";

// Design: Beat Machine (21st.dev), data: machine schedule. 1 pad = 1 din, 8 ghantay = 1 din
const DAYS = 16;
const PER_BANK = 6;
const DAY_MINUTES = 480;
const COLORS = { running: "#29c7a5", overdue: "#ff5a1f", scheduled: "#5b7bff", queued: "#ffb21f" } as const;
const LEGEND: Record<keyof typeof COLORS, string> = { running: "Running", overdue: "Overdue", scheduled: "Scheduled", queued: "Queued (andaza)" };
type Kind = keyof typeof COLORS;
type Block = { machine: number; from: number; to: number; kind: Kind; job: string; item: string };

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
};

/** Assignments ko din wale blocks mein badlo (din 0 = aaj) */
function toBlocks(list: ScheduleAssignment[]): Block[] {
  const today = startOfDay(new Date());
  const cursor = new Map<number, number>();
  return list
    .filter((a) => a.machine_id && !["completed", "cancelled"].includes(String(a.scheduling_status)))
    .sort((a, b) => Number(a.queue_position ?? a.sequence_order ?? 0) - Number(b.queue_position ?? b.sequence_order ?? 0))
    .map((a) => {
      const minutes = Number(a.setup_time_minutes ?? 0) + Number(a.estimated_runtime_minutes ?? 0);
      const length = Math.max(1, Math.ceil(minutes / DAY_MINUTES));
      const start = a.scheduled_start_time ? new Date(a.scheduled_start_time) : null;
      const running = String(a.scheduling_status) === "running";
      let from: number;
      if (start && !Number.isNaN(start.getTime())) from = Math.round((startOfDay(start) - today) / 86400000);
      else from = running ? 0 : (cursor.get(a.machine_id) ?? 0);
      let to = from + length - 1;
      if (running) to = Math.max(to, 0);
      cursor.set(a.machine_id, Math.max(cursor.get(a.machine_id) ?? 0, to + 1));
      const kind: Kind = a.is_overdue ? "overdue" : running ? "running" : start ? "scheduled" : "queued";
      return { machine: a.machine_id, from, to, kind, job: a.job?.job_number || `Job ${a.job_id}`, item: a.item?.item_title || a.operation_name || "" };
    });
}

function Knob({ label, value, min, max, text, onChange }: { label: string; value: number; min: number; max: number; text: string; onChange: (v: number) => void }) {
  const drag = useRef<{ x: number; y: number; from: number } | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const angle = -135 + ((value - min) / (max - min)) * 270;
  return (
    <div className="flex items-center gap-3">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, from: value };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) onChange(clamp(Math.round(d.from + ((e.clientX - d.x + d.y - e.clientY) / 130) * (max - min))));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          onChange(clamp(value + step));
        }}
        className="relative size-[46px] cursor-grab touch-none rounded-full bg-[radial-gradient(circle_at_50%_15%,#4a4a50,#1d1d20_70%)] shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_0_0_3px_#cfccc5,0_6px_10px_-2px_rgba(60,48,30,0.5)]"
      >
        <span aria-hidden="true" className="absolute inset-0" style={{ transform: `rotate(${angle}deg)` }}>
          <span className="absolute left-1/2 top-[5px] h-[13px] w-[3px] -translate-x-1/2 rounded-full bg-[#ff5a1f]" />
        </span>
      </div>
      <div className="w-20">
        <p className="m-0 text-xs text-zinc-500">{label}</p>
        <p className="m-0 text-[15px] font-semibold tabular-nums">{text}</p>
      </div>
    </div>
  );
}

export function ShopBeatCard() {
  const [machines, setMachines] = useState<ScheduleMachine[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [bank, setBank] = useState(0);
  const [start, setStart] = useState(0);
  const [tempo, setTempo] = useState(4);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [head, setHead] = useState(-1);
  const [picked, setPicked] = useState("");
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([machineService.getAll(), schedulingService.getAssignments("machines")])
      .then(([m, a]) => {
        if (!alive) return;
        const next = toBlocks(a);
        const busy = (id: number) => next.filter((b) => b.machine === id).length;
        setBlocks(next);
        setMachines([...m].sort((x, y) => busy(y.id) - busy(x.id)));
        setState("ready");
      })
      .catch(() => alive && setState("failed"));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => () => void audio.current?.close(), []);

  useEffect(() => {
    if (!playing) {
      setHead(-1);
      return;
    }
    setHead(0);
    const id = window.setInterval(() => setHead((h) => (h + 1) % DAYS), 1000 / tempo);
    return () => window.clearInterval(id);
  }, [playing, tempo]);

  const banks = Math.max(1, Math.ceil(machines.length / PER_BANK));
  const rows = machines.slice(bank * PER_BANK, bank * PER_BANK + PER_BANK);
  const blockAt = (machine: number, day: number) => blocks.find((b) => b.machine === machine && day >= b.from && day <= b.to);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(start + i)), [start]);

  useEffect(() => {
    const ctx = audio.current;
    if (!sound || !ctx || head < 0) return;
    rows.forEach((m, row) => {
      if (!blockAt(m.id, start + head)) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = [196, 247, 294, 392, 494, 587][row];
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    });
  }, [head]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSound = () => {
    audio.current ??= new AudioContext();
    void audio.current.resume();
    setSound((s) => !s);
  };
  const short = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const columns = { gridTemplateColumns: `repeat(${DAYS}, minmax(0, 1fr))` };

  return (
    <section aria-label="Machine schedule" className="select-none rounded-[32px] bg-[linear-gradient(180deg,#f0ede8,#dcd8d1)] p-5 text-zinc-800 shadow-[inset_0_1.5px_0_#fff,0_0_0_1px_rgba(60,48,30,0.12),0_34px_60px_-26px_rgba(60,48,30,0.6)]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-5">
        <div className="flex items-center gap-3">
          <button type="button" aria-label={playing ? "Stop" : "Play"} onClick={() => setPlaying((p) => !p)}
            className="grid size-[52px] place-items-center rounded-[17px] bg-[#ff5a1f] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_3px_0_#b83a0c] active:translate-y-[2px]">
            {playing ? <Pause className="size-5" fill="currentColor" strokeWidth={0} /> : <Play className="ml-0.5 size-5" fill="currentColor" strokeWidth={0} />}
          </button>
          <div>
            <h3 className="m-0 text-base font-semibold">Machine rhythm</h3>
            <div className="mt-1 flex flex-wrap gap-1">
              {Array.from({ length: banks }, (_, i) => (
                <button key={i} type="button" aria-pressed={bank === i} aria-label={`Machines group ${i + 1}`} onClick={() => { setBank(i); setPicked(""); }}
                  className={`h-6 min-w-7 rounded-lg px-2 text-xs font-semibold ${bank === i ? "bg-zinc-900 text-white" : "bg-black/[0.07] text-zinc-600"}`}>
                  {String.fromCharCode(65 + i)}
                </button>
              ))}
              <button type="button" aria-pressed={sound} aria-label="Sound" onClick={toggleSound} className="grid h-6 w-7 place-items-center rounded-lg text-zinc-600 hover:bg-black/[0.07]">
                {sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
              </button>
            </div>
          </div>
        </div>
        <div className="flex gap-6">
          <Knob label="Speed" value={tempo} min={1} max={10} text={`${tempo}x`} onChange={setTempo} />
          <Knob label="From" value={start} min={-14} max={30} text={short(days[0])} onChange={setStart} />
        </div>
      </div>

      <div className="mt-5 overflow-x-auto rounded-[22px] bg-[#17171a] p-3 shadow-[inset_0_2px_8px_rgba(0,0,0,0.85)]">
        <div className="min-w-[560px] space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-28 shrink-0" />
            <div className="grid flex-1 gap-1 text-center text-[10px] text-white/50" style={columns}>
              {days.map((d, i) => (
                <span key={i} className={start + i === 0 ? "font-bold text-[#ff5a1f]" : ""}>{d.getDate()}</span>
              ))}
            </div>
          </div>
          {rows.map((m) => (
            <div key={m.id} className="flex items-center gap-2">
              <span className="w-28 shrink-0 truncate text-xs font-medium text-white/70" title={m.name}>{m.name}</span>
              <div className="grid flex-1 gap-1" style={columns}>
                {days.map((d, i) => {
                  const block = blockAt(m.id, start + i);
                  const now = head === i;
                  const info = block ? `${m.name}: ${block.job}${block.item ? ` - ${block.item}` : ""} (${LEGEND[block.kind]}, ${short(d)})` : `${m.name}: ${short(d)} khali`;
                  return (
                    <button key={i} type="button" aria-label={info} title={info} onClick={() => setPicked(info)}
                      className={`h-9 rounded-md transition-transform ${block ? (now ? "scale-110" : "") : now ? "bg-white/25" : i % 8 < 4 ? "bg-white/[0.105]" : "bg-white/[0.06]"}`}
                      style={block ? { backgroundColor: COLORS[block.kind], boxShadow: now ? `0 0 18px 2px ${COLORS[block.kind]}` : "inset 0 1px 0 rgba(255,255,255,0.45)" } : undefined} />
                  );
                })}
              </div>
            </div>
          ))}
          {state !== "ready" && <p className="m-0 py-10 text-center text-sm text-white/60">{state === "loading" ? "Schedule load ho raha hai..." : "Schedule load nahi hua"}</p>}
          {state === "ready" && !rows.length && <p className="m-0 py-10 text-center text-sm text-white/60">Koi machine nahi mili</p>}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <div className="flex flex-wrap gap-3">
          {(Object.keys(COLORS) as Kind[]).map((k) => (
            <span key={k} className="flex items-center gap-1.5 text-zinc-600">
              <span className="size-2.5 rounded-full" style={{ background: COLORS[k] }} />
              {LEGEND[k]}
            </span>
          ))}
        </div>
        <Link to="/scheduling" className="font-semibold text-[#A00000] hover:underline">Open scheduling</Link>
      </div>
      <p aria-live="polite" className="m-0 mt-2 min-h-4 px-1 text-xs font-medium text-zinc-700">{picked || "Kisi pad par click karein to job dikhegi"}</p>
    </section>
  );
}
'@

$p = [IO.File]::ReadAllText($page, $utf8).Replace("`r`n", "`n")
$d = [IO.File]::ReadAllText($board, $utf8).Replace("`r`n", "`n")
if (-not $p.Contains('ShopBeatCard')) {
    $p = Edit-Once $p 'import React, { useEffect, useMemo, useState } from "react";' "import React, { useEffect, useMemo, useState } from `"react`";`nimport { ShopBeatCard } from `"../../components/dashboard/ShopBeatCard`";"
    $p = Edit-Once $p '<DashWidget id="arriving" span={6}>' "<DashWidget id=`"beat`" span={12}>`n          <ShopBeatCard />`n</DashWidget>`n<DashWidget id=`"arriving`" span={6}>"
}
if (-not $d.Contains('"beat"')) {
    $d = Edit-Once $d '"arriving", ' '"beat", "arriving", '
}
[IO.File]::WriteAllText((Join-Path $dir 'ShopBeatCard.tsx'), $card.Replace("`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText($page, $p, $utf8)
[IO.File]::WriteAllText($board, $d, $utf8)
Write-Host 'Ho gaya. Dashboard refresh karein.' -ForegroundColor Green
const PALETTE = [
  "#A00000",
  "#6366F1",
  "#059669",
  "#D97706",
  "#0891B2",
  "#DB2777",
  "#7C3AED",
  "#0D9488",
];

function hashEntityKeyString(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = key.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

/** Index into {@link PALETTE} for a stable entity id (machines, vendors, etc.). */
export function getEntityPaletteIndex(id: string | number | null | undefined): number {
  return hashEntityKeyString(String(id ?? "")) % PALETTE.length;
}

/** Deterministic accent color from an entity id or name (stable everywhere in the app). */
export function getColorForEntity(id: string | number | null | undefined): string {
  return PALETTE[getEntityPaletteIndex(id)];
}

export interface JobColorTheme {
  bg: string;
  borderLeft: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  accentHex: string;
  nextBadgeBg: string;
  nextBadgeText: string;
  /** Figma kanban queue card (3-colour system) */
  figma?: {
    cardBg: string;
    cardBorder: string;
    cardShadow: string;
    cardInsetShadow: string;
    progressFill: string;
  };
}

/** Three queue colours — green, blue, amber (Figma DigiAmplify). */
export const SCHEDULE_KANBAN_COLOR_COUNT = 3;

const FIGMA_GREEN: JobColorTheme = {
  bg: "bg-emerald-50/90",
  borderLeft: "border-l-4 border-l-[#5aac12]",
  badgeBg: "bg-emerald-50",
  badgeText: "text-emerald-800",
  badgeBorder: "border-emerald-300",
  accentHex: "#5aac12",
  nextBadgeBg: "bg-emerald-50",
  nextBadgeText: "text-emerald-800",
  figma: {
    cardBg: "linear-gradient(180deg, #f7fdf5 0%, #eaf8e4 100%)",
    cardBorder: "#62b830",
    cardShadow: "0 2px 8px 0px rgba(90,172,18,0.22), 0 1px 3px 0px rgba(90,172,18,0.12)",
    cardInsetShadow: "inset 0px -8px 18px 0px rgba(90,172,18,0.14), inset 0px 0px 0px 1px rgba(90,172,18,0.12)",
    progressFill: "#30a30d",
  },
};

const FIGMA_BLUE: JobColorTheme = {
  bg: "bg-blue-50/90",
  borderLeft: "border-l-4 border-l-[#2563eb]",
  badgeBg: "bg-blue-50",
  badgeText: "text-blue-800",
  badgeBorder: "border-blue-300",
  accentHex: "#2563eb",
  nextBadgeBg: "bg-blue-50",
  nextBadgeText: "text-blue-800",
  figma: {
    cardBg: "linear-gradient(180deg, #f3f8ff 0%, #e1effe 100%)",
    cardBorder: "#3b82f6",
    cardShadow: "0 2px 8px 0px rgba(37,99,235,0.22), 0 1px 3px 0px rgba(37,99,235,0.12)",
    cardInsetShadow: "inset 0px -8px 18px 0px rgba(37,99,235,0.14), inset 0px 0px 0px 1px rgba(37,99,235,0.12)",
    progressFill: "#30a30d",
  },
};

export const FIGMA_AMBER: JobColorTheme = {
  bg: "bg-amber-50/90",
  borderLeft: "border-l-4 border-l-[#d97706]",
  badgeBg: "bg-amber-50",
  badgeText: "text-amber-800",
  badgeBorder: "border-amber-300",
  accentHex: "#d97706",
  nextBadgeBg: "bg-amber-50",
  nextBadgeText: "text-amber-800",
  figma: {
    cardBg: "linear-gradient(180deg, #fffcf0 0%, #fef3d6 100%)",
    cardBorder: "#f59e0b",
    cardShadow: "0 2px 8px 0px rgba(217,119,6,0.22), 0 1px 3px 0px rgba(217,119,6,0.12)",
    cardInsetShadow: "inset 0px -8px 18px 0px rgba(217,119,6,0.14), inset 0px 0px 0px 1px rgba(217,119,6,0.12)",
    progressFill: "#d97706",
  },
};

export const FIGMA_PURPLE: JobColorTheme = {
  bg: "bg-purple-50/90",
  borderLeft: "border-l-4 border-l-[#7c3aed]",
  badgeBg: "bg-purple-50",
  badgeText: "text-purple-800",
  badgeBorder: "border-purple-300",
  accentHex: "#7c3aed",
  nextBadgeBg: "bg-purple-50",
  nextBadgeText: "text-purple-800",
  figma: {
    cardBg: "linear-gradient(180deg, #faf5ff 0%, #f3e8ff 100%)",
    cardBorder: "#8b5cf6",
    cardShadow: "0 2px 8px 0px rgba(124,58,237,0.22), 0 1px 3px 0px rgba(124,58,237,0.12)",
    cardInsetShadow: "inset 0px -8px 18px 0px rgba(124,58,237,0.14), inset 0px 0px 0px 1px rgba(124,58,237,0.12)",
    progressFill: "#30a30d",
  },
};

export const FIGMA_PINK: JobColorTheme = {
  bg: "bg-pink-50/90",
  borderLeft: "border-l-4 border-l-[#db2777]",
  badgeBg: "bg-pink-50",
  badgeText: "text-pink-800",
  badgeBorder: "border-pink-300",
  accentHex: "#db2777",
  nextBadgeBg: "bg-pink-50",
  nextBadgeText: "text-pink-800",
  figma: {
    cardBg: "linear-gradient(180deg, #fdf3f8 0%, #fce2f1 100%)",
    cardBorder: "#ec4899",
    cardShadow: "0 2px 8px 0px rgba(219,39,119,0.22), 0 1px 3px 0px rgba(219,39,119,0.12)",
    cardInsetShadow: "inset 0px -8px 18px 0px rgba(219,39,119,0.14), inset 0px 0px 0px 1px rgba(219,39,119,0.12)",
    progressFill: "#30a30d",
  },
};

/** Kanban / schedule queue palette: 3 triadic, highly differentiable Figma colours (Green, Blue, Pink). */
export const JOB_LIGHT_PALETTES: JobColorTheme[] = [FIGMA_GREEN, FIGMA_BLUE, FIGMA_PINK];

export function getJobLightColorThemeByIndex(index: number): JobColorTheme {
  const i = Math.abs(index) % JOB_LIGHT_PALETTES.length;
  return JOB_LIGHT_PALETTES[i];
}

/** Matches backend defaultColorIndexForKey (job id modulo palette size). */
export function defaultJobColorIndexFromId(id: number): number {
  return Math.abs(id) % JOB_LIGHT_PALETTES.length;
}

export function getJobLightColorTheme(id: string | number | null | undefined): JobColorTheme {
  if (id != null && id !== "") {
    const n = typeof id === "number" ? id : Number(id);
    if (!Number.isNaN(n)) {
      return getJobLightColorThemeByIndex(defaultJobColorIndexFromId(n));
    }
  }
  const key = String(id ?? "");
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = key.charCodeAt(i) + ((hash << 5) - hash);
  }
  return JOB_LIGHT_PALETTES[Math.abs(hash) % JOB_LIGHT_PALETTES.length];
}

function hashEntityKey(key: string): number {
  return hashEntityKeyString(key);
}

export function getJobThemeForAssignment(assignment: {
  schedule_color_index?: number | null;
  parent_job_id?: number | null;
  job_id?: number;
  job?: { schedule_color_index?: number | null } | null;
}): JobColorTheme {
  const idx =
    assignment.schedule_color_index ??
    assignment.job?.schedule_color_index;
  if (idx != null && idx >= 0) {
    return getJobLightColorThemeByIndex(idx);
  }
  return getJobLightColorTheme(assignment.parent_job_id ?? assignment.job_id);
}

/**
 * @deprecated Prefer persisted schedule_color_index from API; kept as fallback only.
 */
export function buildDistinctJobThemeMapForQueue(
  assignments: Array<{ id: number; parent_job_id?: number | null; job_id?: number | null }>
): Map<number, JobColorTheme> {
  const sorted = [...assignments].sort((a, b) => a.id - b.id);
  const used = new Set<number>();
  const map = new Map<number, JobColorTheme>();

  for (const a of sorted) {
    const jobKey = String(a.parent_job_id ?? a.job_id ?? a.id);
    let idx = hashEntityKey(jobKey) % JOB_LIGHT_PALETTES.length;
    let guard = 0;
    while (used.has(idx) && guard < JOB_LIGHT_PALETTES.length) {
      idx = (idx + 1) % JOB_LIGHT_PALETTES.length;
      guard += 1;
    }
    used.add(idx);
    map.set(a.id, JOB_LIGHT_PALETTES[idx]);
  }

  return map;
}

export function getInitials(name?: string | null, max = 2): string {
  const parts = String(name || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, max).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}


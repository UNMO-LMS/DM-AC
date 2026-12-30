// City search data: countries.json (city list) + city-zones.json (time zone per city)
export type Place = { city: string; country: string; zone: string; sure: boolean; name: string; text: string };

type Zones = Record<string, { d: string; m?: Record<string, string> }>;

export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const ALIAS: Record<string, string> = {
  uk: "united kingdom", usa: "united states", us: "united states", america: "united states",
  uae: "united arab emirates", ksa: "saudi arabia", "south korea": "republic of korea",
  korea: "republic of korea", jordan: "hashemite kingdom of jordan", holland: "netherlands",
};

let cache: Promise<Place[]> | null = null;

/** Loaded only when the picker is first opened, so the dashboard stays fast. */
export function loadPlaces(): Promise<Place[]> {
  cache ??= Promise.all([
    import("../../assets/geo/countries.json?raw"),
    import("../../assets/geo/city-zones.json?raw"),
  ]).then(([cities, zones]) => {
    const list = JSON.parse(cities.default) as Record<string, string[]>;
    const info = JSON.parse(zones.default) as Zones;
    const out: Place[] = [];
    for (const [country, names] of Object.entries(list)) {
      const c = info[country];
      if (!c) continue;
      const known = new Map<string, string>();
      for (const [zone, joined] of Object.entries(c.m ?? {})) for (const n of joined.split("|")) known.set(n, zone);
      const land = fold(country);
      for (const city of new Set(names)) {
        if (!city.trim()) continue;
        const name = fold(city);
        out.push({ city, country, zone: known.get(city) ?? c.d, sure: !c.m || known.has(city), name, text: `${name} ${land}` });
      }
    }
    return out;
  }).catch((e) => { cache = null; throw e; });
  return cache;
}

/** Best first: exact city, city starts with, city contains, then country matches. */
export function findPlaces(places: Place[], query: string, limit = 60) {
  const raw = fold(query).replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const q = ALIAS[raw] ?? raw;
  const words = q.split(" ");
  const ranked: Place[][] = [[], [], [], []];
  let total = 0;
  for (const p of places) {
    if (!words.every((w) => p.text.includes(w))) continue;
    total++;
    ranked[p.name === q ? 0 : p.name.startsWith(q) ? 1 : p.name.includes(q) ? 2 : 3].push(p);
  }
  return { total, rows: ranked.flat().slice(0, limit) };
}

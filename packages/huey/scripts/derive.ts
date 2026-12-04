// Derives huey's naming constants from the ISCC-NBS centroids and writes src/constants.ts.
// Run from packages/huey: node scripts/derive.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

class DeriveError extends Error {
  override name = "DeriveError";
}

const root = join(import.meta.dirname, "..");
const centroidSchema = z.array(
  z.object({ name: z.string(), hex: z.string().regex(/^#[0-9a-f]{6}$/i) }),
);
const data = centroidSchema.parse(
  JSON.parse(readFileSync(join(root, "src/data/nbs-iscc.json"), "utf8")),
);

interface Lch {
  L: number;
  C: number;
  H: number;
}
interface Centroid extends Lch {
  name: string;
  term: string;
  mod: string;
}

/** atan2 in degrees, wrapped into [0, 360). */
const hueAngle = (y: number, x: number): number => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function lch(hex: string): Lch {
  const n = parseInt(hex.slice(1), 16);
  const r = lin(((n >> 16) & 255) / 255);
  const g = lin(((n >> 8) & 255) / 255);
  const b = lin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: hueAngle(B, A) };
}

// Longest first: the first modifier that prefixes a name wins.
const MODS = [
  "Very Light Grayish",
  "Light Grayish",
  "Dark Grayish",
  "Very Deep",
  "Very Light",
  "Very Dark",
  "Very Pale",
  "Grayish",
  "Brilliant",
  "Moderate",
  "Blackish",
  "Vivid",
  "Strong",
  "Light",
  "Dark",
  "Deep",
  "Pale",
];

const P: Centroid[] = data.map((d) => {
  const base = (d.name.split(",")[0] ?? "").replace(" see #115", "").trim();
  const m = MODS.find((x) => base.startsWith(x + " "));
  return {
    name: d.name,
    term: m ? base.slice(m.length + 1) : base,
    mod: m ?? "",
    ...lch(d.hex),
  };
});

type Key = "L" | "C";
const mid = (a: number, b: number): number => (a + b) / 2;

function bestSplit(A: Centroid[], B: Centroid[], key: Key): number {
  const v = [...A, ...B].map((p) => p[key]).sort((x, y) => x - y);
  let best = { t: Number.NaN, err: Infinity };
  for (let i = 0; i < v.length - 1; i++) {
    const t = mid(v[i] ?? 0, v[i + 1] ?? 0);
    const err = A.filter((p) => p[key] >= t).length + B.filter((p) => p[key] < t).length;
    if (err < best.err) best = { t, err };
  }
  if (Number.isNaN(best.t)) throw new DeriveError(`no split for ${key}`);
  return best.t;
}

const R = (x: number, d = 4): number => +x.toFixed(d);

// 1. Gray and tint cutoffs.
const NEUTRAL = /(Gray|White|Black)$/;
const untinted = P.filter((p) => ["White", "Black", "Medium Gray", "Gray"].includes(p.term));
const tintedGray = P.filter((p) => NEUTRAL.test(p.term) && !untinted.includes(p));
const grayishHue = P.filter((p) => /Grayish|Pale|Blackish/.test(p.mod) && !NEUTRAL.test(p.term));
const GRAY_C = R(
  mid(Math.max(...untinted.map((p) => p.C)), Math.min(...tintedGray.map((p) => p.C))),
);
const TINT_C = R(
  mid(Math.max(...tintedGray.map((p) => p.C)), Math.min(...grayishHue.map((p) => p.C))),
);

// 2. Lightness bands from the untinted neutral ladder.
const ladder = ["White", "Light Gray", "Medium Gray", "Dark Gray", "Black"].map((n) => {
  const d = data.find((x) => x.name === n);
  if (!d) throw new DeriveError(`no centroid named ${n}`);
  return lch(d.hex).L;
});
const L_BANDS = [0, 1, 2, 3].map((i) => R(mid(ladder[i] ?? 0, ladder[i + 1] ?? 0)));

// 3. Hue sectors: circular means of the 17 circle terms, C >= 0.04.
const CIRCLE = [
  "red",
  "reddish orange",
  "orange",
  "orange yellow",
  "yellow",
  "greenish yellow",
  "yellow green",
  "yellowish green",
  "green",
  "bluish green",
  "greenish blue",
  "blue",
  "purplish blue",
  "violet",
  "purple",
  "reddish purple",
  "purplish red",
];
const rad = (h: number): number => (h * Math.PI) / 180;
const cmean = (hs: number[]): number =>
  hueAngle(
    hs.reduce((s, h) => s + Math.sin(rad(h)), 0),
    hs.reduce((s, h) => s + Math.cos(rad(h)), 0),
  );
/** Each arc starts at the midpoint between the previous mean and its own, going forward. */
const starts = (means: number[]): number[] =>
  means.map((b, i) => {
    const a = means[(i - 1 + means.length) % means.length] ?? 0;
    const d = (b - a + 360) % 360;
    return R((a + d / 2) % 360, 1);
  });
const means = CIRCLE.map((t) =>
  cmean(P.filter((p) => p.term.toLowerCase() === t && p.C >= 0.04).map((p) => p.H)),
);
const sectorStarts = starts(means);
const SECTORS = CIRCLE.map((hue, i) => ({ hue, from: sectorStarts[i] ?? 0 }));

// 4. Lightness splits per sector.
const g = (t: string): Centroid[] => P.filter((p) => p.term === t && p.C >= 0.02);
const split = (A: Centroid[], B: Centroid[]): number => R(bestSplit(A, B, "L"), 3);
const olive = split(g("Olive"), [...g("Yellow"), ...g("Greenish Yellow")]);
interface Side {
  hue: string;
  L: number;
}
const SPLITS: [string, { above?: Side; below?: Side }][] = [
  ["red", { above: { hue: "pink", L: split(g("Red"), g("Pink")) } }],
  [
    "reddish orange",
    {
      above: { hue: "yellowish pink", L: split(g("Reddish Orange"), g("Yellowish Pink")) },
      below: { hue: "reddish brown", L: split(g("Reddish Brown"), g("Reddish Orange")) },
    },
  ],
  [
    "orange",
    { below: { hue: "brown", L: split([...g("Brown"), ...g("Brownish Orange")], g("Orange")) } },
  ],
  [
    "orange yellow",
    { below: { hue: "yellowish brown", L: split(g("Yellowish Brown"), g("Orange Yellow")) } },
  ],
  ["yellow", { below: { hue: "olive", L: olive } }],
  ["greenish yellow", { below: { hue: "olive", L: olive } }],
  [
    "yellow green",
    {
      below: {
        hue: "olive green",
        L: split(g("Olive Green"), [...g("Yellow Green"), ...g("Yellowish Green")]),
      },
    },
  ],
  [
    "purplish red",
    { above: { hue: "purplish pink", L: split(g("Purplish Red"), g("Purplish Pink")) } },
  ],
];

// 5. Chroma bands from the ISCC-NBS modifier classes, by absolute C.
const CLS: Record<"grayish" | "moderate" | "strong" | "vivid", string[]> = {
  grayish: ["Pale", "Very Pale", "Grayish", "Light Grayish", "Dark Grayish", "Blackish"],
  moderate: ["Very Light", "Light", "Moderate", "Dark", "Very Dark"],
  strong: ["Brilliant", "Strong", "Deep", "Very Deep"],
  vivid: ["Vivid"],
};
const inCls = (k: keyof typeof CLS): Centroid[] => P.filter((p) => CLS[k].includes(p.mod));
const C_BANDS = {
  moderate: R(bestSplit(inCls("grayish"), inCls("moderate"), "C")),
  strong: R(bestSplit(inCls("moderate"), inCls("strong"), "C")),
  vivid: R(bestSplit(inCls("strong"), inCls("vivid"), "C")),
};

// 6. Tint arcs: circular means of the tinted-neutral families, C >= GRAY_C.
const TINT_FAM: [string, string[]][] = [
  ["reddish", ["Reddish Gray", "Pinkish Gray", "Reddish Black", "Pinkish White"]],
  ["brownish", ["Brownish Gray", "Brownish Black"]],
  ["yellowish", ["Yellowish Gray", "Olive Gray", "Yellowish White", "Olive Black"]],
  ["greenish", ["Greenish Gray", "Greenish White", "Greenish Black"]],
  ["bluish", ["Bluish Gray", "Bluish White", "Bluish Black"]],
  ["purplish", ["Purplish Gray", "Purplish White", "Purplish Black"]],
];
const tintMeans = TINT_FAM.map(([tint, terms]) => ({
  tint,
  m: cmean(P.filter((p) => terms.includes(p.term) && p.C >= GRAY_C).map((p) => p.H)),
})).sort((x, y) => x.m - y.m);
const tintStarts = starts(tintMeans.map((t) => t.m));
const TINT = tintMeans
  .map(({ tint }, i) => ({ tint, from: tintStarts[i] ?? 0 }))
  .sort((x, y) => x.from - y.from);

// Write already-formatted output, so vp check leaves it unchanged.
const deg = (x: number): string => x.toFixed(1);
const key = (k: string): string => (/^[a-z]+$/.test(k) ? k : `"${k}"`);
const out = `// Generated by scripts/derive.ts from src/data/nbs-iscc.json. Do not edit by hand.

export const GRAY_C = ${GRAY_C};
export const TINT_C = ${TINT_C};

export const L_BANDS = [${L_BANDS.join(", ")}] as const;

export const C_BANDS = {
  moderate: ${C_BANDS.moderate},
  strong: ${C_BANDS.strong},
  vivid: ${C_BANDS.vivid},
} as const;

export const SECTORS = [
${SECTORS.map((s) => `  { hue: "${s.hue}", from: ${deg(s.from)} },`).join("\n")}
] as const;

export const SPLITS = {
${SPLITS.map(
  ([k, sides]) =>
    `  ${key(k)}: {\n${Object.entries(sides)
      .map(([side, v]) => `    ${side}: { hue: "${v.hue}", L: ${v.L} },`)
      .join("\n")}\n  },`,
).join("\n")}
} as const;

export const TINT = [
${TINT.map((t) => `  { tint: "${t.tint}", from: ${deg(t.from)} },`).join("\n")}
] as const;
`;
writeFileSync(join(root, "src/constants.ts"), out);

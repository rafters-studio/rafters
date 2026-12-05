import { z } from "zod";
import { C_BANDS, GRAY_C, L_BANDS, SECTORS, SPLITS, TINT, TINT_C } from "./constants.ts";
import en from "./locales/en.json" with { type: "json" };

const LIGHTNESS_WORDS = ["very light", "light", "dark", "very dark"] as const;
const CHROMA_WORDS = ["grayish", "moderate", "strong", "vivid", "intense"] as const;
const HUE_WORDS = [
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
  "pink",
  "yellowish pink",
  "purplish pink",
  "reddish brown",
  "brown",
  "yellowish brown",
  "olive",
  "olive green",
  "white",
  "gray",
  "black",
  "reddish gray",
  "reddish white",
  "reddish black",
  "brownish gray",
  "brownish white",
  "brownish black",
  "yellowish gray",
  "yellowish white",
  "yellowish black",
  "greenish gray",
  "greenish white",
  "greenish black",
  "bluish gray",
  "bluish white",
  "bluish black",
  "purplish gray",
  "purplish white",
  "purplish black",
] as const;

export type LightnessWord = (typeof LIGHTNESS_WORDS)[number];
export type ChromaWord = (typeof CHROMA_WORDS)[number];
export type HueWord = (typeof HUE_WORDS)[number];

export interface HueyName {
  lightness: LightnessWord | null;
  chroma: ChromaWord | null;
  hue: HueWord;
  reach: "srgb" | "p3" | "rec2020" | "beyond";
}

type Sector = (typeof SECTORS)[number]["hue"];
interface Side {
  hue: HueWord;
  L: number;
}
interface Split {
  above?: Side;
  below?: Side;
}
const splits: Partial<Record<Sector, Split>> = SPLITS;

type Vec3 = readonly [number, number, number];
type Mat3 = readonly [Vec3, Vec3, Vec3];

const SRGB_TO_XYZ: Mat3 = [
  [0.4123908, 0.3575843, 0.1804808],
  [0.212639, 0.7151687, 0.0721923],
  [0.0193308, 0.1191948, 0.9505322],
];
const XYZ_TO_P3: Mat3 = [
  [2.4934969, -0.9313836, -0.4027108],
  [-0.829489, 1.7626641, 0.0236247],
  [0.0358458, -0.0761724, 0.9568845],
];
const XYZ_TO_REC2020: Mat3 = [
  [1.7166512, -0.3556708, -0.2533663],
  [-0.6666844, 1.6164812, 0.0157685],
  [0.0176399, -0.0427706, 0.9421031],
];

const EDGE = 2e-3;

const mul = (m: Mat3, v: Vec3): Vec3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

const holds = (v: Vec3): boolean => v.every((x) => x > -EDGE && x < 1 + EDGE);

/** OKLab to linear sRGB, by Ottosson's matrices. */
function linearSrgb(L: number, a: number, b: number): Vec3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function reachOf(rgb: Vec3): HueyName["reach"] {
  if (holds(rgb)) return "srgb";
  const xyz = mul(SRGB_TO_XYZ, rgb);
  if (holds(mul(XYZ_TO_P3, xyz))) return "p3";
  if (holds(mul(XYZ_TO_REC2020, xyz))) return "rec2020";
  return "beyond";
}

function lightnessWord(l: number): LightnessWord | null {
  if (l >= L_BANDS[0]) return "very light";
  if (l >= L_BANDS[1]) return "light";
  if (l >= L_BANDS[2]) return null;
  if (l >= L_BANDS[3]) return "dark";
  return "very dark";
}

const inArc = (h: number, from: number, to: number): boolean =>
  from <= to ? h >= from && h < to : h >= from || h < to;

/** The entry whose arc, from its start to the next entry's start (wrapping), holds h. */
function arcOf<A extends readonly [{ from: number }, ...{ from: number }[]]>(
  h: number,
  arcs: A,
): A[number] {
  for (let i = 0; i < arcs.length; i++) {
    const arc = arcs[i];
    const next = arcs[(i + 1) % arcs.length];
    if (arc && next && inArc(h, arc.from, next.from)) return arc;
  }
  return arcs.at(-1) ?? arcs[0];
}

/** Describes an OKLCH colour in the ISCC-NBS vocabulary. */
export function huey(color: { l: number; c: number; h: number }): HueyName {
  const { l, c } = color;
  if (!Number.isFinite(l)) throw new RangeError("huey: l must be a finite number");
  if (!Number.isFinite(c) || c < 0) throw new RangeError("huey: c must be a finite number >= 0");
  if (c >= GRAY_C && !Number.isFinite(color.h)) {
    throw new RangeError(`huey: h must be a finite number when c >= ${GRAY_C}`);
  }
  const h = Number.isFinite(color.h) ? ((color.h % 360) + 360) % 360 : 0;
  const r = (h * Math.PI) / 180;
  const rgb = linearSrgb(l, c * Math.cos(r), c * Math.sin(r));
  const reach = reachOf(rgb);
  const lw = lightnessWord(l);

  if (c < TINT_C) {
    const base = lw === "very light" ? "white" : lw === "very dark" ? "black" : "gray";
    const lightness = lw === "very light" || lw === "very dark" ? null : lw;
    const hue: HueWord = c < GRAY_C ? base : `${arcOf(h, TINT).tint} ${base}`;
    return { lightness, chroma: null, hue, reach };
  }

  const sector = arcOf(h, SECTORS).hue;
  const split = splits[sector];
  let hue: HueWord = sector;
  if (split?.above && l >= split.above.L) hue = split.above.hue;
  else if (split?.below && l < split.below.L) hue = split.below.hue;

  const chroma: ChromaWord =
    reach !== "srgb"
      ? "intense"
      : c >= C_BANDS.vivid
        ? "vivid"
        : c >= C_BANDS.strong
          ? "strong"
          : c >= C_BANDS.moderate
            ? "moderate"
            : "grayish";
  return { lightness: lw, chroma, hue, reach };
}

const dictionarySchema = z.record(
  z.enum(["name", ...LIGHTNESS_WORDS, ...CHROMA_WORDS, ...HUE_WORDS]),
  z.string(),
);
type Dictionary = z.infer<typeof dictionarySchema>;

const EN: Dictionary = dictionarySchema.parse(en);
const DICTIONARIES = new Map<string, Dictionary>([["en", EN]]);

/** Renders a name with the locale's template; an unknown locale falls back to en. */
export function format(name: HueyName, locale = "en"): string {
  const dict = DICTIONARIES.get(locale) ?? EN;
  const words = {
    lightness: name.lightness === null ? "" : dict[name.lightness],
    chroma: name.chroma === null ? "" : dict[name.chroma],
    hue: dict[name.hue],
  };
  return dict.name
    .replace(/\{(lightness|chroma|hue)\}/g, (_, slot: keyof typeof words) => words[slot])
    .replace(/\s+/g, " ")
    .trim();
}

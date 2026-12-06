/**
 * @rafters/shared - colour schemas
 */

import { z } from "zod";

/**
 * OKLCH Color Space
 * Perceptually uniform color space based on human vision
 * https://www.w3.org/TR/css-color-4/#ok-lab
 */
export const OKLCHSchema = z.object({
  /** Lightness: 0 (black) to 1 (white) */
  l: z.number().min(0).max(1),
  /** Chroma: 0 (gray) to ~0.4 (vivid) - no theoretical max */
  c: z.number().min(0),
  /** Hue: 0-360 degrees (red=0, yellow=90, green=150, cyan=180, blue=270, magenta=330) */
  h: z.number().min(0).max(360),
  /** Alpha transparency: 0 (transparent) to 1 (opaque) */
  alpha: z.number().min(0).max(1).optional().default(1),
});

export type OKLCH = z.infer<typeof OKLCHSchema>;

// Color Intelligence Schema (from API with uncertainty quantification)
export const ColorIntelligenceSchema = z.object({
  // Designer-facing evocative handle ("Aged Terracotta", "Solar Citrine") from
  // the intelligence generator. Language, not identity: the deterministic
  // `name` on ColorValue is the stable, parseable address; `label` is the
  // voice. Optional because pre-label intelligence persists in Vectorize and
  // token files. Backported from platform's generateColorIntelligence, which
  // requires it on generation.
  label: z.string().optional(),
  reasoning: z.string(),
  emotionalImpact: z.string(),
  culturalContext: z.string(),
  accessibilityNotes: z.string(),
  usageGuidance: z.string(),
  balancingGuidance: z.string().optional(), // Based on perceptual weight
  metadata: z
    .object({
      predictionId: z.string(),
      confidence: z.number().min(0).max(1),
      uncertaintyBounds: z.object({
        lower: z.number().min(0).max(1),
        upper: z.number().min(0).max(1),
        confidenceInterval: z.number().min(0).max(1),
      }),
      qualityScore: z.number().min(0).max(1),
      method: z.enum(["bootstrap", "quantile", "ensemble", "bayesian", "conformal"]),
    })
    .optional(),
});

export type ColorIntelligence = z.infer<typeof ColorIntelligenceSchema>;

// Color Harmonies Schema (calculated by color-utils)
export const ColorHarmoniesSchema = z.object({
  complementary: OKLCHSchema,
  triadic: z.array(OKLCHSchema),
  analogous: z.array(OKLCHSchema),
  tetradic: z.array(OKLCHSchema),
  splitComplementary: z.array(OKLCHSchema),
  monochromatic: z.array(OKLCHSchema),
});

export type ColorHarmonies = z.infer<typeof ColorHarmoniesSchema>;

// Color Accessibility Schema (calculated by color-utils)
export const ColorAccessibilitySchema = z.object({
  // Pre-computed contrast matrices (indices into scale array)
  wcagAA: z
    .object({
      normal: z.array(z.array(z.number())), // [[0, 5], [0, 6], ...] - pairs that meet AA
      large: z.array(z.array(z.number())), // [[0, 4], [0, 5], ...] - more pairs for large text
    })
    .optional(),
  wcagAAA: z
    .object({
      normal: z.array(z.array(z.number())), // [[0, 7], [0, 8], ...] - fewer pairs meet AAA
      large: z.array(z.array(z.number())), // [[0, 6], [0, 7], ...]
    })
    .optional(),

  // Basic compatibility data for the base color
  onWhite: z.object({
    wcagAA: z.boolean(),
    wcagAAA: z.boolean(),
    contrastRatio: z.number(),
    // Pre-computed indices for scale lookups
    aa: z.array(z.number()).optional(), // [5, 6, 7, 8, 9] - shades that pass AA on white
    aaa: z.array(z.number()).optional(), // [7, 8, 9] - shades that pass AAA on white
  }),
  onBlack: z.object({
    wcagAA: z.boolean(),
    wcagAAA: z.boolean(),
    contrastRatio: z.number(),
    // Pre-computed indices for scale lookups
    aa: z.array(z.number()).optional(), // [0, 1, 2, 3, 4] - shades that pass AA on black
    aaa: z.array(z.number()).optional(), // [0, 1, 2] - shades that pass AAA on black
  }),

  // APCA (Advanced Perceptual Contrast Algorithm) scores - Future WCAG 3.0
  apca: z
    .object({
      onWhite: z.number(), // APCA contrast score on white background
      onBlack: z.number(), // APCA contrast score on black background
      minFontSize: z.number(), // Minimum font size in px from fontLookupAPCA
    })
    .optional(),

  // Color Vision Deficiency simulations
  cvd: z
    .object({
      deuteranopia: OKLCHSchema, // Red-green (most common) simulated appearance
      protanopia: OKLCHSchema, // Red-green simulated appearance
      tritanopia: OKLCHSchema, // Blue-yellow (rare) simulated appearance
    })
    .optional(),
});

export type ColorAccessibility = z.infer<typeof ColorAccessibilitySchema>;

// Color Analysis Schema (calculated by color-utils)
export const ColorAnalysisSchema = z.object({
  temperature: z.enum(["warm", "cool", "neutral"]),
  isLight: z.boolean(),
});

export type ColorAnalysis = z.infer<typeof ColorAnalysisSchema>;

// Atmospheric Weight Schema (atmospheric perspective color theory)
export const AtmosphericWeightSchema = z.object({
  distanceWeight: z.number().min(0).max(1), // 0 = background, 1 = foreground
  temperature: z.enum(["warm", "neutral", "cool"]),
  atmosphericRole: z.enum(["background", "midground", "foreground"]),
});

export type AtmosphericWeight = z.infer<typeof AtmosphericWeightSchema>;

// Perceptual Weight Schema (visual balance in UI layouts)
export const PerceptualWeightSchema = z.object({
  weight: z.number().min(0).max(1), // 0-1, higher = more visual weight
  density: z.enum(["light", "medium", "heavy"]),
});

export type PerceptualWeight = z.infer<typeof PerceptualWeightSchema>;

// Status roles for semantic color suggestions. 'destructive' is canonical
// (matches colorWheel and the exporter's token vocabulary).
export const SEMANTIC_STATUS_ROLES = ["destructive", "success", "warning", "info"] as const;
export type SemanticStatusRole = (typeof SEMANTIC_STATUS_ROLES)[number];

// Semantic Color Suggestions Schema
export const SemanticColorSuggestionsSchema = z.object({
  destructive: z.array(OKLCHSchema),
  success: z.array(OKLCHSchema),
  warning: z.array(OKLCHSchema),
  info: z.array(OKLCHSchema),
});

export type SemanticColorSuggestions = z.infer<typeof SemanticColorSuggestionsSchema>;

// Color Value Schema for complex color structures
export const ColorValueSchema = z.object({
  name: z.string(), // huey's descriptive name for the colour, IE moderate blue
  scale: z.array(OKLCHSchema), // OKLCH values array [50, 100, 200...900] positions - index maps to standard scale
  token: z.string().optional(), // the semantic assignment IE, primary
  value: z.string().optional(), // the string of the position in the scale IE 400
  use: z.string().optional(), // any reasons the human notes for the color choice and assignment
  states: z.record(z.string(), z.string()).optional(), // { hover: "blue-900", focus: "blue-700", ... }

  // Complete intelligence data (from /api/color-intel)
  intelligence: ColorIntelligenceSchema.optional(),
  harmonies: ColorHarmoniesSchema.optional(),
  accessibility: ColorAccessibilitySchema.optional(),
  analysis: ColorAnalysisSchema.optional(),

  // Advanced color theory intelligence (calculated by color-utils)
  atmosphericWeight: AtmosphericWeightSchema.optional(),
  perceptualWeight: PerceptualWeightSchema.optional(),
  semanticSuggestions: SemanticColorSuggestionsSchema.optional(),

  // Unique token ID for quick color lookups (e.g., "color-0.500-0.120-240.0")
  tokenId: z.string().optional(),

  // The gamut each scale step sits in, index-aligned with `scale`. Generated
  // steps are 'srgb' or 'p3'; only an imported seed pinned as typed can be 'out'.
  gamut: z.array(z.enum(["srgb", "p3", "out"])).optional(),
  // Present when the family was built from a different seed than requested
  seedAdjusted: z
    .object({
      from: OKLCHSchema,
      to: OKLCHSchema,
      reason: z.enum(["lightness-bounds", "gamut"]),
    })
    .optional(),
  // The lightness ladder a normalized scale was built on (createNormalizedScale);
  // 'custom' when the caller supplied the ladder. Absent for buildColorValue.
  scaleStyle: z.enum(["deep", "compact", "custom"]).optional(),
  // The scale position the source colour sits at, e.g. '200'. Absent for
  // buildColorValue, whose seed always lands on '600'.
  anchor: z.string().optional(),
});

export type ColorValue = z.infer<typeof ColorValueSchema>;

// Color Reference Schema for semantic tokens that reference color families
export const ColorReferenceSchema = z.object({
  family: z.string(), // "flipped-out-gray", "ocean-blue", etc.
  position: z.string(), // "50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"
});

export type ColorReference = z.infer<typeof ColorReferenceSchema>;

import { z } from "zod";
import { STORED_PRESET_KEYS } from "./presetKeys";
import { VISUAL_STYLE_IDS } from "./visualStyles";


export const RenderModeSchema = z.enum(["preview", "final"]);
export type RenderMode = z.infer<typeof RenderModeSchema>;

export const PolaritySchema = z.enum(["L", "D"]);
export type Polarity = z.infer<typeof PolaritySchema>;

export const BeatLevelSchema = z.enum([
  "heavy",
  "mid",
  "long",
  "flash",
  "normal",
  "closing",
]);
export type BeatLevel = z.infer<typeof BeatLevelSchema>;

export const TextGroupSchema = z.enum([
  "none",
  "act3_a",
  "act3_b",
  "act3_c",
  "closing",
]);
export type TextGroup = z.infer<typeof TextGroupSchema>;

export const QcStatusSchema = z.enum(["pending", "approved", "redraw", "replace"]);
export type QcStatus = z.infer<typeof QcStatusSchema>;

export const ShotVfxKindSchema = z.enum([
  "desert_dawn",
  "mist_drift",
  "warm_glow",
  "tea_steam",
  "tide_surge",
  "arc_rotate_cw",
  "arc_rotate_ccw",
  "gong_flash",
  "go_focus",
  "fast_aerial",
  "highway_trails",
  "horse_burst",
  "dragon_boat",
  "ice_snow",
  "hotpot_steam",
  "rapid_punch",
  "aurora_shimmer",
  "lunar_horizon",
  "namtso_dawn",
]);
export type ShotVfxKind = z.infer<typeof ShotVfxKindSchema>;

export const ShotCalibrationSchema = z.object({
  scale: z.number().default(1.04),
  offsetX: z.number().default(0),
  offsetY: z.number().default(0),
  rotateDeg: z.number().optional(),
  filter: z.string().optional(),
});
export type ShotCalibration = z.infer<typeof ShotCalibrationSchema>;

export const MotionSpecSchema = z.object({
  tier: z.enum(["tier1", "tier2", "tier3"]).optional(),
  submitted: z.boolean().default(false),
  motionIdea: z.string().default(""),
  prompt: z.string().default(""),
  videoFile: z.string().nullable().default(null),
  stripFile: z.string().nullable().default(null),
  elstUnlocked: z.boolean().default(false),
  extendedClosing: z.boolean().default(false),
  rawFrames: z.number().optional(),
  durationSec: z.number().optional(),
  startOffsetSec: z.number().default(0),
  playbackRate: z.number().default(1),
  grade: z.string().default(""),
  note: z.string().default(""),
});
export type MotionSpec = z.infer<typeof MotionSpecSchema>;

export const AssetItemSchema = z.object({
  id: z.string(),
  zhTitle: z.string(),
  enTitle: z.string().default(""),
  titlePosition: z.enum(["left", "center"]).optional(),
  area: z.string().default(""),
  /** Director storyboard description / arc rationale (separate from user qcNote feedback) */
  shotBrief: z.string().default(""),
  /** Optional full English image generation prompt stored by Agent for deterministic redraws */
  imagePrompt: z.string().default(""),
  polarity: PolaritySchema.default("L"),
  stillFile: z.string(),
  qcStatus: QcStatusSchema.default("pending"),
  qcNote: z.string().default(""),
  vfx: ShotVfxKindSchema.default("mist_drift"),
  calibration: ShotCalibrationSchema.default({ scale: 1.04, offsetX: 0, offsetY: 0 }),
  motion: MotionSpecSchema.default({}),
});
export type AssetItem = z.infer<typeof AssetItemSchema>;

export const TimelineSlotSchema = z.object({
  slotIndex: z.number().int().positive(),
  startFrame: z.number().int().min(0),
  durationFrames: z.number().int().positive(),
  act: z.string(),
  textGroup: TextGroupSchema.default("none"),
  beatLevel: BeatLevelSchema.default("normal"),
  beatLabel: z.string().default(""),
  tip: z.string().default(""),
  baselineY: z.number().optional(),
  softLift: z.boolean().optional(),
});
export type TimelineSlot = z.infer<typeof TimelineSlotSchema>;

export const ExportWatermarkSchema = z.object({
  enabled: z.boolean().default(false),
  lightBgLogo: z.string().default(""),
  darkBgLogo: z.string().default(""),
  heightPx: z.number().default(44),
  opacity: z.number().min(0).max(1).default(0.4),
});
export type ExportWatermark = z.infer<typeof ExportWatermarkSchema>;

export const DirectorPlanSchema = z.object({
  logline: z.string().default(""),
  visualTone: z.string().default(""),
  acts: z
    .array(
      z.object({
        range: z.string(),
        title: z.string(),
        summary: z.string(),
      })
    )
    .default([]),
  musicPrompts: z
    .array(
      z.object({
        title: z.string(),
        engine: z.string().default("Lyria 3.5 / Suno"),
        prompt: z.string(),
      })
    )
    .default([]),
});
export type DirectorPlan = z.infer<typeof DirectorPlanSchema>;

export const ProjectSchema = z.object({
  schemaVersion: z.string().default("1.1.0"),
  styleId: z.enum(VISUAL_STYLE_IDS).optional(),

  meta: z.object({
    id: z.string(),
    title: z.string(),
    theme: z.string().default("China"),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  directorPlan: DirectorPlanSchema.default({}),
  canvas: z.object({
    width: z.number().default(1920),
    height: z.number().default(1080),
    fps: z.number().default(24),
    totalFrames: z.number().default(577),
    arcCx: z.number().default(960),
    arcApexY: z.number().default(560),
    arcRadius: z.number().default(2200),
    filmGrainOpacity: z.number().default(0.045),
    fadeIn: z.boolean().optional(),
    guide: z.literal("circle").optional(),
  }),
  audio: z.object({
    sourceFile: z.string(),
    masteredFile: z.string().nullable().default(null),
    waveformFile: z.string().nullable().default(null),
    durationSec: z.number().default(24.04),
    lufs: z.number().nullable().default(-14.0),
    truePeakDb: z.number().nullable().default(-1.0),
    activePresetId: z.enum([...STORED_PRESET_KEYS, "custom"]).default("36"),
  }),
  typography: z.object({
    shotTitles: z.boolean().optional(),
    bilingual: z.boolean().optional(),
    roundMatch: z.boolean().optional(),
    signature: z.object({ zh: z.string(), en: z.string() }).optional(),
    startFrame: z.number().default(279),
    endFrame: z.number().default(476),
    startPx: z.number().default(74),
    endPx: z.number().default(224),
    arcRadius: z.number().default(3400),
    acts: z.object({
      act3_a: z.string().default("There’s"),
      act3_b: z.string().default("more to"),
      act3_c: z.string().default("discover"),
      closing: z.string().default("China"),
    }),
  }),
  exportWatermark: ExportWatermarkSchema.default({}),
  /** Ordered list of asset IDs: first `slots.length` map 1:1 to active timeline slots; remainder form the reserve pool */
  order: z.array(z.string()),
  slots: z.array(TimelineSlotSchema),
  assets: z.array(AssetItemSchema),
  lastRender: z
    .object({
      mp4File: z.string(),
      mode: RenderModeSchema.optional(),
      renderedAt: z.string(),
      sizeBytes: z.number(),
      qcFrames: z
        .array(
          z.object({
            slotIndex: z.number(),
            assetId: z.string(),
            zhTitle: z.string(),
            copy: z.string(),
            startImg: z.string(),
            midImg: z.string(),
            endImg: z.string(),
          })
        )
        .default([]),
    })
    .nullable()
    .default(null),
});

export type ProjectData = z.infer<typeof ProjectSchema>;

// 预览、调序和导出共用同一条取字规则。保留分幕文案，以便随时切换回来。
export function shotCopy(typography: ProjectData["typography"], slot?: TimelineSlot, asset?: AssetItem) {
  if (typography.shotTitles) return asset?.zhTitle.trim() || "";
  return slot && slot.textGroup !== "none" ? typography.acts[slot.textGroup] || "" : "";
}

export interface ArcFilmInputProps {
  project: ProjectData;
  assetBaseUrl: string;
  fontUrl: string;
  brandBaseUrl?: string;
}

export function buildMasterArcSvgPath(cx = 960, apexY = 560, radius = 2200, width = 1920): string {
  const cy = apexY + radius;
  const pts: string[] = [];
  for (let x = 0; x <= width; x += 32) {
    const dx = x - cx;
    const y = cy - Math.sqrt(Math.max(0, radius * radius - dx * dx));
    pts.push(`${x === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

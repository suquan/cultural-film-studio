export const PRESET_KEYS = ["36", "28", "26", "24", "round-match"] as const;
export type PresetKey = (typeof PRESET_KEYS)[number];

export function getPresetKey(value: unknown): PresetKey | undefined {
  return PRESET_KEYS.find((key) => key === value);
}

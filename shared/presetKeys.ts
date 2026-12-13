// 新建和调序使用原有四套节奏。已有工程仍可读取圆形接镜时期保存的节奏键。
export const PRESET_KEYS = ["36", "28", "26", "24"] as const;
export const STORED_PRESET_KEYS = [...PRESET_KEYS, "round-match"] as const;

export type SelectablePresetKey = (typeof PRESET_KEYS)[number];
export type PresetKey = (typeof STORED_PRESET_KEYS)[number];

export function getPresetKey(value: unknown): PresetKey | undefined {
  return STORED_PRESET_KEYS.find((key) => key === value);
}

export function getSelectablePresetKey(value: unknown): SelectablePresetKey | undefined {
  return PRESET_KEYS.find((key) => key === value);
}

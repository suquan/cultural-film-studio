import type { BeatLevel, TextGroup, TimelineSlot } from "./schema";

type RawSlotRow = [
  startFrame: number,
  act: string,
  textGroup: TextGroup,
  beatLevel: BeatLevel,
  beatLabel: string,
  tip: string,
  baselineY?: number
];

import type { PresetKey } from "./presetKeys";
export { PRESET_KEYS, getPresetKey, getSelectablePresetKey, type PresetKey } from "./presetKeys";

export interface TimelinePresetSpec {
  id: PresetKey;
  label: string;
  totalFrames: number;
  typeStartFrame: number;
  typeEndFrame: number;
  rows: RawSlotRow[];
}

const roundMatchRows: RawSlotRow[] = [
  [0, "看见", "none", "long", "地标开场", "地标远景。用日光、灯影或真实的圆形物件先建立视觉锚点。"],
  [76, "看见", "none", "long", "第一次换形", "用正俯拍或正面镜头，让实体圆形接住上一镜。"],
  [135, "入味", "none", "mid", "物产开始", "带枝叶或手作痕迹的地方物产。"],
  [154, "入味", "none", "heavy", "转进餐桌", "圆锅、圆碗、热汽或水波。"],
  [182, "入味", "none", "mid", "近看质地", "俯拍餐具或调料。保持圆心经得起切换。"],
  [215, "入味", "none", "flash", "快速换景", "筷尖或一份地方小吃，主体要一眼可辨。"],
  [225, "入味", "none", "mid", "颜色呼应", "选有圆形切面的食材，接住前面的暖色。"],
  [244, "入味", "act3_a", "mid", "短句出现", "安排圆形抽象意象，中心为短句留出可读区域。"],
  [255, "入味", "act3_a", "mid", "短句延续", "保留圆心，换一种画面材质。"],
  [266, "入味", "act3_b", "mid", "生活场景", "由圆形意象回到街坊生活。"],
  [278, "灯火", "act3_b", "mid", "热气", "让手部或细小动作推动快切。"],
  [290, "灯火", "act3_b", "mid", "圆器", "使用竹匾、铜器或餐具的真实外缘。"],
  [312, "灯火", "act3_c", "heavy", "回到街巷", "用一盏灯或一个圆形建筑开口引出夜景。"],
  [331, "灯火", "act3_c", "mid", "透景", "从圆形窗洞看见有辨识度的本地街景。"],
  [345, "灯火", "act3_c", "mid", "继续入夜", "拍清物件与环境的关系。"],
  [362, "灯火", "none", "mid", "安静的圆", "器物纹样或水面倒影。"],
  [379, "灯火", "none", "heavy", "提速", "车轮、手工器用、戏服纹样等实体近景。"],
  [394, "灯火", "none", "mid", "暖色增强", "一束暖光在圆形表面自然变化。"],
  [409, "灯火", "none", "mid", "细节", "选可辨认的地方生活细节做一次快切。"],
  [423, "灯火", "none", "heavy", "灯火亮起", "点亮一盏灯、一个炉口或一道反光。"],
  [438, "灯火", "none", "heavy", "最强动势", "火星、烟花或水波向四周散开，准备落回大景。"],
  [452, "落版", "none", "long", "夜景展开", "回到城市全景，给标题留下干净天空。"],
  [498, "落版", "closing", "closing", "城市落版", "延续夜景色调，显示城市名，可带一行英文。"],
];

export const TIMELINE_PRESETS: Record<PresetKey, TimelinePresetSpec> = {
  "36": {
    id: "36",
    label: "36 卡 · 24.04s 经典四幕",
    totalFrames: 577,
    typeStartFrame: 279,
    typeEndFrame: 476,
    rows: [
      [0,   "开篇",    "none",    "heavy",   "开篇主音 2.29s",   "0.00s–2.29s：电影级定调长镜（强推真视频）"],
      [55,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "2.29s–3.33s：首拍 1.04s 呼吸长镜"],
      [80,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "3.33s–4.38s：第二拍 1.04s 呼吸长镜"],
      [105, "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "4.38s–5.42s：第三拍 1.04s 呼吸长镜"],
      [130, "第一幕",  "none",    "mid",     "抬升长镜 1.04s",   "5.42s–6.46s：第一幕尾拍，准备入鼓"],
      [155, "第二幕",  "none",    "mid",     "二幕加速 0.50s",   "6.46s–6.96s：切速翻倍进入第二幕"],
      [167, "第二幕",  "none",    "normal",  "推进拍 0.50s",     "6.96s–7.46s：稳健中速推进"],
      [179, "第二幕",  "none",    "mid",     "鼓点重击 0.50s",   "7.46s–7.96s：清晰军鼓切点"],
      [191, "第二幕",  "none",    "normal",  "推进拍 0.54s",     "7.96s–8.50s：视觉明暗交替位"],
      [204, "第二幕",  "none",    "mid",     "中重拍 0.50s",     "8.50s–9.00s：中速节奏重拍"],
      [216, "第二幕",  "none",    "normal",  "承接拍 0.54s",     "9.00s–9.54s：承接推进"],
      [229, "第二幕",  "none",    "heavy",   "强重拍 0.50s",     "9.54s–10.04s：音频强瞬态重拍"],
      [241, "第二幕",  "none",    "normal",  "蓄力拍 0.54s",     "10.04s–10.58s：紧接第 #14 强锣爆点"],
      [254, "第二幕",  "none",    "heavy",   "强锣爆闪 0.50s",   "10.58s–11.08s：全片最强锣声爆点（强冲击真视频）"],
      [266, "第二幕",  "none",    "normal",  "起字前导 0.54s",   "11.08s–11.62s：锣声余韵，下一拍起字"],
      [279, "第三幕A", "act3_a",  "heavy",   "起字重拍 1.00s",   "11.62s–12.62s：1.00s 长镜炸出首段弧字", 486],
      [303, "第三幕A", "act3_a",  "mid",     "起字推进 0.54s",   "12.62s–13.17s：弧字持续线性放大", 530],
      [316, "第三幕A", "act3_a",  "flash",   "急切闪切 0.25s",   "13.17s–13.42s：6 帧锋利静图闪切", 528],
      [322, "第三幕A", "act3_a",  "flash",   "急切闪切 0.25s",   "13.42s–13.67s：6 帧锋利静图闪切", 508],
      [328, "第三幕B", "act3_b",  "heavy",   "切字长镜 1.04s",   "13.67s–14.71s：1.04s 黄金长镜切入第二段字", 504],
      [353, "第三幕B", "act3_b",  "mid",     "推进重拍 0.50s",   "14.71s–15.21s：节奏加速蓄能", 526],
      [365, "第三幕B", "act3_b",  "normal",  "高潮前夜 0.46s",   "15.21s–15.67s：紧接主高潮炸点", 526],
      [376, "第三幕C", "act3_c",  "heavy",   "主高潮爆点 0.58s", "15.67s–16.25s：全片最大瞬态砸落第三段字", 522],
      [390, "第三幕C", "act3_c",  "normal",  "高潮连击 0.46s",   "16.25s–16.71s：高能连击推进", 520],
      [401, "第三幕C", "act3_c",  "mid",     "高潮重拍 0.50s",   "16.71s–17.21s：强鼓推进", 518],
      [413, "第三幕C", "act3_c",  "heavy",   "入狂飙拍 0.46s",   "17.21s–17.67s：下一拍进入 8 连极速闪切", 516],
      [424, "闪切8连", "act3_c",  "heavy",   "闪切首击 0.25s",   "17.67s–17.92s：6 帧极速连切起跑", 518],
      [430, "闪切8连", "act3_c",  "flash",   "极速闪切 0.21s",   "17.92s–18.12s：5 帧秒认地标静帧", 526],
      [435, "闪切8连", "act3_c",  "flash",   "极速闪切 0.21s",   "18.12s–18.33s：5 帧秒认地标静帧", 516],
      [440, "闪切8连", "act3_c",  "flash",   "极速闪切 0.21s",   "18.33s–18.54s：5 帧秒认地标静帧", 524],
      [445, "闪切8连", "act3_c",  "heavy",   "闪切中击 0.25s",   "18.54s–18.79s：6 帧中段强鼓点", 522],
      [451, "闪切8连", "act3_c",  "flash",   "极速闪切 0.21s",   "18.79s–19.00s：5 帧秒认地标静帧", 526],
      [456, "闪切8连", "act3_c",  "mid",     "闪切小拍 0.21s",   "19.00s–19.21s：5 帧暗底呼吸反差", 518],
      [461, "闪切8连", "act3_c",  "flash",   "闪切尾拍 0.21s",   "19.21s–19.42s：5 帧冲向终极落点", 512],
      [466, "高潮落点","act3_c",  "heavy",   "终极重砸 0.46s",   "19.42s–19.88s：最后一记重砸戛然而止", 516],
      [477, "终幕收尾","closing", "closing", "4.17s 宁静落版",   "19.88s–24.04s：骤静落版 + 0° 水平居中主标题", 368],
    ],
  },
  "28": {
    id: "28",
    label: "28 卡 · 20.00s 高潮连击",
    totalFrames: 480,
    typeStartFrame: 208,
    typeEndFrame: 383,
    rows: [
      [0,   "开篇",    "none",    "heavy",   "开篇主音 1.29s",   "0.00s–1.29s：开篇定调长镜"],
      [31,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "1.29s–2.33s：第一拍长镜"],
      [56,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "2.33s–3.38s：第二拍长镜"],
      [81,  "第一幕",  "none",    "long",    "蓄力长镜 1.04s",   "3.38s–4.42s：蓄力迎大入鼓"],
      [106, "第二幕",  "none",    "heavy",   "二幕大入鼓 0.54s", "4.42s–4.96s：前段最强鼓点"],
      [119, "第二幕",  "none",    "mid",     "硬鼓点 0.54s",     "4.96s–5.50s：中速推进"],
      [132, "第二幕",  "none",    "heavy",   "强鼓点 0.67s",     "5.50s–6.17s：二幕最长呼吸位"],
      [148, "第二幕",  "none",    "mid",     "硬鼓点 0.42s",     "6.17s–6.58s：提速切入"],
      [158, "第二幕",  "none",    "heavy",   "强鼓点 0.50s",     "6.58s–7.08s：重拍推进"],
      [170, "第二幕",  "none",    "heavy",   "强鼓点 0.54s",     "7.08s–7.62s：重拍推进"],
      [183, "第二幕",  "none",    "normal",  "推进拍 0.54s",     "7.62s–8.17s：蓄力"],
      [196, "第二幕",  "none",    "mid",     "起字前导 0.50s",   "8.17s–8.67s：下一拍大重击起字"],
      [208, "第三幕A", "act3_a",  "heavy",   "起字重击 0.50s",   "8.67s–9.17s：炸出首段弧字", 516],
      [220, "第三幕A", "act3_a",  "mid",     "节奏拍 0.62s",     "9.17s–9.79s：清晰推进", 516],
      [235, "第三幕A", "act3_a",  "mid",     "推进拍 0.50s",     "9.79s–10.29s：弧字放大", 516],
      [247, "第三幕A", "act3_a",  "normal",  "过渡拍 0.42s",     "10.29s–10.71s：切入第二段字", 516],
      [257, "第三幕B", "act3_b",  "heavy",   "切字长王炸 0.96s", "10.71s–11.67s：切入第二段字长镜", 512],
      [280, "第三幕B", "act3_b",  "heavy",   "强拍转折 0.33s",   "11.67s–12.00s：快速转折", 516],
      [288, "第三幕B", "act3_b",  "long",    "高潮蓄力 0.88s",   "12.00s–12.88s：蓄力引爆第三段字", 514],
      [309, "第三幕C", "act3_c",  "heavy",   "主高潮起爆 0.33s", "12.88s–13.21s：主高潮起爆", 516],
      [317, "第三幕C", "act3_c",  "heavy",   "高潮连击 0.33s",   "13.21s–13.54s：高能连击", 516],
      [325, "第三幕C", "act3_c",  "mid",     "高潮推进 0.54s",   "13.54s–14.08s：强峰推进", 516],
      [338, "第三幕C", "act3_c",  "heavy",   "强鼓提速 0.33s",   "14.08s–14.42s：提速冲刺", 516],
      [346, "第三幕C", "act3_c",  "heavy",   "高能重击 0.58s",   "14.42s–15.00s：冲刺前重击", 516],
      [360, "冲刺",    "act3_c",  "heavy",   "巅峰连砸 0.33s",   "15.00s–15.33s：巅峰连砸", 516],
      [368, "冲刺",    "act3_c",  "flash",   "全片最高峰 0.29s", "15.33s–15.62s：全曲最高峰", 516],
      [375, "高潮落点","act3_c",  "heavy",   "终极重砸 0.38s",   "15.62s–16.00s：终极重砸戛然而止", 516],
      [384, "终幕收尾","closing", "closing", "4.00s 宁静落版",   "16.00s–20.00s：骤静落版 + 水平居中主标题", 368],
    ],
  },
  "26": {
    id: "26",
    label: "26 卡 · 20.00s 黄金鼓点",
    totalFrames: 480,
    typeStartFrame: 208,
    typeEndFrame: 383,
    rows: [
      [0,   "开篇",    "none",    "heavy",   "开篇主音 1.29s",   "0.00s–1.29s：开篇定调（强推真视频）"],
      [31,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "1.29s–2.33s：第一拍长镜"],
      [56,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "2.33s–3.38s：第二拍长镜"],
      [81,  "第一幕",  "none",    "long",    "蓄力长镜 1.04s",   "3.38s–4.42s：蓄力迎大入鼓"],
      [106, "第二幕",  "none",    "heavy",   "二幕大入鼓 0.54s", "4.42s–4.96s：前段最强鼓点"],
      [119, "第二幕",  "none",    "mid",     "硬鼓点 0.54s",     "4.96s–5.50s：中速推进"],
      [132, "第二幕",  "none",    "heavy",   "强鼓点 0.67s",     "5.50s–6.17s：二幕最长呼吸位"],
      [148, "第二幕",  "none",    "mid",     "硬鼓点 0.42s",     "6.17s–6.58s：提速切入"],
      [158, "第二幕",  "none",    "heavy",   "强鼓点 0.50s",     "6.58s–7.08s：重拍推进"],
      [170, "第二幕",  "none",    "heavy",   "强鼓点 0.54s",     "7.08s–7.62s：重拍推进"],
      [183, "第二幕",  "none",    "normal",  "推进拍 0.54s",     "7.62s–8.17s：稳健推进"],
      [196, "第二幕",  "none",    "mid",     "起字前导 0.50s",   "8.17s–8.67s：下一拍大重击起字"],
      [208, "第三幕A", "act3_a",  "heavy",   "起字重击 0.50s",   "8.67s–9.17s：炸出首段弧字", 516],
      [220, "第三幕A", "act3_a",  "mid",     "节奏拍 0.62s",     "9.17s–9.79s：清晰舒展", 516],
      [235, "第三幕A", "act3_a",  "long",    "起字长呼吸 0.92s", "9.79s–10.71s：极具电影感长呼吸", 514],
      [257, "第三幕B", "act3_b",  "heavy",   "切字长王炸 0.96s", "10.71s–11.67s：切入第二段字真视频位", 512],
      [280, "第三幕B", "act3_b",  "heavy",   "强拍转折 0.33s",   "11.67s–12.00s：快速转折", 516],
      [288, "第三幕B", "act3_b",  "long",    "高潮蓄力 0.88s",   "12.00s–12.88s：蓄力引爆主高潮", 514],
      [309, "第三幕C", "act3_c",  "heavy",   "主高潮起爆 0.67s", "12.88s–13.54s：全片最强瞬态起爆", 516],
      [325, "第三幕C", "act3_c",  "mid",     "高潮推进 0.54s",   "13.54s–14.08s：强峰推进", 516],
      [338, "第三幕C", "act3_c",  "heavy",   "强鼓提速 0.33s",   "14.08s–14.42s：强峰加速", 516],
      [346, "第三幕C", "act3_c",  "heavy",   "高能重击 0.58s",   "14.42s–15.00s：强峰重击", 516],
      [360, "冲刺",    "act3_c",  "heavy",   "巅峰连砸 0.33s",   "15.00s–15.33s：冲刺连砸", 516],
      [368, "冲刺",    "act3_c",  "flash",   "全片最高峰 0.29s", "15.33s–15.62s：全曲最高峰", 516],
      [375, "高潮落点","act3_c",  "heavy",   "终极重砸 0.38s",   "15.62s–16.00s：终极重砸戛然而止", 516],
      [384, "终幕收尾","closing", "closing", "4.00s 宁静落版",   "16.00s–20.00s：骤静落版 + 水平居中主标题", 368],
    ],
  },
  "24": {
    id: "24",
    label: "24 卡 · 20.00s 舒展大片",
    totalFrames: 480,
    typeStartFrame: 208,
    typeEndFrame: 383,
    rows: [
      [0,   "开篇",    "none",    "heavy",   "开篇主音 1.29s",   "0.00s–1.29s：电影级舒展起势"],
      [31,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "1.29s–2.33s：第一拍长镜"],
      [56,  "第一幕",  "none",    "long",    "黄金长镜 1.04s",   "2.33s–3.38s：第二拍长镜"],
      [81,  "第一幕",  "none",    "long",    "蓄力长镜 1.04s",   "3.38s–4.42s：迎二幕大入鼓"],
      [106, "第二幕",  "none",    "heavy",   "二幕大入鼓 0.54s", "4.42s–4.96s：强鼓入场"],
      [119, "第二幕",  "none",    "mid",     "硬鼓点 0.54s",     "4.96s–5.50s：中速推进"],
      [132, "第二幕",  "none",    "heavy",   "强鼓点 0.67s",     "5.50s–6.17s：呼吸位"],
      [148, "第二幕",  "none",    "mid",     "硬鼓点 0.42s",     "6.17s–6.58s：提速"],
      [158, "第二幕",  "none",    "heavy",   "强鼓点 0.50s",     "6.58s–7.08s：重拍"],
      [170, "第二幕",  "none",    "heavy",   "强鼓点 0.54s",     "7.08s–7.62s：重拍"],
      [183, "第二幕",  "none",    "long",    "起字长蓄力 1.04s", "7.62s–8.67s：整整 1.04s 长蓄力迎大炸点"],
      [208, "第三幕A", "act3_a",  "heavy",   "起字重击 0.50s",   "8.67s–9.17s：炸出首段弧字", 516],
      [220, "第三幕A", "act3_a",  "mid",     "节奏拍 0.62s",     "9.17s–9.79s：推进", 516],
      [235, "第三幕A", "act3_a",  "long",    "起字长呼吸 0.92s", "9.79s–10.71s：舒展长镜", 514],
      [257, "第三幕B", "act3_b",  "heavy",   "切字超长位 1.29s", "10.71s–12.00s：1.29s 大片级真视频位", 512],
      [288, "第三幕B", "act3_b",  "long",    "高潮蓄力 0.88s",   "12.00s–12.88s：蓄力引爆主高潮", 514],
      [309, "第三幕C", "act3_c",  "heavy",   "主高潮起爆 0.67s", "12.88s–13.54s：主高潮起爆", 516],
      [325, "第三幕C", "act3_c",  "mid",     "高潮推进 0.54s",   "13.54s–14.08s：强峰推进", 516],
      [338, "第三幕C", "act3_c",  "heavy",   "强鼓提速 0.33s",   "14.08s–14.42s：提速", 516],
      [346, "第三幕C", "act3_c",  "heavy",   "高能重击 0.58s",   "14.42s–15.00s：强峰重击", 516],
      [360, "冲刺",    "act3_c",  "heavy",   "巅峰连砸 0.33s",   "15.00s–15.33s：巅峰冲刺", 516],
      [368, "冲刺",    "act3_c",  "flash",   "全片最高峰 0.29s", "15.33s–15.62s：全曲最高峰", 516],
      [375, "高潮落点","act3_c",  "heavy",   "终极重砸 0.38s",   "15.62s–16.00s：终极重砸戛然而止", 516],
      [384, "终幕收尾","closing", "closing", "4.00s 宁静落版",   "16.00s–20.00s：骤静落版 + 水平居中主标题", 368],
    ],
  },
  "round-match": {
    id: "round-match",
    label: "圆形接镜 · 23 镜 · 24.04 秒",
    totalFrames: 577,
    typeStartFrame: 244,
    typeEndFrame: 437,
    rows: roundMatchRows,
  },
};

export function buildTimelineSlots(presetId: PresetKey, overrideTotalFrames?: number): TimelineSlot[] {
  const spec = TIMELINE_PRESETS[presetId];
  const scale = overrideTotalFrames && overrideTotalFrames > 120 ? overrideTotalFrames / spec.totalFrames : 1;
  const finalTotal = overrideTotalFrames && overrideTotalFrames > 120 ? overrideTotalFrames : spec.totalFrames;

  const starts = spec.rows.map((r, i) => (i === 0 ? 0 : Math.round(r[0] * scale)));
  return spec.rows.map((row, idx) => {
    const [, act, textGroup, beatLevel, beatLabel, tip, baselineY] = row;
    const startFrame = starts[idx];
    const nextStart = idx + 1 < starts.length ? starts[idx + 1] : finalTotal;
    const durationFrames = Math.max(4, nextStart - startFrame);
    const durSec = (durationFrames / 24).toFixed(2);
    return {
      slotIndex: idx + 1,
      startFrame,
      durationFrames,
      act,
      textGroup,
      beatLevel,
      beatLabel: scale === 1 ? beatLabel : `${act} ${durSec}s`,
      tip,
      baselineY,
    };
  });
}

export const MUSIC_PROMPT_TEMPLATES = [
  {
    id: "lyria-classic",
    title: "117 BPM 东方极简硬瞬态鼓点（推荐首刷）",
    engine: "Lyria 3.5 / Suno v4.5",
    prompt:
      "117 BPM minimalist dry acoustic percussion track, 24 seconds exact structure. Tight dry kick drum, crisp wooden rim-clicks, taut frame drum, zero lush strings, zero ambient pads, zero reverb wash. 0-6s spacious slow pulse; 6-11s doubled taut pulse culminating in a single sharp ceremonial bronze gong hit at 10.6s; 11.6-19.8s escalating crisp staccato drum acceleration; 19.9-24s sudden silence with a single delicate resonant pentatonic bell decay.",
  },
  {
    id: "modern-tech",
    title: "118 BPM 现代都市硬切脉冲（科技/城市通用）",
    engine: "Lyria 3.5 / Udio",
    prompt:
      "118 BPM ultra-clean minimalist percussive editorial score, 20-24s. Punchy dry sub-kick, surgical mechanical clicks, muted taiko accents, zero cinematic orchestral brass, zero ambient drone. Builds cleanly in four distinct acts with razor-sharp transient spikes for frame-accurate match cuts, ending abruptly into 4 seconds of serene quiet chime space.",
  },
  {
    id: "heritage-drum",
    title: "116 BPM 非遗大鼓与木鱼节拍（人文/古建）",
    engine: "Lyria 3.5 / Suno",
    prompt:
      "116 BPM dry intimate studio percussion track, 24 seconds. Crisp Chinese woodblock ticks, deep dry ceremonial drum hits, clear transient attacks with tight silence between beats, zero orchestral swell, zero reverb tail, dramatic single gong crash at 10.6s, escalating fast percussion ticks from 15.6s to 19.8s, abrupt quietness with one soft warm bell harmonics fade from 19.9s to 24.0s.",
  },
];

import type { ProjectData, TimelineSlot } from "./schema";
import { buildTimelineSlots } from "./presets";

export const ROUND_MATCH_GUIDE = { cx: 960, cy: 540, radius: 300 };

const chapters = [
  { title: "看见", summary: "用地标远景建立地点，再切到正对或俯拍的圆形物件。圆心逐渐收拢到画面中央。" },
  { title: "入味", summary: "从土地和物产切入一餐。用果实、圆碗、容器等地方实物接镜，动作优先选水珠、热汽和手部细节。" },
  { title: "灯火", summary: "短促快切。圆可来自民俗器物、建筑洞口、车轮、灯火或物件的反光。选能辨识这座城市的素材。" },
  { title: "落版", summary: "从最后一个亮圆切到城市夜景。定住城市名，英文可选，让观众读完整。" },
];

// 按节奏模板实际分幕。旧圆形时间线在城市名出现前还有一镜夜景过渡。
function roundMatchActs(slots: TimelineSlot[]) {
  const starts = [
    0,
    slots.findIndex(slot => slot.act === "第二幕" || slot.act === "入味"),
    slots.findIndex(slot => slot.act.startsWith("第三幕") || slot.act === "灯火"),
    slots.findIndex(slot => slot.textGroup === "closing" || slot.act === "落版"),
    slots.length,
  ];
  if (starts.some((start, i) => i > 0 && start <= starts[i - 1])) return [];

  const number = (value: number) => String(value).padStart(2, "0");
  return chapters.map((chapter, i) => {
    const first = starts[i] + 1;
    const last = starts[i + 1];
    return { ...chapter, range: first === last ? number(first) : `${number(first)}–${number(last)}` };
  });
}

function roundMatchSlots(slots: TimelineSlot[]) {
  return slots.map(slot => slot.tip.includes("弧字")
    ? { ...slot, tip: "保持圆心稳定，中央短句下方留出与白字有反差的背景。" }
    : slot);
}

// 换节奏只跟随系统生成的分幕。曾经写入旧圆形固定范围的项目也可修复。
export function roundMatchTimeline(slots: TimelineSlot[], project: ProjectData) {
  const plan = project.directorPlan;
  const matches = (defaults: typeof plan.acts) =>
    defaults.length === chapters.length && plan.acts.length === defaults.length &&
    defaults.every(({range, title, summary}, i) => {
      const act = plan.acts[i];
      return act.range === range && act.title === title && act.summary === summary;
    });
  const useDefaults = matches(roundMatchActs(project.slots)) || matches(roundMatchActs(buildTimelineSlots("round-match")));
  const acts = useDefaults ? roundMatchActs(slots) : plan.acts;
  return { slots: roundMatchSlots(slots), directorPlan: { ...plan, acts } };
}

export function roundMatchDefaults(theme: string, slots = buildTimelineSlots("36")): {
  slots: TimelineSlot[];
  directorPlan: ProjectData["directorPlan"];
  typography: Pick<ProjectData["typography"], "roundMatch" | "acts">;
} {
  return {
    slots: roundMatchSlots(slots),
    directorPlan: {
      logline: `从一轮暖色圆形打开${theme}，沿着生活里的圆走到入夜，最后在城市全景上落版。`,
      visualTone: "16∶9。中段把主圆放在画面中央，围绕同一个圆心切换圆器、食物、纹样、窗洞和灯火。红或琥珀色作视觉线索，允许圆的大小随景别变化。起尾使用真实地域地标和大景。留住各物件的实际结构与材质，静图不写字。圆形参考线只在审图时显示。",
      acts: roundMatchActs(slots),
      musicPrompts: [],
    },
    typography: {
      roundMatch: true,
      acts: { act3_a: "一轮光", act3_b: "一城烟火", act3_c: "灯火初上", closing: theme },
    },
  };
}

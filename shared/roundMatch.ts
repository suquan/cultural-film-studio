import type { ProjectData } from "./schema";

export const ROUND_MATCH_GUIDE = { cx: 960, cy: 540, radius: 300 };

export function roundMatchDefaults(theme: string): {
  directorPlan: ProjectData["directorPlan"];
  typography: Pick<ProjectData["typography"], "roundMatch" | "acts">;
} {
  return {
    directorPlan: {
      logline: `从一轮暖色圆形打开${theme}，沿着生活里的圆走到入夜，最后在城市全景上落版。`,
      visualTone: "16∶9。中段把主圆放在画面中央，围绕同一个圆心切换圆器、食物、纹样、窗洞和灯火。红或琥珀色作视觉线索，允许圆的大小随景别变化。起尾使用真实地域地标和大景。留住各物件的实际结构与材质，静图不写字。圆形参考线只在审图时显示。",
      acts: [
        { range: "01–02", title: "看见", summary: "用地标远景建立地点，再切到正对或俯拍的圆形物件。圆心逐渐收拢到画面中央。" },
        { range: "03–10", title: "入味", summary: "从土地和物产切入一餐。用果实、圆碗、容器等地方实物接镜，动作优先选水珠、热汽和手部细节。" },
        { range: "11–21", title: "灯火", summary: "短促快切。圆可来自民俗器物、建筑洞口、车轮、灯火或物件的反光。选能辨识这座城市的素材。" },
        { range: "22–23", title: "落版", summary: "从最后一个亮圆切到城市夜景。定住城市名，英文可选，让观众读完整。" },
      ],
      musicPrompts: [],
    },
    typography: {
      roundMatch: true,
      acts: { act3_a: "一轮光", act3_b: "一城烟火", act3_c: "灯火初上", closing: theme },
    },
  };
}

export function roundMatchStillInstructions(projectId: string, count: number): string {
  return `按 projects/${projectId}/project.json 里的圆形接镜模板、镜头用途和数量，补齐 ${count} 张 16∶9 无字图。以真实地标、物产或生活用品为内容，主体圆心大致落在画面中心，直径随景别调整。由实景大景开场、用有连续圆心的镜头换景、以城市夜景落版。用工作台的圆心参考图检查相邻镜头，字幕在工程里独立添加。`;
}

import type { PresetKey } from "./presetKeys";
import type { ProjectData, TimelineSlot } from "./schema";
import { ROUND_MATCH_GUIDE } from "./roundMatch";

export const VISUAL_STYLE_IDS = ["arc", "round-match", "thirds"] as const;
export type VisualStyleId = (typeof VISUAL_STYLE_IDS)[number];

type TypographyLayout = "original" | "center" | "left";
type GuideType = "arc" | "circle" | "thirds";

interface VisualStyle {
  id: VisualStyleId;
  label: string;
  description: string;
  guideName: string;
  guide: GuideType;
  typography: TypographyLayout;
  suggestedPreset: PresetKey;
  prompt: string;
  reviewItems: readonly string[];
}

export const VISUAL_STYLES: Record<VisualStyleId, VisualStyle> = {
  arc: {
    id: "arc", label: "横向宽弧", description: "以山脊、桌沿或器物远沿承接横跨下半幅的缓弧。",
    guideName: "弧线参考", guide: "arc", typography: "original", suggestedPreset: "36",
    prompt: "用真实物件或地形在下半幅形成自然的宽凸弧。中央顶点接近画面高度的一半，保留标题所需留白。保持器物、建筑和人物的正常形状。",
    reviewItems: ["每镜都能辨认形成宽弧的物件或地形。", "相邻镜头的弧顶和两肩能自然承接。", "重要主体与标题区都完整可读。"],
  },
  "round-match": {
    id: "round-match", label: "中央圆形接镜", description: "用日轮、圆器、孔洞等圆形物件接镜，景别可以变化。",
    guideName: "圆心参考", guide: "circle", typography: "center", suggestedPreset: "round-match",
    prompt: "用实体圆形或合理的光影在画面中央接镜。连续镜头保持视线落点相近，圆的大小随景别变化。大景和收尾可让位给地标及标题，不强求每镜有圆形。",
    reviewItems: ["需要接镜的相邻画面，主体圆心的位置接近。", "圆形的来源与材质一眼可辨，尺寸和开场、落版景别自然。", "叠加中央短句时仍能读清，结尾能读到城市名。"],
  },
  thirds: {
    id: "thirds", label: "三分构图叙事", description: "用三分线组织人物、地标和视线，为侧边标题留空间。",
    guideName: "三分线参考", guide: "thirds", typography: "left", suggestedPreset: "24",
    prompt: "重要人物或地标优先靠右侧三分交点，保留左侧可放标题的空间。通过朝向、前景和真实环境建立空间层次。地平线选择与景别相符的三分线，不强行改变物件形状。",
    reviewItems: ["主体与视线落点清楚，前后镜头的视线方向自然。", "关键人物、地标与环境关系读得出来。", "左侧文字和画面主体互不遮挡。"],
  },
};

export function isVisualStyleId(value: unknown): value is VisualStyleId {
  return VISUAL_STYLE_IDS.some((id) => id === value);
}

export function getVisualStyle(project: Pick<ProjectData, "styleId" | "canvas" | "typography">): VisualStyle {
  const id = project.styleId ?? (project.canvas.guide === "circle" || project.typography.roundMatch ? "round-match" : "arc");
  return VISUAL_STYLES[id];
}

type Point = readonly [number, number];

export interface GuideStroke {
  kind: "reference" | "title";
  points: Point[];
  closed?: boolean;
}

const line = (x1: number, y1: number, x2: number, y2: number, kind: GuideStroke["kind"] = "reference"): GuideStroke =>
  ({kind, points: [[x1,y1], [x2,y2]]});

export function getStyleGuide(project: ProjectData, slot?: TimelineSlot): GuideStroke[] {
  const style = getVisualStyle(project);
  if (style.guide === "thirds") {
    return [
      line(640,0,640,1080), line(1280,0,1280,1080), line(0,360,1920,360), line(0,720,1920,720),
      {kind:"title", points:[[132,454],[820,454],[820,650],[132,650]], closed:true},
    ];
  }
  if (style.guide === "circle") {
    const {cx,cy,radius} = ROUND_MATCH_GUIDE;
    if (slot?.textGroup === "closing") return [line(530,285,1390,285,"title"),line(530,485,1390,485,"title")];
    const points = Array.from({length: 120}, (_, i): Point => {
      const angle = 2 * Math.PI * i / 120;
      return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
    });
    return [
      {kind:"reference", points, closed:true},
      line(cx-23,cy,cx+23,cy), line(cx,cy-23,cx,cy+23),
      ...(slot?.textGroup && slot.textGroup !== "none" ? [
        line(560,466,1360,466,"title"),line(560,587,1360,587,"title")
      ] : []),
    ];
  }
  const {width,height,arcCx,arcApexY,arcRadius} = project.canvas;
  const points = Array.from({length:121}, (_, i): Point => {
    const x = width * i / 120;
    const y = arcApexY + arcRadius - Math.sqrt(Math.max(0, arcRadius ** 2 - (x - arcCx) ** 2));
    return [x / width * 1920, y / height * 1080];
  });
  const guides: GuideStroke[] = [{kind:"reference",points}];
  if (project.typography.shotTitles) {
    const index = slot ? project.slots.findIndex((item) => item.slotIndex === slot.slotIndex) : -1;
    const asset = index >= 0 ? project.assets.find((item) => item.id === project.order[index]) : undefined;
    const bilingual = project.typography.bilingual;
    const isSignature = bilingual && slot?.textGroup === "closing" && project.typography.signature;
    const center = bilingual ? (asset?.titlePosition === "left" && !isSignature ? 480 : 960) : 540;
    const half = bilingual && center === 480 ? 310 : 404;
    guides.push({
      kind:"title",
      points:[[center-half,225],[center+half,225],[center+half,bilingual ? 392 : 351],[center-half,bilingual ? 392 : 351]],
      closed:true,
    });
    return guides;
  }
  if (slot?.textGroup === "closing") {
    guides.push(line(540,340,1380,340,"title"), line(540,430,1380,430,"title"));
  } else if (slot?.textGroup && slot.textGroup !== "none") {
    guides.push(line(340,454,1580,454,"title"), line(340,562,1580,562,"title"));
  }
  return guides;
}

export function describeStillWork(project: ProjectData, count: number): string {
  const style = getVisualStyle(project);
  return `按 projects/${project.meta.id}/project.json 里的「${style.label}」分镜与槽位，补齐 ${count} 张无字静图。${style.prompt} 然后生成两套审图拼图，逐镜核对主体、构图参考和文字位置。`;
}

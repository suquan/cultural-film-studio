import type { ProjectData, TimelineSlot } from "./schema";
import { ROUND_MATCH_GUIDE } from "./roundMatch";

export const VISUAL_STYLE_IDS = ["arc", "round-match"] as const;
export type VisualStyleId = (typeof VISUAL_STYLE_IDS)[number];

export type TypographyLayout = "original" | "center";
type GuideType = "arc" | "circle";

interface VisualStyle {
  id: VisualStyleId;
  label: string;
  skillName: string;
  description: string;
  guideName: string;
  guide: GuideType;
  typography: TypographyLayout;
  prompt: string;
  reviewItems: readonly string[];
}

export const VISUAL_STYLES: Record<VisualStyleId, VisualStyle> = {
  arc: {
    id: "arc", skillName: "cultural-film", label: "横向宽弧", description: "以山脊、桌沿或器物远沿承接横跨下半幅的缓弧。",
    guideName: "弧线参考", guide: "arc", typography: "original",
    prompt: "用真实物件或地形在下半幅形成自然的宽凸弧。弧顶 x=50%、y=50%–54%，左右到边 y=68%–76%，上半幅留白，逐镜明确承弧物。保持器物、建筑和人物的正常形状。",
    reviewItems: ["每镜都能辨认形成宽弧的物件或地形。", "相邻镜头的弧顶和两肩能自然承接。", "重要主体与标题区都完整可读。"],
  },
  "round-match": {
    id: "round-match", skillName: "cultural-film-round-match", label: "中央圆形接镜", description: "用日轮、圆器、孔洞等圆形物件接镜，景别可以变化。",
    guideName: "圆心参考", guide: "circle", typography: "center",
    prompt: "用实体圆形或合理的光影在画面中央接镜。接镜圆心对照画面中心，直径随景别变化。写清上一镜的哪条边由下一镜什么物件接住。大景和收尾可让位给地标及标题，不强求每镜有圆形。",
    reviewItems: ["需要接镜的相邻画面，主体圆心的位置接近。", "圆形的来源与材质一眼可辨，尺寸和开场、落版景别自然。", "叠加中央短句时仍能读清，结尾能读到城市名。"],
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
  const guides: GuideStroke[] = [];
  const closing = slot?.textGroup === "closing";
  const hasText = slot?.textGroup && slot.textGroup !== "none";
  if (style.guide === "circle") {
    if (!closing) {
      const {cx,cy,radius} = ROUND_MATCH_GUIDE;
      const points = Array.from({length: 120}, (_, i): Point => {
        const angle = 2 * Math.PI * i / 120;
        return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
      });
      guides.push({kind:"reference", points, closed:true},
        line(cx-23,cy,cx+23,cy), line(cx,cy-23,cx,cy+23));
    }
  } else {
    const {width,height,arcCx,arcApexY,arcRadius} = project.canvas;
    const points = Array.from({length:121}, (_, i): Point => {
      const x = width * i / 120;
      const y = arcApexY + arcRadius - Math.sqrt(Math.max(0, arcRadius ** 2 - (x - arcCx) ** 2));
      return [x / width * 1920, y / height * 1080];
    });
    guides.push({kind:"reference",points});
  }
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
  if (style.typography === "center") {
    if (closing) guides.push(line(530,285,1390,285,"title"),line(530,485,1390,485,"title"));
    else if (hasText) guides.push(line(560,466,1360,466,"title"),line(560,587,1360,587,"title"));
  } else if (closing) {
    guides.push(line(540,340,1380,340,"title"), line(540,430,1380,430,"title"));
  } else if (hasText) {
    guides.push(line(340,454,1580,454,"title"), line(340,562,1580,562,"title"));
  }
  return guides;
}

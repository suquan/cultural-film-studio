import type { AssetItem, ProjectData } from "./schema";
import { getVisualStyle } from "./visualStyles";

export type AgentAction = "produce" | "revise" | "review";
export interface AgentContext {
  project: ProjectData;
  fileMtimes: Record<string, number>;
  studioRoot: string;
}

function describeTarget(project: ProjectData, asset: AssetItem) {
  const order = project.order.slice(0, project.slots.length);
  const positions = project.slots.flatMap((slot, i) => {
    if (order[i] !== asset.id) return [];
    const neighbors = order.slice(Math.max(i - 1, 0), i + 2).join(" → ");
    return [`第 ${slot.slotIndex} 槽（${(slot.durationFrames / project.canvas.fps).toFixed(2)} 秒，${neighbors}）`];
  });
  const shared = project.assets.filter(a => a.id !== asset.id && a.stillFile === asset.stillFile);
  const protect = shared.length
    ? "。与 " + shared.map(a => "#" + a.id).join("、") + " 共用文件，请给目标单独分配静图路径，保留原文件" : "";
  const video = asset.motion.videoFile
    ? "。成片优先播放 " + asset.motion.videoFile + "，请核对动效与新静图是否一致，保留原片并报告差异" : "";
  return `#${asset.id} ${asset.zhTitle} · ${asset.stillFile} · ${positions.join("、") || "备选素材"}${protect}${video}`;
}

// 三个入口共用同一个工程快照。剪辑槽位与素材 ID 分开描述，避免调序后改错图片。
export function buildAgentBrief({project, fileMtimes, studioRoot}: AgentContext, action: AgentAction) {
  const style = getVisualStyle(project);
  const {meta, audio, canvas, slots, assets, order} = project;
  const root = studioRoot.replace(/[\\/]$/, "");
  const skillDir = `${root}/skills/${style.skillName}`;
  const dir = `${root}/projects/${meta.id}`;
  const missing = assets.filter(a => !fileMtimes[a.stillFile]);
  const ids = new Set(assets.map(a => a.id));
  const vacant = slots.filter((_, i) => !ids.has(order[i]));
  const revisions = assets.filter(a => a.qcStatus === "redraw" || a.qcStatus === "replace");
  const kind = action !== "produce" ? action : !assets.length ? "create"
    : missing.length || vacant.length ? "fill" : "sync";
  const labels = {
    create: "生图", fill: "补图", sync: "配乐同步", revise: "重绘", review: "审图",
  };
  const lines = [
    `$${style.skillName} 请执行「${style.label}」${labels[kind]}任务（styleId=${style.id}）。`,
    `工作台根目录为「${root}」。先读最新的「${dir}/project.json」，按工作台的 getVisualStyle 规则核对风格。若已切换风格，请停止使用这条旧指令。`,
    `仅使用「${skillDir}/SKILL.md」和「${skillDir}/references/prompt-playbook.md」的风格规则。本机同名技能未加载或版本不同时直接读取这两个文件。`,
    `工程「${meta.title}」共 ${slots.length} 槽，${canvas.totalFrames} 帧，${canvas.fps} fps，配乐「${audio.masteredFile || audio.sourceFile || "未上传"}」。以磁盘 slots、order、typography 和用户最新意见为准，保留音轨、切点与审核记录。`,
    style.prompt,
  ];
  if (kind === "create") {
    lines.push(`为本地主题「${meta.theme}」完善导演方案与分镜，按实际 ${slots.length} 槽写入 directorPlan、assets 和 order，逐镜生成无字静图。已有素材先核对再复用。`);
  } else if (kind === "fill") {
    lines.push("只补仍缺失的静图和空槽。先核对磁盘，已存在的图片不覆盖。");
    for (const a of missing) lines.push("补图 " + describeTarget(project,a));
    if (vacant.length) lines.push(`待排槽位 ${vacant.map(s => s.slotIndex).join("、")}。先匹配已有分镜或备选素材，确需新增时才补分镜、图片和 order。`);
  } else if (kind === "revise") {
    lines.push("只处理以下仍标为 redraw 或 replace 的素材。重绘保留题材，换题材重新选材。相邻镜头仅供对照，按最新批注执行，保留其他文件。");
    for (const a of revisions) {
      lines.push(`${a.qcStatus === "redraw" ? "重绘" : "换题材"} ${describeTarget(project,a)}`,
        `  原分镜「${a.shotBrief}」 审片意见「${a.qcNote}」`);
    }
  } else {
    lines.push(kind === "review" ? "只审图，列出问题镜号、相邻切点和修改建议。不要生图、重绘或代替用户通过。"
      : "只复核最新配乐、鼓点、调序和排版的衔接，给出需要调整的槽位。保留现有图片，不启动生图或重绘。");
  }
  const draw = kind === "create" || kind === "fill" || kind === "revise";
  if (draw) {
    lines.push(`调用可用的图像生成工具实际生成 16∶9 无字静图，按 stillFile 保存到「${dir}/stills/」。回写 shotBrief 和完整 imagePrompt，仅新图或已修改图设 qcStatus=pending，保留用户批注。`);
  }
  lines.push("在工作台根目录执行并核对结果，缺项或失败要明确报告。",
    `npm run check-project -- --project ${meta.id}${draw ? " --fix-polarity" : ""}`,
    `npm run audit-sheets -- --project ${meta.id}`,
    `按 work/audit_report.json 的本轮清单打开 audit_blind_*.jpg 和 audit_${style.guide}_*.jpg，逐镜检查并连看切点。${style.reviewItems.join("")}`,
    "若完整拼图因其他镜头缺失而失败，说明缺项，可用 --partial 查看 work/partial/ 中的局部试镜，不能据此认定整片通过。",
    "分别报告技术检查、实际看图结果和用户待审项。不要自动改为 approved。");
  return {kind, label: labels[kind], text: lines.join("\n"), revisionCount: revisions.length,
    missingCount: missing.length, vacantCount: vacant.length};
}

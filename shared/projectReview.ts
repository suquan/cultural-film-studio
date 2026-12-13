import type { AssetItem, ProjectData, QcStatus, TimelineSlot } from "./schema";

interface SlotEntry {
  slot: TimelineSlot;
  assetId?: string;
  asset?: AssetItem;
}

interface UnapprovedEntry {
  assetId: string;
  status: QcStatus;
  slots: number[];
}

export function inspectProject(project: ProjectData): {
  entries: SlotEntry[];
  timelineIssues: string[];
  unapproved: UnapprovedEntry[];
} {
  const byId = new Map(project.assets.map(asset => [asset.id, asset]));
  const reviews = new Map<string, UnapprovedEntry>();
  const timelineIssues: string[] = [];
  if (!project.slots.length) timelineIssues.push("时间线没有镜头");
  if (!Number.isSafeInteger(project.canvas.totalFrames) || project.canvas.totalFrames <= 0) {
    timelineIssues.push("画布总帧数应是正整数");
  }
  if (!Number.isFinite(project.canvas.fps) || project.canvas.fps <= 0) {
    timelineIssues.push("画布帧率应大于零");
  }
  if (byId.size !== project.assets.length) timelineIssues.push("同一工程存在重复素材编号");
  let end = 0;
  const entries = project.slots.map((slot, index): SlotEntry => {
    const assetId = project.order[index];
    const asset = assetId ? byId.get(assetId) : undefined;
    const slotLabel = `第 ${index + 1} 镜`;
    if (slot.slotIndex !== index + 1) timelineIssues.push(`${slotLabel}的槽位编号应为 ${index + 1}`);
    if (slot.startFrame !== end) timelineIssues.push(`${slotLabel}从第 ${slot.startFrame} 帧开始，应从第 ${end} 帧接续`);
    end = slot.startFrame + slot.durationFrames;
    if (!asset) {
      timelineIssues.push(`${slotLabel}${assetId ? "引用不存在的素材 " + assetId : "未安排素材"}`);
    } else if (asset.qcStatus !== "approved") {
      const entry = reviews.get(asset.id) ?? {assetId: asset.id, status: asset.qcStatus, slots: []};
      entry.slots.push(index + 1);
      reviews.set(asset.id,entry);
    }
    return {slot, assetId, asset};
  });
  if (end !== project.canvas.totalFrames) timelineIssues.push(`时间线结束于第 ${end} 帧，画布总计 ${project.canvas.totalFrames} 帧`);
  return {entries,timelineIssues,unapproved:[...reviews.values()]};
}

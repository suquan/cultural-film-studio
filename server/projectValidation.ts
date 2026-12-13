import fs from "node:fs";
import path from "node:path";
import type { ProjectData } from "../shared/schema";
import { inspectProject } from "../shared/projectReview";

export function findMissingProjectFiles(project: ProjectData, projectDir: string, activeOnly = false): string[] {
  const refs = new Map<string, string>();
  const add = (file: string | null | undefined, label: string) => {
    if (file) refs.set(file,label);
  };
  const activeIds = new Set(project.order.slice(0,project.slots.length));
  for (const asset of project.assets) {
    if (activeOnly && !activeIds.has(asset.id)) continue;
    add(asset.stillFile,`镜头 #${asset.id} 静图`);
    add(asset.motion.videoFile,`镜头 #${asset.id} 动效`);
    if (!asset.stillFile) refs.set("",`镜头 #${asset.id} 静图路径为空`);
  }
  add(project.audio.masteredFile || project.audio.sourceFile,"配乐");
  if (project.exportWatermark.enabled) {
    add(project.exportWatermark.lightBgLogo,"亮底水印");
    add(project.exportWatermark.darkBgLogo,"暗底水印");
  }
  return [...refs.entries()].flatMap(([file,label]) => {
    if (!file) return [label];
    const absolute = path.resolve(projectDir,file);
    const rel = path.relative(projectDir,absolute);
    const outside = rel === ".." || rel.startsWith(".."+path.sep) || path.isAbsolute(rel);
    if (outside || !fs.statSync(absolute,{throwIfNoEntry:false})?.isFile()) return [`${label}缺失或不可用（${file}）`];
    return [];
  });
}

export function getFinalExportIssues(project: ProjectData, projectDir: string): string[] {
  const review = inspectProject(project);
  const issues = [...review.timelineIssues, ...findMissingProjectFiles(project,projectDir,true)];
  if (review.unapproved.length) {
    const labels = {pending:"待审",approved:"通过",redraw:"重绘",replace:"换题材"};
    const shots = review.unapproved.map(({assetId,status})=>`#${assetId} ${labels[status]}`);
    issues.push("在用镜头仍需过审："+shots.join("、"));
  }
  return issues;
}

/** 校对正式渲染所用的设置和素材版本，避免把渲染途中改过的工程登记为过审输出。 */
export function renderInputVersion(project: ProjectData, dir: string): string {
  const active = inspectProject(project).entries;
  const getFile = (file?: string | null) => {
    if (!file) return null;
    const stats = fs.statSync(path.join(dir,file),{throwIfNoEntry:false});
    return [file,stats?.size,stats?.mtimeMs];
  };
  return JSON.stringify({
    styleId: project.styleId,
    canvas: project.canvas,
    typography: project.typography,
    watermark: project.exportWatermark,
    assets: active.map(({slot,asset}) => {
      if (!asset) return {slot};
      const {qcNote,qcStatus,...visual} = asset;
      return [slot,visual,getFile(asset.stillFile),getFile(asset.motion.videoFile)];
    }),
    audio: getFile(project.audio.masteredFile || project.audio.sourceFile),
    logos: project.exportWatermark.enabled
      ? [getFile(project.exportWatermark.lightBgLogo),getFile(project.exportWatermark.darkBgLogo)] : [],
  });
}

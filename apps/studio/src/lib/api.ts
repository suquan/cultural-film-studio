import type { RenderMode } from "@shared/schema";
import type { VisualStyleId } from "@shared/visualStyles";
import type { PresetKey } from "@shared/presets";
import type { ProjectData } from "@shared/schema";

export interface ProjectSummary {
  id: string;
  title: string;
  theme: string;
  updatedAt: string;
  slotCount: number;
  assetCount: number;
  motionCount: number;
  durationSec: number;
}

export interface StudioAudit {
  styleId: VisualStyleId;
  skillName: string;
  generatedAt: string;
  sheets: string[];
}

export async function createAudit(projectId: string, expectedMtimeMs: number): Promise<StudioAudit> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/audit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({expectedMtimeMs}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "拼图生成失败");
  return data;
}

export interface ProjectDetailResponse {
  studioRoot: string;
  project: ProjectData;
  waveform: number[];
  fileMtimes: Record<string, number>;
  projectMtimeMs: number;
}

export interface DoctorStatus {
  ok: boolean;
  nodeVersion: string;
  ffmpeg: { ok: boolean; version: string };
  ffprobe: { ok: boolean; version: string };
  chrome: { ok: boolean; path: string };
}

export interface RenderStatus {
  jobId: string;
  projectId: string;
  status: "queued" | "bundling" | "rendering" | "auditing" | "done" | "error";
  progress: number;
  message: string;
  mp4File?: string;
  sizeBytes?: number;
  qcFrames?: NonNullable<ProjectData["lastRender"]>["qcFrames"];
  error?: string;
}

export interface ExternalWatchEvent {
  type: "connected" | "external-change";
  slug?: string;
  reason?: string;
  projectMtimeMs?: number;
  ts?: number;
}

export class SaveConflictError extends Error {
  public readonly isConflict = true;
  public readonly diskMtimeMs?: number;

  constructor(message: string, diskMtimeMs?: number) {
    super(message);
    this.name = "SaveConflictError";
    this.diskMtimeMs = diskMtimeMs;
  }
}

export function projectAssetUrl(
  projectId: string,
  relPath: string,
  mtimeMs?: number
): string {
  const clean = relPath.replace(/^\/+/, "");
  const base = `/projects/${encodeURIComponent(projectId)}/${clean}`;
  return mtimeMs ? `${base}?v=${mtimeMs}` : base;
}

export async function fetchDoctor(): Promise<DoctorStatus> {
  const res = await fetch("/api/system/doctor");
  return res.json();
}

export async function fetchProjects(): Promise<ProjectSummary[]> {
  const res = await fetch("/api/projects");
  const data = await res.json();
  return data.projects || [];
}

export async function createProject(payload: {
  id: string;
  title: string;
  theme: string;
  presetId: PresetKey;
  styleId?: VisualStyleId;
}): Promise<ProjectDetailResponse> {
  const res = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "创建项目失败");
  return data;
}

export async function fetchProjectDetail(id: string): Promise<ProjectDetailResponse> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "加载项目失败");
  return data;
}

export function subscribeProjectWatch(
  projectId: string,
  onEvent: (ev: ExternalWatchEvent) => void
): () => void {
  const url = `/api/projects/${encodeURIComponent(projectId)}/watch`;
  const es = new EventSource(url);
  es.onmessage = (msg) => {
    try {
      const parsed = JSON.parse(msg.data) as ExternalWatchEvent;
      onEvent(parsed);
    } catch {
      // ignore malformed SSE payload
    }
  };
  return () => es.close();
}

export async function saveProjectState(
  project: ProjectData,
  expectedMtimeMs?: number,
  force = false
): Promise<{ project: ProjectData; projectMtimeMs: number; fileMtimes: Record<string, number> }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (expectedMtimeMs && !force) {
    headers["x-expected-mtime"] = String(expectedMtimeMs);
  }
  const url = `/api/projects/${encodeURIComponent(project.meta.id)}${force ? "?force=1" : ""}`;
  const res = await fetch(url, {
    method: "PUT",
    headers,
    body: JSON.stringify(project),
  });
  const data = await res.json();
  if (res.status === 409) {
    throw new SaveConflictError(data.error || "磁盘工程已被外部更新", data.diskMtimeMs);
  }
  if (!res.ok) throw new Error(data.error || "保存 project.json 失败");
  return data;
}

export async function uploadStills(
  projectId: string,
  files: FileList | File[],
  replaceAssetId?: string
): Promise<ProjectDetailResponse & { uploadedCount: number }> {
  const fd = new FormData();
  Array.from(files).forEach((f) => fd.append("files", f));
  if (replaceAssetId) fd.append("assetId", replaceAssetId);
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/upload/still`, {
    method: "POST",
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "静图上传失败");
  return data;
}

export async function uploadAudio(
  projectId: string,
  file: File
): Promise<ProjectDetailResponse> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/upload/audio`, {
    method: "POST",
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "配乐上传失败");
  return data;
}

export async function autoAlignBeats(
  projectId: string,
  presetId: PresetKey,
  targetDurationSec?: number
): Promise<ProjectDetailResponse & { snappedCount: number; totalFrames: number }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/audio/auto-beats`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ presetId, targetDurationSec }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "自动对齐鼓点失败");
  return data;
}

export async function masterAudio(
  projectId: string
): Promise<ProjectDetailResponse & { lufs: number; truePeakDb: number }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/audio/master`, {
    method: "POST",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "音频母带化失败");
  return data;
}

export async function uploadWatermark(
  projectId: string,
  file: File,
  variant: "lightBg" | "darkBg"
): Promise<ProjectDetailResponse> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("variant", variant);
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/upload/watermark`, {
    method: "POST",
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "水印上传失败");
  return data;
}

export async function packMotionCandidates(
  projectId: string,
  openFolder = true
): Promise<{ dirPath: string; packedCount: number; files: Array<{ assetId: string; filename: string; tier: string }> }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/motion/pack`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ openFolder }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "打包中文首帧图失败");
  return data;
}

export async function scanDownloadsForMotion(
  projectId: string,
  hours = 72
): Promise<
  ProjectDetailResponse & {
    scannedCount: number;
    matched: Array<{ filename: string; assetId: string; rmse: number; rawFrames: number; extendedClosing: boolean }>;
  }
> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/motion/scan-downloads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hours }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "扫描 Downloads 自动收片失败");
  return data;
}

export async function openProjectFolder(
  projectId: string,
  sub: "" | "flow_candidates" | "out" | "stills" | "videos" | "audio" = ""
): Promise<{ opened: string }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/open-folder`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sub }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "打开本地文件夹失败");
  return data;
}

export async function ingestMotionClips(
  projectId: string,
  files: FileList | File[],
  explicitAssetId?: string
): Promise<
  ProjectDetailResponse & {
    matched: Array<{ filename: string; assetId: string; rmse: number; rawFrames: number; extendedClosing: boolean }>;
  }
> {
  const fd = new FormData();
  Array.from(files).forEach((f) => fd.append("files", f));
  if (explicitAssetId) fd.append("assetId", explicitAssetId);
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/motion/ingest`, {
    method: "POST",
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "视频收片解锁失败");
  return data;
}

export async function startRender(projectId: string, mode: RenderMode = "preview"): Promise<RenderStatus> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/render`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({mode}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "启动渲染失败");
  return data;
}

export function subscribeRenderStream(
  projectId: string,
  jobId: string,
  onUpdate: (state: RenderStatus) => void
): () => void {
  const url = `/api/projects/${encodeURIComponent(projectId)}/render/${encodeURIComponent(jobId)}/stream`;
  const es = new EventSource(url);
  es.onmessage = (ev) => {
    try {
      const state = JSON.parse(ev.data) as RenderStatus;
      onUpdate(state);
      if (state.status === "done" || state.status === "error") es.close();
    } catch {
      // ignore
    }
  };
  es.onerror = () => es.close();
  return () => es.close();
}

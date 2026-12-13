import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ProjectSchema, type ArcFilmInputProps, type ProjectData, type RenderMode } from "../shared/schema";
import { getFinalExportIssues, renderInputVersion } from "./projectValidation";
import { extractRenderedThreeFrameAudit } from "./media";
import { ENGINE_ENTRY, detectChromeExecutable, getProjectDir, getProjectJsonPath } from "./paths";

export interface RenderJobState {
  jobId: string;
  projectId: string;
  mode: RenderMode;
  status: "queued" | "bundling" | "rendering" | "auditing" | "done" | "error";
  progress: number;
  message: string;
  mp4File?: string;
  sizeBytes?: number;
  qcFrames?: NonNullable<ProjectData["lastRender"]>["qcFrames"];
  error?: string;
}

const jobs = new Map<string, RenderJobState>();
const emitters = new Map<string, EventEmitter>();
let cachedServeUrl: string | null = null;

export function getRenderJob(jobId: string): RenderJobState | undefined {
  return jobs.get(jobId);
}

export function getRenderEmitter(jobId: string): EventEmitter | undefined {
  return emitters.get(jobId);
}

function updateJob(jobId: string, patch: Partial<RenderJobState>): RenderJobState {
  const prev = jobs.get(jobId)!;
  const next = { ...prev, ...patch };
  jobs.set(jobId, next);
  emitters.get(jobId)?.emit("update", next);
  return next;
}

export class RenderRejectedError extends Error {}

export function startProjectRenderJob(
  projectId: string,
  project: ProjectData,
  serverOrigin: string,
  mode: RenderMode = "preview"
): RenderJobState {
  const projectDir = getProjectDir(projectId);
  if (mode === "final") {
    const issues = getFinalExportIssues(project,projectDir);
    if (issues.length) throw new RenderRejectedError(issues.join("；"));
  }
  if ([...jobs.values()].some(job => job.projectId === projectId && job.status !== "done" && job.status !== "error")) {
    throw new RenderRejectedError("该工程已有渲染正在运行");
  }
  const version = mode === "final" ? renderInputVersion(project,projectDir) : undefined;
  const jobId = `render_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const initial: RenderJobState = {
    jobId,
    projectId,
    mode,
    status: "queued",
    progress: 2,
    message: "初始化 Remotion 渲染管线...",
  };
  jobs.set(jobId, initial);
  emitters.set(jobId, new EventEmitter());

  void runRenderPipeline(jobId, projectId, project, serverOrigin, mode, version);
  return initial;
}

async function runRenderPipeline(
  jobId: string,
  projectId: string,
  project: ProjectData,
  serverOrigin: string,
  mode: RenderMode,
  version?: string
): Promise<void> {
  let intermediate: string | undefined;
  let metadataTemp: string | undefined;
  try {
    const projectDir = getProjectDir(projectId);
    const outDir = path.join(projectDir, "out");
    fs.mkdirSync(outDir, { recursive: true });
    const suffix = mode === "final" ? "master" : "preview";
    const mp4Rel = `out/${projectId}_${suffix}.mp4`;
    const mp4Abs = path.join(projectDir, mp4Rel);
    intermediate = path.join(outDir, `.${jobId}.mp4`);

    if (!cachedServeUrl) {
      updateJob(jobId, {
        status: "bundling",
        progress: 8,
        message: "首次打包通用 Remotion 渲染引擎（后续渲染复用缓存）...",
      });
      cachedServeUrl = await bundle({
        entryPoint: ENGINE_ENTRY,
        onProgress: (p) => {
          updateJob(jobId, {
            progress: Math.round(8 + p * 0.14),
            message: `打包 Remotion 引擎 (${Math.round(p)}%)...`,
          });
        },
      });
    }

    // Guard exportWatermark against missing/un-uploaded files so Remotion never 404s or falls back to any default logo
    const safeLightLogo =
      project.exportWatermark.lightBgLogo &&
      fs.existsSync(path.join(projectDir, project.exportWatermark.lightBgLogo))
        ? project.exportWatermark.lightBgLogo
        : "";
    const safeDarkLogo =
      project.exportWatermark.darkBgLogo &&
      fs.existsSync(path.join(projectDir, project.exportWatermark.darkBgLogo))
        ? project.exportWatermark.darkBgLogo
        : "";
    const renderProject: ProjectData = {
      ...project,
      exportWatermark: {
        ...project.exportWatermark,
        lightBgLogo: safeLightLogo,
        darkBgLogo: safeDarkLogo,
      },
    };

    const inputProps: ArcFilmInputProps = {
      project: renderProject,
      assetBaseUrl: `${serverOrigin}/projects/${projectId}`,
      fontUrl: `${serverOrigin}/shared-assets/fonts/Newsreader-Variable.ttf`,
    };

    const browserExecutable = detectChromeExecutable();

    updateJob(jobId, {
      status: "rendering",
      progress: 24,
      message: "正在解析动态工程元数据...",
    });

    const composition = await selectComposition({
      serveUrl: cachedServeUrl,
      id: "ArcFilm",
      inputProps: inputProps as unknown as Record<string, unknown>,
      browserExecutable,
    });

    await renderMedia({
      composition,
      serveUrl: cachedServeUrl,
      codec: "h264",
      crf: 16,
      pixelFormat: "yuv420p",
      outputLocation: intermediate,
      inputProps: inputProps as unknown as Record<string, unknown>,
      browserExecutable,
      onProgress: ({ progress, renderedFrames }) => {
        const pct = Math.min(90, Math.round(25 + progress * 65));
        updateJob(jobId, {
          status: "rendering",
          progress: pct,
          message: `正在渲染 1080p24 成片 (${renderedFrames} / ${project.canvas.totalFrames} 帧)...`,
        });
      },
    });

    updateJob(jobId, {
      status: "auditing",
      progress: 93,
      message: "正在抽取全部动态镜「起 / 中 / 尾」三帧叠字防撞核验表...",
    });

    const qcFrames = await extractRenderedThreeFrameAudit(intermediate, project, projectDir, mode);
    const stat = fs.statSync(intermediate);
    const jsonPath = getProjectJsonPath(projectId);
    // 只更新最新工程的导出记录，保留渲染期间的编辑。
    const latest = ProjectSchema.parse(JSON.parse(fs.readFileSync(jsonPath,"utf8")));
    if (mode === "final") {
      const issues = getFinalExportIssues(latest,projectDir);
      if (issues.length) throw new RenderRejectedError(issues.join("；"));
      if (renderInputVersion(latest,projectDir) !== version) {
        throw new RenderRejectedError("正式渲染期间工程或素材已变更，请核对后重新导出");
      }
    }
    const renderedAt = new Date().toISOString();
    const updatedProject: ProjectData = {
      ...latest,
      meta: { ...latest.meta, updatedAt: renderedAt },
      lastRender: {
        mp4File: mp4Rel,
        mode,
        renderedAt,
        sizeBytes: stat.size,
        qcFrames,
      },
    };
    metadataTemp = `${jsonPath}.${jobId}.tmp`;
    fs.writeFileSync(metadataTemp, JSON.stringify(updatedProject,null,2), "utf8");
    fs.renameSync(intermediate,mp4Abs);
    intermediate = undefined;
    fs.renameSync(metadataTemp,jsonPath);
    metadataTemp = undefined;

    updateJob(jobId, {
      status: "done",
      progress: 100,
      message: `渲染完成！${(stat.size / (1024 * 1024)).toFixed(1)} MB · 已生成 ${qcFrames.length} 镜三帧防撞核验表`,
      mp4File: mp4Rel,
      sizeBytes: stat.size,
      qcFrames,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateJob(jobId, {
      status: "error",
      message: `渲染失败：${msg}`,
      error: msg,
    });
  } finally {
    if (intermediate) fs.rmSync(intermediate,{force:true});
    if (metadataTemp) fs.rmSync(metadataTemp,{force:true});
  }
}

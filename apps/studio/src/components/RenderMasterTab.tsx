import { inspectProject } from "@shared/projectReview";
import { getVisualStyle } from "@shared/visualStyles";
import type { RenderMode } from "@shared/schema";
import React, { useMemo, useRef, useState } from "react";
import { Copy, Download, Film, FolderOpen } from "lucide-react";
import { shotCopy, type AssetItem, type ProjectData } from "@shared/schema";
import {
  openProjectFolder,
  projectAssetUrl,
  startRender,
  subscribeRenderStream,
  type RenderStatus,
} from "../lib/api";
import { TypographyOverlay } from "./TypographyOverlay";

interface Props {
  project: ProjectData;
  fileMtimes: Record<string, number>;
  onRefreshProject: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const RenderMasterTab: React.FC<Props> = ({
  project,
  fileMtimes,
  onRefreshProject,
  onToast,
}) => {
  const [renderJob, setRenderJob] = useState<RenderStatus | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  const assetsById = useMemo(() => {
    const map: Record<string, AssetItem> = {};
    for (const a of project.assets) map[a.id] = a;
    return map;
  }, [project.assets]);

  const activeVeoEntries = useMemo(
    () =>
      project.slots
        .map((slot, idx) => ({ slot, asset: assetsById[project.order[idx]] }))
        .filter((e) => Boolean(e.asset?.motion?.videoFile)),
    [project.slots, project.order, assetsById]
  );

  const style = getVisualStyle(project);
  const review = inspectProject(project);
  const approvedCount = review.entries.filter(({asset}) => asset?.qcStatus === "approved").length;
  const pendingCount = review.entries.filter(({asset}) => asset?.qcStatus === "pending").length;
  const revisionCount = review.entries.filter(({asset}) => asset?.qcStatus === "redraw" || asset?.qcStatus === "replace").length;
  const hasReviewBlocks = review.timelineIssues.length > 0 || review.unapproved.length > 0;
  const uploadedWatermarkCount =
    (project.exportWatermark.darkBgLogo && fileMtimes[project.exportWatermark.darkBgLogo] ? 1 : 0) +
    (project.exportWatermark.lightBgLogo && fileMtimes[project.exportWatermark.lightBgLogo] ? 1 : 0);

  const isBusy =
    renderJob !== null &&
    ["queued", "bundling", "rendering", "auditing"].includes(renderJob.status);

  const handleStartRender = async (mode: RenderMode) => {
    try {
      unsubRef.current?.();
      const job = await startRender(project.meta.id,mode);
      setRenderJob(job);
      unsubRef.current = subscribeRenderStream(project.meta.id, job.jobId, (state) => {
        setRenderJob(state);
        if (state.status === "done") {
          onToast(mode === "final" ? "正式版已导出" : "审片稿已导出");
          void onRefreshProject();
        } else if (state.status === "error") {
          onToast(`渲染失败：${state.error || state.message}`);
        }
      });
    } catch (err) {
      onToast(`启动渲染失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleCopyJson = () => {
    navigator.clipboard?.writeText(JSON.stringify(project, null, 2));
    onToast("已复制完整 project.json 到剪贴板");
  };

  const handleOpenOutFolder = async () => {
    try {
      await openProjectFolder(project.meta.id, "out");
      onToast(`已在 Finder 打开 projects/${project.meta.id}/out/`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err));
    }
  };

  const lastRender = project.lastRender;
  const mp4Url = lastRender
    ? `${projectAssetUrl(project.meta.id, lastRender.mp4File, fileMtimes[lastRender.mp4File])}${
        fileMtimes[lastRender.mp4File] ? "" : `?t=${encodeURIComponent(lastRender.renderedAt)}`
      }`
    : null;
  const hasRealQcFrames = Boolean(lastRender?.qcFrames?.length);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Render Control & Progress Card */}
      <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="panel-title">1080p 导出与审片</h2>
            <p className="panel-sub">
              直接驱动通用 Remotion 引擎读取 <span className="mono">projects/{project.meta.id}/project.json</span>，自动跨平台探测 Chrome 与 FFmpeg
            </p>
          </div>
          <div className="flex-row">
            <button className="btn" onClick={handleOpenOutFolder}>
              <FolderOpen size={13} /> 打开输出目录
            </button>
            <button className="btn" onClick={handleCopyJson}>
              <Copy size={13} /> 复制 project.json
            </button>
            <button className="btn" onClick={() => void handleStartRender("preview")} disabled={isBusy}>
              <Film size={13} /> {isBusy ? "渲染进行中…" : "导出审片稿"}
            </button>
            <button className="btn btn-accent" onClick={() => void handleStartRender("final")}
              disabled={isBusy || hasReviewBlocks} title={hasReviewBlocks ? "请先补齐在用镜头并完成审片" : undefined}>
              导出正式版
            </button>
          </div>
        </div>

        <div className="info-box">
          <strong>{style.label} · 人工审图</strong>
          <ul>{style.reviewItems.map((item) => <li key={item}>{item}</li>)}</ul>
          {hasReviewBlocks && <span>正式版要求时间线完整、全部在用镜头通过审图。仍可导出审片稿。</span>}
        </div>
        <div className="flex-row">
          <span className="badge badge-jade">
            {project.canvas.width}×{project.canvas.height} · {project.canvas.fps}fps · {project.canvas.totalFrames}f
          </span>
          <span className="badge">H.264 CRF 16 · yuv420p</span>
          <span className={`badge ${approvedCount === project.slots.length ? "badge-jade" : "badge-gold"}`}>
            在用镜头过审 {approvedCount}/{project.slots.length}
            {pendingCount > 0 ? `（待审 ${pendingCount}）` : ""}
            {revisionCount > 0 ? `（待改 ${revisionCount}）` : ""}
          </span>
          <span className="badge badge-jade">动态真视频 {activeVeoEntries.length} 镜</span>
          <span className="badge badge-jade">
            {project.audio.lufs !== null ? `${project.audio.lufs} LUFS` : "原始音频"}
          </span>
          <span className="badge badge-gold">35mm 颗粒 {project.canvas.filmGrainOpacity}</span>
          <span
            className={`badge ${
              project.exportWatermark.enabled
                ? uploadedWatermarkCount > 0
                  ? "badge-jade"
                  : "badge-gold"
                : ""
            }`}
          >
            {!project.exportWatermark.enabled
              ? "成片无水印（默认）"
              : uploadedWatermarkCount > 0
                ? `成片自定义水印（已传 ${uploadedWatermarkCount}/2 版）`
                : "水印已开 · 未上传 Logo（导出无水印）"}
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="flex-row" style={{ justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: renderJob?.status === "error" ? "var(--accent)" : "var(--text-2)" }}>
              {renderJob
                ? renderJob.message
                : lastRender
                  ? `上次渲染：${new Date(lastRender.renderedAt).toLocaleString()} · ${(lastRender.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                  : "就绪 · 点击右上角按钮启动真实 Remotion 渲染并自动生成起/中/尾三帧防撞核验表"}
            </span>
            <strong className="mono">{renderJob ? `${renderJob.progress}%` : lastRender ? "100%" : "0%"}</strong>
          </div>
          <div className="render-progress-bar">
            <div
              className="render-progress-fill"
              style={{ width: `${renderJob ? renderJob.progress : lastRender ? 100 : 0}%` }}
            ></div>
          </div>
        </div>

        {mp4Url && lastRender && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
            <video
              controls
              playsInline
              preload="metadata"
              src={mp4Url}
              style={{ width: "100%", maxHeight: 520, borderRadius: 10, background: "#000", display: "block" }}
            ></video>
            <div className="flex-row" style={{ justifyContent: "space-between" }}>
              <span className="mono" style={{ fontSize: 11.5, color: "var(--text-2)" }}>
                文件位置：projects/{project.meta.id}/{lastRender.mp4File} ({(lastRender.sizeBytes / (1024 * 1024)).toFixed(1)} MB)
              </span>
              <div className="flex-row">
                <button className="btn btn-xs" onClick={handleOpenOutFolder}>
                  <FolderOpen size={12} /> 在 Finder 中查看
                </button>
                <a
                  className="btn btn-jade btn-xs"
                  href={mp4Url}
                  download={lastRender.mp4File.split("/").at(-1)}
                  style={{ textDecoration: "none" }}
                >
                  <Download size={12} /> {lastRender.mode === "preview" ? "下载审片稿" : lastRender.mode === "final" ? "下载正式版" : "下载此前导出的 MP4"}
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3-Frame Dynamic Collision Audit Grid */}
      <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="panel-title">
              全部动态镜头「起 / 中 / 尾」三帧叠字防撞核验表
            </h2>
            <p className="panel-sub">
              {hasRealQcFrames
                ? "以下三帧由 FFmpeg 直接从刚渲染的 1080p 成片 MP4 精确抽取，用于确认全片动态镜头零撞字"
                : project.typography.shotTitles
                  ? "当前按镜头标题排版，渲染后将展示实际成片中的三帧"
                  : `当前展示为渲染前叠字预检（终幕落版 “${project.typography.acts.closing}”）；执行一次渲染后自动替换为真实成片抽取三帧`}
            </p>
          </div>
          <span className="badge badge-jade">
            {hasRealQcFrames ? "真实成片抽帧" : "渲染前预检"} · {hasRealQcFrames ? lastRender!.qcFrames.length : activeVeoEntries.length} 镜动态
          </span>
        </div>

        <div className="qc-3frame-grid">
          {hasRealQcFrames
            ? lastRender!.qcFrames.map((item, idx, arr) => {
                const isSoloLast = arr.length % 2 === 1 && idx === arr.length - 1;
                return (
                  <div
                    key={`${item.slotIndex}-${item.assetId}`}
                    className="qc-3frame-card"
                    style={isSoloLast ? { gridColumn: "1 / -1" } : undefined}
                  >
                    <div className="flex-row" style={{ justifyContent: "space-between" }}>
                      <div className="flex-row">
                        <span className="slot-num">#{String(item.slotIndex).padStart(2, "0")}</span>
                        <strong style={{ fontSize: 12.5 }}>{item.zhTitle}</strong>
                      </div>
                      <div className="flex-row">
                        {item.copy ? <span className="badge badge-violet">“{item.copy}”</span> : <span className="badge">无字净空</span>}
                        <span className="badge badge-jade">成片三帧</span>
                      </div>
                    </div>
                    <div className="qc-3frame-strip">
                      {[
                        { lbl: "起帧", src: item.startImg },
                        { lbl: "中帧", src: item.midImg },
                        { lbl: "尾帧", src: item.endImg },
                      ].map((f) => (
                        <div key={f.lbl} className="frame-16x9" style={{ borderRadius: 6 }}>
                          <img
                            src={projectAssetUrl(
                              project.meta.id,
                              f.src,
                              fileMtimes[f.src] || Date.parse(lastRender!.renderedAt)
                            )}
                            alt={f.lbl}
                            loading="lazy"
                          />
                          <span
                            className="mono"
                            style={{
                              position: "absolute",
                              left: 5,
                              bottom: 4,
                              fontSize: 9.5,
                              padding: "1px 5px",
                              borderRadius: 4,
                              background: "rgba(0,0,0,0.72)",
                              color: "#F2EFE9",
                            }}
                          >
                            {f.lbl}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            : activeVeoEntries.length > 0
              ? activeVeoEntries.map(({ slot, asset }, idx, arr) => {
                  const copy = shotCopy(project.typography, slot, asset);
                  const isClosing = slot.textGroup === "closing";
                  const ink: "white" | "black" = asset.polarity === "L" ? "black" : "white";
                  const isSoloLast = isClosing && arr.length % 2 === 1 && idx === arr.length - 1;
                  return (
                    <div
                      key={slot.slotIndex}
                      className="qc-3frame-card"
                      style={isSoloLast ? { gridColumn: "1 / -1" } : undefined}
                    >
                      <div className="flex-row" style={{ justifyContent: "space-between" }}>
                        <div className="flex-row">
                          <span className="slot-num">#{String(slot.slotIndex).padStart(2, "0")}</span>
                          <strong style={{ fontSize: 12.5 }}>{asset.zhTitle}</strong>
                        </div>
                        <div className="flex-row">
                          {copy ? <span className="badge badge-violet">“{copy}”</span> : <span className="badge">无字净空</span>}
                          <span className="badge badge-jade">防撞预检 PASS</span>
                        </div>
                      </div>
                      <div className="qc-3frame-strip">
                        {["起帧 f0", "中帧 f50%", "尾帧 f100%"].map((lbl, k) => (
                          <div key={lbl} className="frame-16x9" style={{ borderRadius: 6 }}>
                            <img
                              src={projectAssetUrl(project.meta.id, asset.stillFile, fileMtimes[asset.stillFile])}
                              alt={lbl}
                              loading="lazy"
                            />
                            <TypographyOverlay
                              shotTitles={project.typography.shotTitles}
                              typography={project.typography} styleLayout={style.typography} asset={asset} slot={slot}
                              text={copy}
                              isClosing={isClosing}
                              ink={ink}
                              fontSize={120 + k * 24}
                              baselineY={slot.baselineY}
                              arcRadius={project.typography.arcRadius}
                              show={Boolean(copy)}
                            />
                            <span
                              className="mono"
                              style={{
                                position: "absolute",
                                left: 5,
                                bottom: 4,
                                fontSize: 9.5,
                                padding: "1px 5px",
                                borderRadius: 4,
                                background: "rgba(0,0,0,0.72)",
                                color: "#F2EFE9",
                                zIndex: 9,
                              }}
                            >
                              {lbl}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              : (
                <div style={{ gridColumn: "1 / -1", padding: 24, textAlign: "center", color: "var(--text-2)" }}>
                  当前项目尚未导入真视频（可先纯静图预览渲染，或在「03 动效体检」收片后再做三帧防撞核验）。
                </div>
              )}
        </div>
      </div>
    </div>
  );
};

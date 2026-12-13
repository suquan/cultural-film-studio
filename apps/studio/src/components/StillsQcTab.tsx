import React, { useMemo, useRef, useState } from "react";
import { CheckCheck, ChevronLeft, ChevronRight, Compass, Copy, Eye, Play, Type, Upload, X } from "lucide-react";
import { buildMasterArcSvgPath, shotCopy, type AssetItem, type ProjectData, type QcStatus } from "@shared/schema";
import { projectAssetUrl, uploadStills, type ProjectDetailResponse } from "../lib/api";
import { TypographyOverlay } from "./TypographyOverlay";
import { ROUND_MATCH_GUIDE, roundMatchStillInstructions } from "@shared/roundMatch";

interface Props {
  project: ProjectData;
  fileMtimes: Record<string, number>;
  onAuditionSlot?: (slotIdx: number) => void;
  onUpdateAsset: (id: string, patch: Partial<AssetItem>) => void;
  onUpdateProject: (updater: (p: ProjectData) => ProjectData) => void;
  onReplaceDetail: (detail: ProjectDetailResponse) => void;
  onToast: (msg: string) => void;
}

const QC_LABELS: Record<QcStatus, string> = {
  pending: "待审",
  approved: "通过",
  redraw: "重绘",
  replace: "换题材",
};

export const StillsQcTab: React.FC<Props> = ({
  project,
  fileMtimes,
  onAuditionSlot,
  onUpdateAsset,
  onUpdateProject,
  onReplaceDetail,
  onToast,
}) => {
  const [showArc, setShowArc] = useState(!project.typography.shotTitles);
  const [showSafe, setShowSafe] = useState(false);
  const [showCopyPreview, setShowCopyPreview] = useState(true);
  const [polFilter, setPolFilter] = useState<"ALL" | "L" | "D">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | QcStatus>("ALL");
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const circleGuide = project.canvas.guide === "circle";
  const fps = project.canvas.fps || 24;
  const arcPath = useMemo(
    () =>
      buildMasterArcSvgPath(
        project.canvas.arcCx,
        project.canvas.arcApexY,
        project.canvas.arcRadius,
        project.canvas.width
      ),
    [project.canvas]
  );

  // Map each asset ID to its currently assigned timeline slot & index
  const slotInfoByAssetId = useMemo(() => {
    const map: Record<string, { slot: (typeof project.slots)[number]; idx: number }> = {};
    project.slots.forEach((slot, idx) => {
      const aid = project.order[idx];
      if (aid) map[aid] = { slot, idx };
    });
    return map;
  }, [project.slots, project.order]);

  const altMetrics = useMemo(() => {
    const byId = Object.fromEntries(project.assets.map((a) => [a.id, a]));
    const active = project.order.slice(0, project.slots.length);
    let alt = 0;
    const totalPairs = Math.max(0, active.length - 1);
    for (let i = 1; i < active.length; i++) {
      const prev = byId[active[i - 1]]?.polarity;
      const cur = byId[active[i]]?.polarity;
      if (prev && cur && prev !== cur) alt++;
    }
    return { alt, totalPairs };
  }, [project.assets, project.order, project.slots.length]);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, redraw: 0, replace: 0, missingFiles: 0 };
    for (const a of project.assets) {
      c[a.qcStatus] = (c[a.qcStatus] || 0) + 1;
      if (!fileMtimes[a.stillFile]) c.missingFiles++;
    }
    return c;
  }, [project.assets, fileMtimes]);

  const copyGenerateMissingPrompt = () => {
    const missing = project.assets.filter((a) => !fileMtimes[a.stillFile]);
    if (circleGuide) {
      navigator.clipboard?.writeText(roundMatchStillInstructions(project.meta.id, missing.length));
      onToast("已复制圆形接镜的补图说明");
      return;
    }
    const txt = [
      `当前项目 \`projects/${project.meta.id}/project.json\` 已写好分镜与配乐（\`${project.audio.masteredFile || project.audio.sourceFile}\`），但 \`stills/\` 目录还有 **${missing.length} 张静图尚未生成**（${missing.slice(0, 8).map((m) => `#${m.id}`).join("、")}${missing.length > 8 ? " 等" : ""}）。`,
      `请立刻按 \`skills/cultural-film/SKILL.md\` 的宽凸半圆英文骨架（顶点 y=50%–54%，边缘 y=68%–76%，上半幅净空）批量生成全部 16:9 静图到 \`projects/${project.meta.id}/stills/\`，然后运行：`,
      `\`npm run check-project -- --project ${project.meta.id} --fix-polarity && npm run audit-sheets -- --project ${project.meta.id}\``,
      `并亲自打开 \`work/audit_arc_01..03.jpg\` 把破圆/不贴黄弧的镜头重绘过关后通知我审图！`,
    ].join("\n");
    navigator.clipboard?.writeText(txt);
    onToast(`已复制「让 AI 立即生成 ${missing.length} 张静图」指令，粘贴发给 Codex / Claude Code 即可！`);
  };

  const filtered = project.assets.filter((a) => {
    if (polFilter !== "ALL" && a.polarity !== polFilter) return false;
    if (statusFilter !== "ALL" && a.qcStatus !== statusFilter) return false;
    return true;
  });

  const inspectedIdx = filtered.findIndex((a) => a.id === inspectId);
  const inspected = inspectedIdx >= 0 ? filtered[inspectedIdx] : project.assets.find((a) => a.id === inspectId) || null;

  const getSlotTextMeta = (asset: AssetItem) => {
    const info = slotInfoByAssetId[asset.id];
    const slot = info?.slot;
    const slotArrIdx = info?.idx;
    const copy = shotCopy(project.typography, slot, asset);
    if (!slot || project.typography.shotTitles || slot.textGroup === "none") {
      return { slot, slotArrIdx, copy, isClosing: false, fontSize: 120 };
    }
    const typo = project.typography;
    const midFrame = slot.startFrame + Math.floor(slot.durationFrames / 2);
    const rampP = Math.min(
      1,
      Math.max(0, (midFrame - typo.startFrame) / Math.max(1, typo.endFrame - typo.startFrame))
    );
    const fontSize = typo.startPx + rampP * (typo.endPx - typo.startPx);
    return {
      slot,
      slotArrIdx,
      copy,
      isClosing: slot.textGroup === "closing",
      fontSize,
    };
  };

  const handleUploadFiles = async (files: FileList | null, replaceId?: string) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const res = await uploadStills(project.meta.id, files, replaceId);
      onReplaceDetail(res);
      onToast(
        replaceId
          ? `已替换素材 #${replaceId} 并自动刷新缓存与明暗极性`
          : `已批量导入 ${res.uploadedCount} 张静图并自动检测明暗极性`
      );
    } catch (err) {
      onToast(`上传失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setUploading(false);
    }
  };

  const handleApproveAllPending = () => {
    const targetCount = counts.pending;
    if (!targetCount) {
      onToast("当前没有待审镜头");
      return;
    }
    onUpdateProject((p) => ({
      ...p,
      assets: p.assets.map((a) => (a.qcStatus === "pending" ? { ...a, qcStatus: "approved" } : a)),
    }));
    onToast(`已将 ${targetCount} 张待审静图一键标记为「通过」`);
  };

  const exportRevisionList = () => {
    const revs = project.assets.filter((a) => a.qcStatus === "redraw" || a.qcStatus === "replace");
    const pendings = project.assets.filter((a) => a.qcStatus === "pending");

    if (!revs.length) {
      if (pendings.length > 0) {
        onToast(`当前无「重绘/换题材」项，还有 ${pendings.length} 张「待审」静图尚未拍板`);
      } else {
        onToast(`当前 ${project.assets.length}/${project.assets.length} 静图全部通过！可推进第 03 步动效体检`);
      }
      return;
    }

    const lines = [
      `# 静图审片修改清单 · ${project.meta.title} (\`projects/${project.meta.id}/project.json\`)`,
      `共需处理 **${revs.length}** 镜（重绘 ${counts.redraw} / 换题材 ${counts.replace}，已通过 ${counts.approved}/${project.assets.length}）：`,
      "",
      ...revs.map((r) => {
        const slot = slotInfoByAssetId[r.id]?.slot;
        const tag = r.qcStatus === "redraw" ? "重绘" : "换题材";
        const slotText = slot ? `槽#${String(slot.slotIndex).padStart(2, "0")} (${(slot.durationFrames / fps).toFixed(2)}s)` : "未排入槽位";
        const notePart = r.qcNote ? `\n  - 修改意见：${r.qcNote}` : "";
        const briefPart = r.shotBrief ? `\n  - 原分镜说明：${r.shotBrief}` : "";
        return `- **#${r.id} [${tag}] ${r.zhTitle}**（${slotText} · ${r.polarity === "L" ? "亮底L" : "暗底D"} · \`${r.stillFile}\`）${notePart}${briefPart}`;
      }),
      "",
      `请按以上意见定向更新对应静图并回写 \`projects/${project.meta.id}/project.json\`（重绘完成后将 \`qcStatus\` 设为 \`"pending"\`，并运行 \`npm run check-project -- --project ${project.meta.id} --fix-polarity\`）。`,
    ];

    navigator.clipboard?.writeText(lines.join("\n"));
    onToast(`已复制 ${revs.length} 条 Agent 专用修改清单，直接粘贴给 Codex / Claude Code 即可定点重绘`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Top Filter & Batch Action Bar */}
      <div className="filter-bar">
        <div className="flex-row" style={{ gap: 6 }}>
          <button
            className={`btn btn-xs ${statusFilter === "ALL" ? "btn-active" : ""}`}
            onClick={() => setStatusFilter("ALL")}
          >
            全部 ({project.assets.length})
          </button>
          <button
            className={`btn btn-xs ${statusFilter === "pending" ? "btn-sky-active" : ""}`}
            onClick={() => setStatusFilter("pending")}
          >
            待审 ({counts.pending})
          </button>
          <button
            className={`btn btn-xs ${statusFilter === "approved" ? "btn-jade-active" : ""}`}
            onClick={() => setStatusFilter("approved")}
          >
            通过 ({counts.approved})
          </button>
          <button
            className={`btn btn-xs ${statusFilter === "redraw" ? "btn-active" : ""}`}
            onClick={() => setStatusFilter("redraw")}
          >
            重绘 ({counts.redraw})
          </button>
          <button
            className={`btn btn-xs ${statusFilter === "replace" ? "btn-gold-active" : ""}`}
            onClick={() => setStatusFilter("replace")}
          >
            换题材 ({counts.replace})
          </button>

          <div style={{ width: 1, height: 16, background: "var(--border-strong)" }}></div>

          {(["ALL", "L", "D"] as const).map((p) => (
            <button
              key={p}
              className={`btn btn-xs ${polFilter === p ? "btn-active" : ""}`}
              onClick={() => setPolFilter(p)}
            >
              {p === "ALL" ? "全部明暗" : p === "L" ? "亮底 L" : "暗底 D"}
            </button>
          ))}
          {altMetrics.totalPairs > 0 && (
            <span
              className={`badge mono ${altMetrics.alt >= altMetrics.totalPairs - 4 ? "badge-jade" : "badge-gold"}`}
              title="按当前排片顺序统计相邻镜头亮/暗交替命中率"
            >
              明暗交替 {altMetrics.alt}/{altMetrics.totalPairs}
            </span>
          )}
        </div>

        <div className="flex-row" style={{ gap: 6 }}>
          <button
            className={`btn btn-xs ${showArc ? "btn-gold-active" : ""}`}
            onClick={() => setShowArc((v) => !v)}
          >
            <Compass size={12} /> {circleGuide ? "圆心参考" : "锁弧线"}：{showArc ? "开" : "关"}
          </button>
          <button
            className={`btn btn-xs ${project.typography.shotTitles ? "btn-active" : ""}`}
            aria-pressed={!!project.typography.shotTitles}
            title="切换本项目的预览和成片排版。点开图片即可编辑镜头中文标题。"
            onClick={() => {
              setShowCopyPreview(true);
              onUpdateProject((p) => ({
                ...p, typography: { ...p.typography, shotTitles: !p.typography.shotTitles },
              }));
            }}
          >
            排版 · {project.typography.shotTitles ? "镜头标题" : "分幕文案"}
          </button>
          <button
            className={`btn btn-xs ${showCopyPreview ? "btn-active" : ""}`}
            onClick={() => setShowCopyPreview((v) => !v)}
          >
            <Type size={12} /> 叠字预览：{showCopyPreview ? "开" : "关"}
          </button>
          {!circleGuide && <button
            className={`btn btn-xs ${showSafe ? "btn-sky-active" : ""}`}
            onClick={() => setShowSafe((v) => !v)}
          >
            <Eye size={12} /> 叠字双线：{showSafe ? "开" : "关"}
          </button>}
          {counts.pending > 0 && (
            <button className="btn btn-jade btn-xs" onClick={handleApproveAllPending}>
              <CheckCheck size={12} /> 待审一键全过 ({counts.pending})
            </button>
          )}
          <input
            ref={batchInputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              void handleUploadFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button className="btn btn-xs" onClick={() => batchInputRef.current?.click()} disabled={uploading}>
            <Upload size={12} /> {uploading ? "处理中..." : "上传静图"}
          </button>
          <button className="btn btn-accent btn-xs" onClick={exportRevisionList}>
            <Copy size={12} /> 复制修改清单发 AI ({counts.redraw + counts.replace})
          </button>
        </div>
      </div>

      {counts.missingFiles > 0 && (
        <div
          className="info-box"
          style={{
            borderColor: "var(--accent-border)",
            background: "var(--accent-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>
            <strong>
              检测到 {counts.missingFiles} / {project.assets.length} 张分镜静图尚未生成到{" "}
              <code className="mono">projects/{project.meta.id}/stills/</code>
            </strong>
            <div style={{ fontSize: 11.5, color: "var(--text-2)" }}>
              AI 已经把分镜文字与承弧方案写入工程，但图片文件还未落盘。点击右侧按钮复制指令发给 Codex / Claude Code 立刻批量出图，生成完后本页会自动热刷新！
            </div>
          </div>
          <button className="btn btn-accent btn-xs" onClick={copyGenerateMissingPrompt}>
            <Copy size={12} /> 复制指令让 AI 立即批量生图 ({counts.missingFiles} 张)
          </button>
        </div>
      )}

      {!filtered.length ? (
        <div className="panel" style={{ textAlign: "center", padding: 48, color: "var(--text-2)" }}>
          当前筛选条件下暂无静图素材。可切回「全部」查看，或点击右上角「上传静图」批量导入 16:9 静帧。
        </div>
      ) : (
        <div className="stills-grid">
          {filtered.map((asset) => {
            const hasStillFile = Boolean(fileMtimes[asset.stillFile]);
            const imgUrl = projectAssetUrl(project.meta.id, asset.stillFile, fileMtimes[asset.stillFile]);
            const { slot, slotArrIdx, copy, isClosing, fontSize } = getSlotTextMeta(asset);
            const ink: "white" | "black" = asset.polarity === "L" ? "black" : "white";

            return (
              <div key={asset.id} className={`still-card qc-${asset.qcStatus}`}>
                <div
                  className="frame-16x9"
                  style={{ cursor: hasStillFile ? "zoom-in" : "default" }}
                  onClick={() => hasStillFile && setInspectId(asset.id)}
                >
                  {hasStillFile ? (
                    <img src={imgUrl} alt={asset.zhTitle} loading="lazy" />
                  ) : (
                    <div className="missing-still-placeholder">
                      <span className="badge badge-gold">待 AI 生成静图</span>
                      <span className="mono" style={{ fontSize: 10.5, color: "var(--text-3)" }}>
                        {asset.stillFile}
                      </span>
                    </div>
                  )}
                  {(showArc || showSafe) && (
                    <svg className="overlay-svg" viewBox="0 0 1920 1080" preserveAspectRatio="none" style={{ zIndex: 5 }}>
                      {showArc && (circleGuide ? (
                        <circle cx={ROUND_MATCH_GUIDE.cx} cy={ROUND_MATCH_GUIDE.cy} r={ROUND_MATCH_GUIDE.radius}
                          fill="none" stroke="#FFEE28" strokeWidth="4" strokeDasharray="16 10" />
                      ) : (
                        <path
                          d={arcPath}
                          fill="none"
                          stroke="#FFEE28"
                          strokeWidth="4.5"
                          strokeDasharray="16 10"
                          opacity="0.92"
                        ></path>
                      ))}
                      {!circleGuide && showSafe && (
                        isClosing ? (
                          <>
                            <line x1="540" y1="340" x2="1380" y2="340" stroke="#00F0FF" strokeWidth="3.5" strokeDasharray="10 7" opacity="0.88" />
                            <line x1="540" y1="430" x2="1380" y2="430" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.72" />
                          </>
                        ) : (
                          <>
                            <line x1="340" y1="454" x2="1580" y2="454" stroke="#00F0FF" strokeWidth="3.5" strokeDasharray="10 7" opacity="0.88" />
                            <line x1="340" y1="562" x2="1580" y2="562" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.72" />
                          </>
                        )
                      )}
                    </svg>
                  )}
                  {showCopyPreview && copy && (
                    <TypographyOverlay
                      shotTitles={project.typography.shotTitles}
                      typography={project.typography} asset={asset} slot={slot}
                      text={copy}
                      isClosing={isClosing}
                      ink={ink}
                      fontSize={fontSize}
                      baselineY={slot?.baselineY}
                      arcRadius={project.typography.arcRadius}
                      show={true}
                    />
                  )}
                  <div style={{ position: "absolute", left: 8, top: 8, display: "flex", gap: 4, flexWrap: "wrap", zIndex: 8 }}>
                    <span className="slot-num">#{asset.id}</span>
                    {slot && (
                      <span className="badge mono" style={{ background: "rgba(11,11,13,0.8)", color: "#F2EFE9" }}>
                        {(slot.durationFrames / fps).toFixed(2)}s
                      </span>
                    )}
                    <span className={`badge badge-${asset.polarity}`}>
                      {asset.polarity === "L" ? "亮 L" : "暗 D"}
                    </span>
                  </div>
                  <div style={{ position: "absolute", right: 8, top: 8, display: "flex", gap: 4, zIndex: 8 }}>
                    {asset.motion?.videoFile && (
                      <span className="badge badge-jade" style={{ background: "rgba(16,185,129,0.92)", color: "#042419" }}>
                        真视频
                      </span>
                    )}
                    {!asset.motion?.videoFile && asset.motion?.tier && (
                      <span className="badge badge-gold" style={{ background: "rgba(217,167,74,0.92)", color: "#191408" }}>
                        动效候选
                      </span>
                    )}
                  </div>
                  {copy && !project.typography.shotTitles && (
                    <span
                      className="badge badge-violet"
                      style={{ position: "absolute", left: 8, bottom: 8, zIndex: 8, background: "rgba(20,16,32,0.86)" }}
                    >
                      叠字 “{copy}”
                    </span>
                  )}
                </div>

                <div className="card-body">
                  <div className="flex-row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 4 }}>
                    <div className="card-title" style={{ flex: 1 }}>{asset.zhTitle}</div>
                    <div className="flex-row" style={{ gap: 3, flexShrink: 0 }}>
                      {onAuditionSlot && slotArrIdx !== undefined && (
                        <button
                          className="btn btn-xs"
                          title={`单点试听槽位 #${String((slot?.slotIndex || 1)).padStart(2, "0")} 真实配乐节拍`}
                          onClick={() => onAuditionSlot(slotArrIdx)}
                        >
                          <Play size={10} /> 听节拍
                        </button>
                      )}
                      <button
                        className="btn btn-ghost btn-xs"
                        title="切换亮/暗明暗极性（影响叠字黑白与水印颜色）"
                        onClick={() => onUpdateAsset(asset.id, { polarity: asset.polarity === "L" ? "D" : "L" })}
                      >
                        切 {asset.polarity === "L" ? "D" : "L"}
                      </button>
                    </div>
                  </div>

                  {asset.area && (
                    <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: -4 }}>
                      {asset.area}
                      {slot ? ` · ${slot.act}（槽#${String(slot.slotIndex).padStart(2, "0")}）` : ""}
                    </div>
                  )}

                  {asset.shotBrief && (
                    <div className="shot-brief-clamp" title={asset.shotBrief}>
                      {asset.shotBrief}
                    </div>
                  )}

                  {/* Inline editable QC note right on the card! */}
                  <input
                    className="input inline-qc-input"
                    placeholder="写审片意见（自动保存，点顶部即可复制给 AI）..."
                    value={asset.qcNote}
                    onChange={(e) => onUpdateAsset(asset.id, { qcNote: e.target.value })}
                  />

                  <div className="flex-row" style={{ marginTop: "auto", gap: 4 }}>
                    {(["pending", "approved", "redraw", "replace"] as QcStatus[]).map((st) => {
                      const activeCls =
                        asset.qcStatus === st
                          ? st === "approved"
                            ? "btn-jade-active"
                            : st === "redraw"
                              ? "btn-active"
                              : st === "replace"
                                ? "btn-gold-active"
                                : "btn-sky-active"
                          : "";
                      return (
                        <button
                          key={st}
                          className={`btn btn-xs ${activeCls}`}
                          style={{ flex: 1, padding: "3px 4px" }}
                          onClick={() => onUpdateAsset(asset.id, { qcStatus: st })}
                        >
                          {QC_LABELS[st]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Inspection Modal */}
      {inspected && (
        <div className="modal-backdrop" onClick={() => setInspectId(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: 920 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-row" style={{ justifyContent: "space-between" }}>
              <div className="flex-row">
                <span className="slot-num">#{inspected.id}</span>
                <strong>{inspected.zhTitle}</strong>
                <span className={`badge badge-${inspected.polarity}`}>
                  {inspected.polarity === "L" ? "亮底 L（黑字）" : "暗底 D（白字）"}
                </span>
                <span className="badge">{QC_LABELS[inspected.qcStatus]}</span>
              </div>
              <div className="flex-row">
                <button
                  className="btn btn-xs"
                  disabled={inspectedIdx <= 0}
                  onClick={() => inspectedIdx > 0 && setInspectId(filtered[inspectedIdx - 1].id)}
                >
                  <ChevronLeft size={13} /> 上一镜
                </button>
                <button
                  className="btn btn-xs"
                  disabled={inspectedIdx < 0 || inspectedIdx >= filtered.length - 1}
                  onClick={() =>
                    inspectedIdx >= 0 &&
                    inspectedIdx < filtered.length - 1 &&
                    setInspectId(filtered[inspectedIdx + 1].id)
                  }
                >
                  下一镜 <ChevronRight size={13} />
                </button>
                <button className="btn btn-ghost btn-icon" aria-label="关闭弹窗" onClick={() => setInspectId(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>

            {(() => {
              const meta = getSlotTextMeta(inspected);
              const ink: "white" | "black" = inspected.polarity === "L" ? "black" : "white";
              return (
                <div className="frame-16x9" style={{ borderRadius: 10 }}>
                  <img
                    src={projectAssetUrl(project.meta.id, inspected.stillFile, fileMtimes[inspected.stillFile])}
                    alt={inspected.zhTitle}
                  />
                  {(showArc || showSafe) && (
                    <svg className="overlay-svg" viewBox="0 0 1920 1080" preserveAspectRatio="none" style={{ zIndex: 5 }}>
                      {showArc && (circleGuide ? (
                        <circle cx={ROUND_MATCH_GUIDE.cx} cy={ROUND_MATCH_GUIDE.cy} r={ROUND_MATCH_GUIDE.radius}
                          fill="none" stroke="#FFEE28" strokeWidth="4" strokeDasharray="16 10" />
                      ) : (
                        <path
                          d={arcPath}
                          fill="none"
                          stroke="#FFEE28"
                          strokeWidth="4"
                          strokeDasharray="16 10"
                          opacity="0.92"
                        ></path>
                      ))}
                      {!circleGuide && showSafe && (
                        meta.isClosing ? (
                          <>
                            <line x1="540" y1="340" x2="1380" y2="340" stroke="#00F0FF" strokeWidth="3" strokeDasharray="10 7" opacity="0.9" />
                            <line x1="540" y1="430" x2="1380" y2="430" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.75" />
                          </>
                        ) : (
                          <>
                            <line x1="340" y1="454" x2="1580" y2="454" stroke="#00F0FF" strokeWidth="3" strokeDasharray="10 7" opacity="0.9" />
                            <line x1="340" y1="562" x2="1580" y2="562" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.75" />
                          </>
                        )
                      )}
                    </svg>
                  )}
                  {showCopyPreview && meta.copy && (
                    <TypographyOverlay
                      shotTitles={project.typography.shotTitles}
                      typography={project.typography} asset={inspected} slot={meta.slot}
                      text={meta.copy}
                      isClosing={meta.isClosing}
                      ink={ink}
                      fontSize={meta.fontSize}
                      baselineY={meta.slot?.baselineY}
                      arcRadius={project.typography.arcRadius}
                      show={true}
                    />
                  )}
                </div>
              );
            })()}

            {inspected.shotBrief && (
              <div className="info-box" style={{ fontSize: 12, color: "var(--text-2)" }}>
                <strong style={{ color: "var(--text)" }}>导演分镜说明：</strong>
                {inspected.shotBrief}
              </div>
            )}

            <div className="field-grid">
              <div className="field">
                <label>镜头中文标题</label>
                <input
                  className="input"
                  value={inspected.zhTitle}
                  onChange={(e) => onUpdateAsset(inspected.id, { zhTitle: e.target.value })}
                />
              </div>
              {project.typography.bilingual && (
                <div className="field">
                  <label htmlFor="shot-title-en">镜头英文标题</label>
                  <input
                    id="shot-title-en"
                    className="input"
                    value={inspected.enTitle}
                    onChange={(e) => onUpdateAsset(inspected.id, { enTitle: e.target.value })}
                  />
                </div>
              )}
              <div className="field">
                <label>审核修改意见（导出修改清单发给 AI）</label>
                <input
                  className="input"
                  placeholder="例如：上方留白更干净 / 换天然拱弧主体..."
                  value={inspected.qcNote}
                  onChange={(e) => onUpdateAsset(inspected.id, { qcNote: e.target.value })}
                />
              </div>
            </div>

            <div className="flex-row" style={{ justifyContent: "space-between" }}>
              <div className="flex-row">
                {(["pending", "approved", "redraw", "replace"] as QcStatus[]).map((st) => {
                  const activeCls =
                    inspected.qcStatus === st
                      ? st === "approved"
                        ? "btn-jade-active"
                        : st === "redraw"
                          ? "btn-active"
                          : st === "replace"
                            ? "btn-gold-active"
                            : "btn-sky-active"
                      : "";
                  return (
                    <button
                      key={st}
                      className={`btn btn-xs ${activeCls}`}
                      onClick={() => onUpdateAsset(inspected.id, { qcStatus: st })}
                    >
                      标记{QC_LABELS[st]}
                    </button>
                  );
                })}
              </div>
              <div className="flex-row">
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    void handleUploadFiles(e.target.files, inspected.id);
                    e.target.value = "";
                  }}
                />
                <button className="btn btn-xs" onClick={() => replaceInputRef.current?.click()}>
                  <Upload size={12} /> 替换此镜静图
                </button>
                <button
                  className="btn btn-xs"
                  onClick={() =>
                    onUpdateAsset(inspected.id, { polarity: inspected.polarity === "L" ? "D" : "L" })
                  }
                >
                  切明暗极性 ({inspected.polarity} → {inspected.polarity === "L" ? "D" : "L"})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

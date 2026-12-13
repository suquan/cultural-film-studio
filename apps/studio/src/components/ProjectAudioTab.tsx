import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Copy, FolderOpen, Pause, Play, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { MUSIC_PROMPT_TEMPLATES, PRESET_KEYS, getPresetKey, TIMELINE_PRESETS, type PresetKey } from "@shared/presets";
import { describeStillWork, getVisualStyle } from "@shared/visualStyles";
import type { ProjectData } from "@shared/schema";
import {
  autoAlignBeats,
  masterAudio,
  openProjectFolder,
  projectAssetUrl,
  uploadAudio,
  uploadWatermark,
  type ProjectDetailResponse,
} from "../lib/api";

interface Props {
  project: ProjectData;
  waveform: number[];
  fileMtimes: Record<string, number>;
  audioState: { isPlaying: boolean; currentTime: number };
  onTogglePlay: () => void;
  onSeekToSec: (sec: number, autoplay?: boolean) => void;
  onUpdateProject: (updater: (p: ProjectData) => ProjectData) => void;
  onReplaceDetail: (detail: ProjectDetailResponse) => void;
  onSwitchPreset: (presetId: PresetKey) => void;
  onOpenNewProject: () => void;
  onToast: (msg: string) => void;
}

export const ProjectAudioTab: React.FC<Props> = ({
  project,
  waveform,
  fileMtimes,
  audioState,
  onTogglePlay,
  onSeekToSec,
  onUpdateProject,
  onReplaceDetail,
  onSwitchPreset,
  onOpenNewProject,
  onToast,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const lightLogoInputRef = useRef<HTMLInputElement | null>(null);
  const darkLogoInputRef = useRef<HTMLInputElement | null>(null);
  const [busyMaster, setBusyMaster] = useState(false);
  const [busyAudio, setBusyAudio] = useState(false);
  const [busyBeats, setBusyBeats] = useState(false);

  const customPrompts = project.directorPlan?.musicPrompts || [];
  const hasDirectorPlan = Boolean(
    project.directorPlan?.logline ||
      project.directorPlan?.visualTone ||
      (project.directorPlan?.acts && project.directorPlan.acts.length > 0)
  );

  const [showPlan, setShowPlan] = useState(true);
  const [showPrompts, setShowPrompts] = useState(customPrompts.length > 0);
  const [showBuiltinTemplates, setShowBuiltinTemplates] = useState(customPrompts.length === 0);
  const [alignPreset, setAlignPreset] = useState<PresetKey>(
    getPresetKey(project.audio.activePresetId) ?? "36"
  );
  const [alignDurMode, setAlignDurMode] = useState<"auto" | "20" | "24" | "full">("auto");

  useEffect(() => {
    if (customPrompts.length > 0) {
      setShowPrompts(true);
    }
  }, [project.meta.id, customPrompts.length]);

  useEffect(() => {
    setAlignPreset(getPresetKey(project.audio.activePresetId) ?? "36");
  }, [project.meta.id, project.audio.activePresetId]);

  const visualStyle = getVisualStyle(project);
  const fps = project.canvas.fps || 24;
  const totalSec = project.canvas.totalFrames / fps;
  const audioDur = project.audio.durationSec || totalSec;
  const existingStillsCount = project.assets.filter((a) => Boolean(fileMtimes[a.stillFile])).length;
  const missingStillsCount = Math.max(0, project.assets.length - existingStillsCount);
  const hasDarkLogo = Boolean(
    project.exportWatermark.darkBgLogo && fileMtimes[project.exportWatermark.darkBgLogo]
  );
  const hasLightLogo = Boolean(
    project.exportWatermark.lightBgLogo && fileMtimes[project.exportWatermark.lightBgLogo]
  );
  const uploadedLogoCount = (hasDarkLogo ? 1 : 0) + (hasLightLogo ? 1 : 0);
  const darkLogoSrc = hasDarkLogo
    ? projectAssetUrl(
        project.meta.id,
        project.exportWatermark.darkBgLogo,
        fileMtimes[project.exportWatermark.darkBgLogo]
      )
    : null;
  const lightLogoSrc = hasLightLogo
    ? projectAssetUrl(
        project.meta.id,
        project.exportWatermark.lightBgLogo,
        fileMtimes[project.exportWatermark.lightBgLogo]
      )
    : null;

  const buildAgentSyncPrompt = () => {
    const activeAudio = project.audio.masteredFile || project.audio.sourceFile || "未上传";
    const lines = [
      `我已在「文旅宣传片工作台」更新了项目 \`projects/${project.meta.id}/project.json\`（${project.meta.title}），请直接重新读取磁盘最新 \`project.json\` 继续执行：`,
      `- 当前配乐：\`${activeAudio}\`（曲长 ${audioDur.toFixed(2)}s，成片 ${totalSec.toFixed(2)}s / ${project.canvas.totalFrames}f，${project.slots.length} 个剪辑槽位）`,
      project.typography.shotTitles ? "- 每镜在左上方显示镜头中文标题" : `- 四幕叠字：${project.typography.acts.act3_a} / ${project.typography.acts.act3_b} / ${project.typography.acts.act3_c} / ${project.typography.acts.closing}`,
    ];
    if ((project.assets.length === 0 || missingStillsCount > 0) && visualStyle.id !== "arc") {
      lines.push(describeStillWork(project, missingStillsCount || project.slots.length));
    } else if (project.assets.length === 0 || missingStillsCount > 0) {
      lines.push(
        `- 下一步：当前 \`projects/${project.meta.id}/stills/\` 还有 **${missingStillsCount || project.slots.length} 张静图尚未生成**，请严格按照 \`skills/cultural-film/SKILL.md\` 里的宽凸半圆英文骨架（顶点 y=50%–54%，边缘 y=68%–76%，上半幅净空），立刻批量生成全部 16:9 锁弧静图，并跑 \`npm run check-project -- --project ${project.meta.id} --fix-polarity && npm run audit-sheets -- --project ${project.meta.id}\` 自检通过后通知我审图！`
      );
    } else {
      lines.push(
        `- 下一步：请按我刚更新的配乐、鼓点槽位与四幕叠字继续推进当前项目。`
      );
    }
    return lines.join("\n");
  };

  const handleCopyAgentSync = () => {
    navigator.clipboard?.writeText(buildAgentSyncPrompt());
    onToast("已复制同步指令！直接粘贴发给 Codex / Claude Code 即可按你的新配乐立刻继续");
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, rect.width);
    const h = Math.max(100, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const progressRatio = Math.min(1, Math.max(0, audioState.currentTime / Math.max(0.1, totalSec)));
    const bins = waveform.length ? waveform : new Array(120).fill(0.18);
    const barW = w / bins.length;
    for (let i = 0; i < bins.length; i++) {
      const pk = bins[i];
      const bh = Math.max(3, pk * (h * 0.78));
      const x = i * barW;
      const y = (h - bh) / 2;
      const played = i / bins.length <= progressRatio;
      ctx.fillStyle = played ? "rgba(232, 93, 47, 0.92)" : "rgba(242, 239, 233, 0.28)";
      ctx.fillRect(x + 0.5, y, Math.max(1.5, barW - 1.2), bh);
    }

    const firstTextSlot = project.slots.find((s) => s.textGroup === "act3_a");
    const firstAct3CSlot = project.slots.find((s) => s.textGroup === "act3_c");

    project.slots.forEach((s) => {
      const startSec = s.startFrame / fps;
      const x = (startSec / Math.max(0.1, totalSec)) * w;
      const col =
        s.beatLevel === "heavy"
          ? "rgba(232, 93, 47, 0.95)"
          : s.beatLevel === "closing"
            ? "rgba(90, 159, 212, 0.95)"
            : s.beatLevel === "long"
              ? "rgba(155, 124, 232, 0.75)"
              : "rgba(217, 167, 74, 0.45)";
      ctx.strokeStyle = col;
      ctx.lineWidth = s.beatLevel === "heavy" || s.beatLevel === "closing" ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();

      const isTextStart = firstTextSlot && s.slotIndex === firstTextSlot.slotIndex;
      const isClimax = firstAct3CSlot && s.slotIndex === firstAct3CSlot.slotIndex;
      const isClosing = s.textGroup === "closing";
      const isGong = project.slots.length === 36 && s.slotIndex === 14;

      if (isGong || isTextStart || isClimax || isClosing) {
        ctx.fillStyle = col;
        ctx.font = "600 10px ui-monospace, Menlo, monospace";
        const tag = isGong
          ? "#14 强锣"
          : isTextStart
            ? `#${s.slotIndex} 起字`
            : isClimax
              ? `#${s.slotIndex} 主高潮`
              : `#${s.slotIndex} 落版`;
        const labelY = isTextStart ? 26 : 13;
        ctx.fillText(tag, Math.min(w - 58, x + 4), labelY);
      }
    });

    const px = progressRatio * w;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }, [waveform, project.slots, project.canvas, audioState.currentTime, totalSec, fps]);

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAudio(true);
    try {
      const res = await uploadAudio(project.meta.id, file);
      onReplaceDetail(res);
      onToast(
        `已保存配乐至 project.json（${res.project.audio.durationSec.toFixed(2)}s，鼓点已对齐）！点下方「复制指令发 AI」即可回传给 Codex`
      );
    } catch (err) {
      onToast(`配乐上传失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyAudio(false);
      e.target.value = "";
    }
  };

  const handleAutoAlignBeats = async () => {
    setBusyBeats(true);
    try {
      const targetSec =
        alignDurMode === "20"
          ? 20
          : alignDurMode === "24"
            ? 24.04
            : alignDurMode === "full"
              ? Math.min(30, audioDur)
              : undefined;
      const res = await autoAlignBeats(project.meta.id, alignPreset, targetSec);
      onReplaceDetail(res);
      onToast(
        `已按真实鼓点瞬态自动对齐 ${res.snappedCount} 处切点（${res.project.slots.length} 卡 · ${(
          res.totalFrames / fps
        ).toFixed(2)}s）`
      );
    } catch (err) {
      onToast(`真鼓点对齐失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyBeats(false);
    }
  };

  const handleMasterAudio = async () => {
    setBusyMaster(true);
    try {
      const res = await masterAudio(project.meta.id);
      onReplaceDetail(res);
      onToast(`已完成真实两遍 FFmpeg 响度母带化：${res.lufs} LUFS / ${res.truePeakDb} dBTP`);
    } catch (err) {
      onToast(`母带化失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyMaster(false);
    }
  };

  const handleWatermarkUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    variant: "lightBg" | "darkBg"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadWatermark(project.meta.id, file, variant);
      onReplaceDetail(res);
      onToast(`已上传成片${variant === "lightBg" ? "亮景墨色" : "暗景白色"}水印 Logo`);
    } catch (err) {
      onToast(`水印上传失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Director Treatment / Plan Card (replaces ad-hoc external plan.html!) */}
      <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div
          className="panel-header"
          style={{ marginBottom: 0, cursor: "pointer" }}
          onClick={() => setShowPlan((v) => !v)}
        >
          <div className="flex-row" style={{ gap: 8 }}>
            {showPlan ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            <div>
              <h2 className="panel-title">
                导演策划案 · Director Treatment
                {hasDirectorPlan ? (
                  <span className="badge badge-gold" style={{ marginLeft: 8 }}>
                    已载入四幕方案
                  </span>
                ) : (
                  <span className="badge" style={{ marginLeft: 8 }}>
                    可由 AI 写入或手动填写
                  </span>
                )}
              </h2>
              <p className="panel-sub">
                AI 导演生成的选题故事线、视觉色调与四幕结构直接展示在此处，无需额外生成 plan.html
              </p>
            </div>
          </div>
          <div className="flex-row" onClick={(e) => e.stopPropagation()}>
            <button
              className="btn btn-xs"
              onClick={async () => {
                try {
                  await openProjectFolder(project.meta.id, "");
                  onToast(`已在 Finder 打开 projects/${project.meta.id}/`);
                } catch (err) {
                  onToast(err instanceof Error ? err.message : String(err));
                }
              }}
            >
              <FolderOpen size={12} /> 打开项目目录
            </button>
          </div>
        </div>

        {showPlan && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {hasDirectorPlan ? (
              <>
                {project.directorPlan.logline && (
                  <div className="director-logline">{project.directorPlan.logline}</div>
                )}
                {project.directorPlan.visualTone && (
                  <div className="info-box" style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.65 }}>
                    <strong style={{ color: "var(--text)" }}>影调与构图：</strong>
                    {project.directorPlan.visualTone}
                  </div>
                )}
                {project.directorPlan.acts.length > 0 && (
                  <div className="acts-grid">
                    {project.directorPlan.acts.map((act, i) => (
                      <div key={i} className="act-card">
                        <div className="flex-row" style={{ justifyContent: "space-between" }}>
                          <strong style={{ fontSize: 13 }}>{act.title}</strong>
                          <span className="badge mono">{act.range}</span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.55 }}>
                          {act.summary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="field-grid">
                <div className="field">
                  <label>一句话导演故事线 (logline)</label>
                  <input
                    className="input"
                    placeholder="例如：循着一道自然宽弧，从古老非遗走到当代烟火..."
                    value={project.directorPlan?.logline || ""}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        directorPlan: { ...p.directorPlan, logline: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>视觉影调与构图 (visualTone)</label>
                  <input
                    className="input"
                    placeholder="例如：35mm 胶片微颗粒，建筑不掰弯，自然沙脊/树冠取弧..."
                    value={project.directorPlan?.visualTone || ""}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        directorPlan: { ...p.directorPlan, visualTone: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid-2">
        {/* Left: Waveform & Beat Presets */}
        <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="panel-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="panel-title">配乐波形与真鼓点时间轴</h2>
              <p className="panel-sub">
                上传任意 MP3 / WAV / M4A 后会自动适配成片时长、吸附真鼓点瞬态，支持两遍 <span className="mono">-14 LUFS</span> 母带化
              </p>
            </div>
            <div className="flex-row">
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*"
                style={{ display: "none" }}
                onChange={handleAudioUpload}
              />
              <button className="btn btn-xs" onClick={() => audioInputRef.current?.click()} disabled={busyAudio}>
                <Upload size={12} /> {busyAudio ? "分析鼓点中..." : "上传本地配乐"}
              </button>
              <button
                className={`btn btn-xs ${showPrompts ? "btn-gold-active" : ""}`}
                onClick={() => setShowPrompts((v) => !v)}
              >
                <Sparkles size={12} /> 配乐 Prompt{customPrompts.length ? ` (${customPrompts.length})` : ""}
              </button>
            </div>
          </div>

          <div className="waveform-box">
            <div className="flex-row" style={{ justifyContent: "space-between" }}>
              <div className="flex-row">
                <button className="btn btn-accent btn-xs" onClick={onTogglePlay}>
                  {audioState.isPlaying ? <Pause size={12} /> : <Play size={12} />}
                  {audioState.isPlaying ? "暂停试听" : "播放波形"}
                </button>
                <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>
                  {audioState.currentTime.toFixed(2)}s / {totalSec.toFixed(2)}s
                </span>
                {project.audio.masteredFile && <span className="badge badge-jade">已启用 -14 LUFS 母带</span>}
              </div>
              <div className="flex-row">
                <span className="badge mono">
                  {project.audio.lufs !== null ? `${project.audio.lufs} LUFS · ${project.audio.truePeakDb ?? -1.0} dBTP` : "原始音频"}
                </span>
                <button className="btn btn-xs" onClick={handleMasterAudio} disabled={busyMaster}>
                  {busyMaster ? "FFmpeg 两遍母带中..." : "一键 -14 LUFS 母带"}
                </button>
              </div>
            </div>

            <div
              className="waveform-canvas-wrap"
              title="点击波形任意位置直接跳播"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                onSeekToSec(frac * totalSec, true);
              }}
            >
              <canvas ref={canvasRef}></canvas>
            </div>

            {/* Smooth draggable audio scrubber */}
            <div className="scrubber-row">
              <span className="mono" style={{ fontSize: 10.5, color: "var(--text-3)", minWidth: 42 }}>
                0.00s
              </span>
              <input
                type="range"
                className="audio-scrubber"
                min="0"
                max={Math.max(0.1, totalSec)}
                step="0.02"
                value={Math.min(totalSec, audioState.currentTime)}
                onChange={(e) => onSeekToSec(Number(e.target.value), false)}
              />
              <span className="mono" style={{ fontSize: 10.5, color: "var(--text-3)", minWidth: 44, textAlign: "right" }}>
                {totalSec.toFixed(2)}s
              </span>
            </div>

            <div className="flex-row" style={{ justifyContent: "space-between", fontSize: 11, color: "var(--text-2)" }}>
              <div className="flex-row" style={{ gap: 12 }}>
                <span><strong style={{ color: "var(--accent)" }}>|</strong> 重拍/强锣/主爆点</span>
                <span><strong style={{ color: "var(--violet)" }}>|</strong> 1s+ 真视频长镜位</span>
                <span><strong style={{ color: "var(--sky)" }}>|</strong> 终幕宁静落版</span>
              </div>
              <span className="mono">
                {project.audio.masteredFile || project.audio.sourceFile || "未载入音频"}（曲长 {audioDur.toFixed(2)}s）
              </span>
            </div>
          </div>

          {/* Agent Handoff Sync Strip */}
          <div
            className="info-box"
            style={{
              borderColor: missingStillsCount > 0 ? "var(--accent-border)" : "var(--jade-border)",
              background: missingStillsCount > 0 ? "var(--accent-soft)" : "var(--jade-soft)",
            }}
          >
            <div className="flex-row" style={{ justifyContent: "space-between", gap: 10 }}>
              <div style={{ fontSize: 12, lineHeight: 1.55 }}>
                <strong style={{ color: "var(--text)" }}>
                  {missingStillsCount > 0
                    ? `配乐已写入 project.json · 尚有 ${missingStillsCount} 张分镜静图待 AI 生成`
                    : "配乐与真鼓点已实时落盘 project.json（浏览器无法自动唤醒外部 Agent）"}
                </strong>
                <div style={{ fontSize: 11.5, color: "var(--text-2)" }}>
                  上传新音乐或修改文案后，点击右侧按钮复制同步指令，粘贴发给 Codex / Claude Code 即可按最新音轨继续干活。
                </div>
              </div>
              <button className="btn btn-accent btn-xs" style={{ flexShrink: 0 }} onClick={handleCopyAgentSync}>
                <Copy size={12} /> {(missingStillsCount > 0 || project.assets.length === 0) ? "复制生图指令" : "复制配乐同步指令发 AI"}
              </button>
            </div>
          </div>

          {/* 4 Presets + Real Drum-Onset Auto-Beat Alignment */}
          <div className="info-box" style={{ gap: 10 }}>
            <div className="flex-row" style={{ justifyContent: "space-between" }}>
              <strong style={{ fontSize: 12.5 }}>节奏卡点预设与真鼓点自动吸附</strong>
              <span className="badge mono">
                当前：{project.slots.length} 卡 · {totalSec.toFixed(2)}s ({project.canvas.totalFrames}f)
              </span>
            </div>
            <div className="flex-row">
              {PRESET_KEYS.filter((key) => key !== "round-match" || visualStyle.id === "round-match").map((key) => (
                <button
                  key={key}
                  className={`btn btn-xs ${project.audio.activePresetId === key ? "btn-active" : ""}`}
                  onClick={() => {
                    setAlignPreset(key);
                    onSwitchPreset(key);
                  }}
                >
                  {TIMELINE_PRESETS[key].label}
                </button>
              ))}
            </div>
            <div className="divider"></div>
            <div className="flex-row" style={{ justifyContent: "space-between" }}>
              <div className="flex-row" style={{ gap: 6 }}>
                <span style={{ fontSize: 11.5, color: "var(--text-2)" }}>换新曲后一键自动卡拍：</span>
                <select
                  className="select"
                  style={{ width: "auto", padding: "4px 8px", fontSize: 11.5 }}
                  value={alignPreset}
                  onChange={(e) => setAlignPreset(e.target.value as PresetKey)}
                >
                  <option value="36">36 卡（极速狂飙）</option>
                  <option value="28">28 卡（高潮连击）</option>
                  <option value="26">26 卡（黄金鼓点）</option>
                  <option value="24">24 卡（舒展大片）</option>
                  {visualStyle.id === "round-match" && <option value="round-match">圆形接镜（23 镜）</option>}
                </select>
                <select
                  className="select"
                  style={{ width: "auto", padding: "4px 8px", fontSize: 11.5 }}
                  value={alignDurMode}
                  onChange={(e) => setAlignDurMode(e.target.value as "auto" | "20" | "24" | "full")}
                >
                  <option value="auto">按预设时长</option>
                  <option value="20">裁至 20.0s</option>
                  <option value="24">裁至 24.04s</option>
                  <option value="full">适配全曲 ({Math.min(30, audioDur).toFixed(1)}s)</option>
                </select>
              </div>
              <button
                className="btn btn-accent btn-xs"
                onClick={handleAutoAlignBeats}
                disabled={busyBeats}
              >
                <Wand2 size={12} /> {busyBeats ? "FFmpeg 检拍吸附中..." : "按当前配乐自动对齐真鼓点"}
              </button>
            </div>
          </div>

          {/* Music Prompts: Project-Specific First, Built-In Templates Second */}
          {showPrompts && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
              <div className="divider"></div>
              {customPrompts.length > 0 && (
                <>
                  <div className="flex-row" style={{ justifyContent: "space-between" }}>
                    <strong style={{ fontSize: 12.5, color: "var(--gold)" }}>
                      本片专属定制配乐 Prompt（由 AI 导演随策划案写入）
                    </strong>
                    <span className="badge badge-gold">{customPrompts.length} 版可选</span>
                  </div>
                  {customPrompts.map((tpl, idx) => (
                    <div key={idx} className="info-box" style={{ borderColor: "var(--gold-border)" }}>
                      <div className="flex-row" style={{ justifyContent: "space-between" }}>
                        <strong style={{ fontSize: 12.5 }}>{tpl.title}</strong>
                        <div className="flex-row">
                          <span className="badge badge-gold">{tpl.engine}</span>
                          <button
                            className="btn btn-xs"
                            onClick={() => {
                              navigator.clipboard?.writeText(tpl.prompt);
                              onToast(`已复制本片定制配乐「${tpl.title}」Prompt`);
                            }}
                          >
                            <Copy size={11} /> 复制
                          </button>
                        </div>
                      </div>
                      <div className="prompt-code">{tpl.prompt}</div>
                    </div>
                  ))}
                </>
              )}

              <div className="flex-row" style={{ justifyContent: "space-between", marginTop: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-2)" }}>
                  通用硬瞬态配乐模板（已规避绵软弦乐与大混响禁词）
                </span>
                <button
                  className="btn btn-ghost btn-xs"
                  onClick={() => setShowBuiltinTemplates((v) => !v)}
                >
                  {showBuiltinTemplates ? "收起通用模板" : "展开通用模板 (3)"}
                </button>
              </div>
              {showBuiltinTemplates &&
                MUSIC_PROMPT_TEMPLATES.map((tpl) => (
                  <div key={tpl.id} className="info-box">
                    <div className="flex-row" style={{ justifyContent: "space-between" }}>
                      <strong style={{ fontSize: 12.5 }}>{tpl.title}</strong>
                      <div className="flex-row">
                        <span className="badge">{tpl.engine}</span>
                        <button
                          className="btn btn-xs"
                          onClick={() => {
                            navigator.clipboard?.writeText(tpl.prompt);
                            onToast(`已复制「${tpl.title}」Prompt`);
                          }}
                        >
                          <Copy size={11} /> 复制
                        </button>
                      </div>
                    </div>
                    <div className="prompt-code">{tpl.prompt}</div>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Right: Project Metadata, 4-Act Copy & Custom Export Watermark */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="panel-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="panel-title">项目信息与四幕弧形叠字</h2>
                <p className="panel-sub">实时自动落盘至 <span className="mono">projects/{project.meta.id}/project.json</span></p>
              </div>
              <button className="btn btn-xs" onClick={onOpenNewProject}>+ 新建项目</button>
            </div>

            <div className="field-grid">
              <div className="field">
                <label>项目显示名称</label>
                <input
                  className="input"
                  value={project.meta.title}
                  onChange={(e) =>
                    onUpdateProject((p) => ({ ...p, meta: { ...p.meta, title: e.target.value } }))
                  }
                />
              </div>
              <div className="field">
                <label>画幅与帧率</label>
                <input
                  className="input mono"
                  value={`${project.canvas.width} × ${project.canvas.height} · ${project.canvas.fps}fps · ${project.canvas.totalFrames}f`}
                  readOnly
                />
              </div>
            </div>

            <div className="divider"></div>

            {project.typography.shotTitles && (
              <div className="info-box">
                当前按{project.typography.bilingual ? "中英文双语标题" : "镜头标题"}排版。可在「02 静图盲审」点开图片改标题，或切回以下分幕文案。
              </div>
            )}
            <div className="field-grid">
              <div className="field">
                <label>{visualStyle.id === "round-match" ? "第一次短句" : "第三幕 A · 弧形叠字"}</label>
                <input
                  className="input"
                  value={project.typography.acts.act3_a}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      typography: { ...p.typography, acts: { ...p.typography.acts, act3_a: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>{visualStyle.id === "round-match" ? "第二次短句" : "第三幕 B · 弧形叠字"}</label>
                <input
                  className="input"
                  value={project.typography.acts.act3_b}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      typography: { ...p.typography, acts: { ...p.typography.acts, act3_b: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>{visualStyle.id === "round-match" ? "第三次短句" : "第三幕 C · 冲刺叠字"}</label>
                <input
                  className="input"
                  value={project.typography.acts.act3_c}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      typography: { ...p.typography, acts: { ...p.typography.acts, act3_c: e.target.value } },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>终幕落版 · 0° 水平居中</label>
                <input
                  className="input"
                  value={project.typography.acts.closing}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      typography: { ...p.typography, acts: { ...p.typography.acts, closing: e.target.value } },
                    }))
                  }
                />
              </div>
              {visualStyle.typography !== "original" && (
                <div className="field">
                  <label htmlFor="round-match-english">终幕英文（可选）</label>
                  <input id="round-match-english" className="input"
                    value={project.typography.signature?.en ?? ""}
                    onChange={(e) => {
                      const en = e.target.value;
                      onUpdateProject((p) => ({
                        ...p,
                        typography: { ...p.typography, signature: { zh: p.typography.acts.closing, en } },
                      }));
                    }} />
                </div>
              )}
            </div>

            <div style={{ fontSize: 11.5, color: "var(--text-2)" }}>
              字体：<span className="mono">Newsreader Variable + Songti SC</span> · 连续线性放大{" "}
              <span className="mono">{project.typography.startPx}px → {project.typography.endPx}px</span> · 弧半径{" "}
              <span className="mono">R={project.typography.arcRadius}px</span>（支持中英文自动排版）
            </div>
          </div>

          {/* Independent Export Watermark (OFF by default, ZERO built-in fallback logo) */}
          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="panel-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="panel-title">成片右上角自定义水印（默认关闭）</h2>
                <p className="panel-sub">
                  不内置默认水印；开启后请上传你自己的透明底 SVG / PNG（只传 1 张全片通用，传双版将按明暗自动切换）
                </p>
              </div>
              <button
                className={`btn btn-xs ${
                  project.exportWatermark.enabled
                    ? uploadedLogoCount > 0
                      ? "btn-jade-active"
                      : "btn-gold-active"
                    : ""
                }`}
                onClick={() =>
                  onUpdateProject((p) => ({
                    ...p,
                    exportWatermark: { ...p.exportWatermark, enabled: !p.exportWatermark.enabled },
                  }))
                }
              >
                {project.exportWatermark.enabled
                  ? uploadedLogoCount > 0
                    ? `成片水印：开（已传 ${uploadedLogoCount}/2）`
                    : "成片水印：开（待上传）"
                  : "成片水印：关"}
              </button>
            </div>

            {project.exportWatermark.enabled && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {uploadedLogoCount === 0 ? (
                  <div
                    style={{
                      padding: "8px 10px",
                      borderRadius: "var(--radius-sm)",
                      background: "rgba(217, 167, 74, 0.10)",
                      border: "1px solid rgba(217, 167, 74, 0.35)",
                      fontSize: 11.5,
                      color: "var(--gold)",
                      lineHeight: 1.55,
                    }}
                  >
                    尚未上传你的水印 Logo（本工具不提供默认成片水印）—— 请点击下方上传你自己的透明底 SVG / PNG，未上传前成片右上角不会显示任何 Logo。
                  </div>
                ) : (
                  <div
                    style={{
                      padding: "7px 10px",
                      borderRadius: "var(--radius-sm)",
                      background: "rgba(46, 173, 123, 0.08)",
                      border: "1px solid var(--jade-border)",
                      fontSize: 11.5,
                      color: "var(--jade)",
                      lineHeight: 1.5,
                    }}
                  >
                    {uploadedLogoCount === 2
                      ? "已上传双版自定义 Logo：预览与 1080p 成片将按每镜明暗自动切换白 / 黑水印。"
                      : "已上传 1 版自定义 Logo：全片所有镜头将统一使用该水印（再补传另一版即可按画面明暗自动切换黑/白）。"}
                  </div>
                )}

                <input
                  ref={darkLogoInputRef}
                  type="file"
                  accept="image/svg+xml,image/png"
                  style={{ display: "none" }}
                  onChange={(e) => handleWatermarkUpload(e, "darkBg")}
                />
                <input
                  ref={lightLogoInputRef}
                  type="file"
                  accept="image/svg+xml,image/png"
                  style={{ display: "none" }}
                  onChange={(e) => handleWatermarkUpload(e, "lightBg")}
                />

                <div className="field-grid">
                  <div
                    className="field"
                    style={{
                      padding: 10,
                      borderRadius: "var(--radius-sm)",
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border)",
                      gap: 8,
                    }}
                  >
                    <label>暗景白 Logo（深色画面用）</label>
                    <div
                      style={{
                        height: 40,
                        borderRadius: 6,
                        background: "#12141a",
                        border: "1px solid rgba(255,255,255,0.08)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "4px 10px",
                      }}
                    >
                      {darkLogoSrc ? (
                        <img
                          src={darkLogoSrc}
                          alt="暗景白 Logo 预览"
                          style={{ maxHeight: 28, maxWidth: "100%", objectFit: "contain" }}
                        />
                      ) : (
                        <span style={{ fontSize: 11, color: "var(--text-3)" }}>未上传</span>
                      )}
                    </div>
                    <div className="flex-row">
                      <button className="btn btn-xs" onClick={() => darkLogoInputRef.current?.click()}>
                        <Upload size={11} /> {hasDarkLogo ? "更换白 Logo" : "上传白 Logo"}
                      </button>
                      {hasDarkLogo && (
                        <button
                          className="btn btn-xs btn-ghost"
                          title="清除已上传的暗景白 Logo"
                          onClick={() => {
                            onUpdateProject((p) => ({
                              ...p,
                              exportWatermark: { ...p.exportWatermark, darkBgLogo: "" },
                            }));
                            onToast("已清除暗景白 Logo");
                          }}
                        >
                          <Trash2 size={11} /> 清除
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    className="field"
                    style={{
                      padding: 10,
                      borderRadius: "var(--radius-sm)",
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border)",
                      gap: 8,
                    }}
                  >
                    <label>亮景黑 Logo（浅色画面用）</label>
                    <div
                      style={{
                        height: 40,
                        borderRadius: 6,
                        background: "#eae7df",
                        border: "1px solid rgba(0,0,0,0.12)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "4px 10px",
                      }}
                    >
                      {lightLogoSrc ? (
                        <img
                          src={lightLogoSrc}
                          alt="亮景黑 Logo 预览"
                          style={{ maxHeight: 28, maxWidth: "100%", objectFit: "contain" }}
                        />
                      ) : (
                        <span style={{ fontSize: 11, color: "#6e6a62" }}>未上传</span>
                      )}
                    </div>
                    <div className="flex-row">
                      <button className="btn btn-xs" onClick={() => lightLogoInputRef.current?.click()}>
                        <Upload size={11} /> {hasLightLogo ? "更换黑 Logo" : "上传黑 Logo"}
                      </button>
                      {hasLightLogo && (
                        <button
                          className="btn btn-xs btn-ghost"
                          title="清除已上传的亮景黑 Logo"
                          onClick={() => {
                            onUpdateProject((p) => ({
                              ...p,
                              exportWatermark: { ...p.exportWatermark, lightBgLogo: "" },
                            }));
                            onToast("已清除亮景黑 Logo");
                          }}
                        >
                          <Trash2 size={11} /> 清除
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="field">
                  <label>水印不透明度 ({Math.round(project.exportWatermark.opacity * 100)}%)</label>
                  <input
                    type="range"
                    min="0.15"
                    max="0.85"
                    step="0.05"
                    value={project.exportWatermark.opacity}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        exportWatermark: { ...p.exportWatermark, opacity: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

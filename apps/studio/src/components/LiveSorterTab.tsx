import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Compass,
  Copy,
  Lock,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  Sliders,
  Unlock,
} from "lucide-react";
import { ROUND_MATCH_GUIDE } from "@shared/roundMatch";
import { PRESET_KEYS, type PresetKey } from "@shared/presets";
import { buildMasterArcSvgPath, shotCopy, type AssetItem, type ProjectData, type TimelineSlot } from "@shared/schema";
import { projectAssetUrl } from "../lib/api";
import { TypographyOverlay } from "./TypographyOverlay";

interface Props {
  project: ProjectData;
  fileMtimes: Record<string, number>;
  audioState: { isPlaying: boolean; currentTime: number };
  activeSlotIdx: number;
  beatFlash: boolean;
  videoPoolRef: React.RefObject<HTMLDivElement | null>;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeekToSec: (sec: number, autoplay?: boolean) => void;
  onSeekToSlot: (idx: number, autoplay?: boolean) => void;
  onAuditionSlot: (idx: number) => void;
  onSwitchPreset: (presetId: PresetKey) => void;
  onReorder: (fromIdx: number, toIdx: number, mode: "swap" | "insert") => void;
  onResetOrder: () => void;
  onUpdateAsset: (id: string, patch: Partial<AssetItem>) => void;
  onUpdateSlot: (slotIndex: number, patch: Partial<TimelineSlot>) => void;
  canUndo: boolean;
  onUndo: () => void;
  onToast: (msg: string) => void;
}

function buildMediaTransform(cal?: AssetItem["calibration"]): React.CSSProperties {
  if (!cal) return {};
  const scale = cal.scale ?? 1.04;
  const ox = cal.offsetX ?? 0;
  const oy = cal.offsetY ?? 0;
  // Convert 1920x1080 px offsets to percentage so both stage and cards scale identically
  const txPct = (ox / 1920) * 100;
  const tyPct = (oy / 1080) * 100;
  return {
    transform: `translate(${txPct.toFixed(2)}%, ${tyPct.toFixed(2)}%) scale(${scale.toFixed(3)})`,
    transformOrigin: "50% 50%",
  };
}

export const LiveSorterTab: React.FC<Props> = ({
  project,
  fileMtimes,
  audioState,
  activeSlotIdx,
  beatFlash,
  videoPoolRef,
  onTogglePlay,
  onRestart,
  onSeekToSec,
  onSeekToSlot,
  onAuditionSlot,
  onSwitchPreset,
  onReorder,
  onResetOrder,
  onUpdateAsset,
  onUpdateSlot,
  canUndo,
  onUndo,
  onToast,
}) => {
  const [sortMode, setSortMode] = useState<"swap" | "insert">("swap");
  const [lockClosing, setLockClosing] = useState(true);
  const [showText, setShowText] = useState(true);
  const [showArc, setShowArc] = useState(false);
  const [highlightVeo, setHighlightVeo] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [playingCardId, setPlayingCardId] = useState<string | null>(null);
  const [calibratingSlot, setCalibratingSlot] = useState<number | null>(null);
  const [jumpDrafts, setJumpDrafts] = useState<Record<number, string>>({});
  const [reserveTargets, setReserveTargets] = useState<Record<string, string>>({});

  const fps = project.canvas.fps || 24;
  const totalSec = project.canvas.totalFrames / fps;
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

  const assetsById = useMemo(() => {
    const map: Record<string, AssetItem> = {};
    for (const a of project.assets) map[a.id] = a;
    return map;
  }, [project.assets]);

  const activeCount = project.slots.length;
  const activeIds = project.order.slice(0, activeCount);
  const reserveIds = project.order.slice(activeCount);
  const closingIdx = activeCount - 1;

  if (!project.assets.length || !activeIds.length) {
    return (
      <div className="panel" style={{ textAlign: "center", padding: 48, color: "var(--text-2)" }}>
        当前项目尚未导入分镜素材。请先在左侧「02 静图盲审」上传静图，再回到实时调序台试看排片。
      </div>
    );
  }

  const safeIdx = Math.min(activeSlotIdx, activeCount - 1);
  const curSlot = project.slots[safeIdx] || project.slots[0];
  const curAsset = assetsById[activeIds[safeIdx]] || project.assets[0];

  const curFrame = Math.floor(audioState.currentTime * fps);
  const typo = project.typography;
  const rampP = Math.min(
    1,
    Math.max(0, (curFrame - typo.startFrame) / Math.max(1, typo.endFrame - typo.startFrame))
  );
  const continuousPx = typo.startPx + rampP * (typo.endPx - typo.startPx);
  const curCopy = shotCopy(typo, curSlot, curAsset);
  const isClosing = curSlot.textGroup === "closing";
  const curInk: "white" | "black" = curAsset.polarity === "L" ? "black" : "white";

  const activeVeoCount = activeIds.filter((id) => Boolean(assetsById[id]?.motion?.videoFile)).length;
  const veoFrames = project.slots.reduce(
    (acc, s, i) => acc + (assetsById[activeIds[i]]?.motion?.videoFile ? s.durationFrames : 0),
    0
  );
  const veoPct = Math.round((veoFrames / Math.max(1, project.canvas.totalFrames)) * 100);
  const totalPairs = Math.max(0, activeIds.length - 1);
  let altHitCount = 0;
  for (let i = 1; i < activeIds.length; i++) {
    const p1 = assetsById[activeIds[i - 1]]?.polarity;
    const p2 = assetsById[activeIds[i]]?.polarity;
    if (p1 && p2 && p1 !== p2) altHitCount++;
  }

  const activeWatermarkRel =
    curAsset.polarity === "L"
      ? project.exportWatermark.lightBgLogo || project.exportWatermark.darkBgLogo
      : project.exportWatermark.darkBgLogo || project.exportWatermark.lightBgLogo;
  const watermarkSrc =
    project.exportWatermark.enabled && activeWatermarkRel && fileMtimes[activeWatermarkRel]
      ? projectAssetUrl(project.meta.id, activeWatermarkRel, fileMtimes[activeWatermarkRel])
      : null;

  const safeReorder = (fromIdx: number, toIdx: number, mode: "swap" | "insert") => {
    if (lockClosing && (fromIdx === closingIdx || toIdx === closingIdx)) {
      onToast("终幕槽位已锁定（如需更换终幕，请先点击顶部「锁定终幕」解锁）");
      return;
    }
    onReorder(fromIdx, toIdx, mode);
  };

  const handleDropOn = (targetPos: number) => {
    if (dragFrom !== null && dragFrom !== targetPos) {
      safeReorder(dragFrom, targetPos, sortMode);
    }
    setDragFrom(null);
    setDragOver(null);
  };

  const handleCopyFinalOrder = () => {
    const lines = [
      `# 终排定稿单 · ${project.meta.title} (\`projects/${project.meta.id}/project.json\`)`,
      `- 节奏预设：${project.slots.length} 卡 · ${totalSec.toFixed(2)}s (${project.canvas.totalFrames}f @ ${fps}fps)`,
      `- 真视频覆盖：${activeVeoCount} 镜（占片长 ${veoPct}%）`,
      typo.shotTitles ? "- 每镜在左上方显示镜头中文标题" : `- 四幕文案：${typo.acts.act3_a} / ${typo.acts.act3_b} / ${typo.acts.act3_c} / ${typo.acts.closing}`,
      "",
      "## 槽位终排 (1 → N)",
      ...project.slots.map((slot, idx) => {
        const asset = assetsById[activeIds[idx]];
        if (!asset) return "";
        const copy = typo.shotTitles || slot.textGroup === "none" ? "" : ` · 叠字“${typo.acts[slot.textGroup]}”`;
        const veoTag = asset.motion?.videoFile ? ` · [真视频 ${asset.motion.playbackRate}×]` : "";
        return `${String(slot.slotIndex).padStart(2, "0")}. 素材#${asset.id} ${asset.zhTitle}（${asset.polarity} · ${(slot.durationFrames / fps).toFixed(2)}s${copy}${veoTag}）`;
      }),
    ];
    navigator.clipboard?.writeText(lines.filter(Boolean).join("\n"));
    onToast("已复制当前完整排片定稿单，可直接发给 AI 执行渲染或复核！");
  };

  const stageCalStyle = buildMediaTransform(curAsset.calibration);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Toolbar */}
      <div className="filter-bar">
        <div className="flex-row" style={{ gap: 6 }}>
          <button className="btn btn-jade" onClick={onTogglePlay}>
            {audioState.isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {audioState.isPlaying ? "暂停舞台 (Space)" : "从头试看全片"}
          </button>
          <button className="btn btn-xs" onClick={onRestart}>
            <SkipBack size={12} /> 重头
          </button>
          <div style={{ width: 1, height: 18, background: "var(--border-strong)" }}></div>
          {PRESET_KEYS.filter((pk) => pk !== "round-match" || project.canvas.guide === "circle").map((pk) => (
            <button
              key={pk}
              className={`btn btn-xs ${project.audio.activePresetId === pk ? "btn-active" : ""}`}
              onClick={() => onSwitchPreset(pk)}
            >
              {pk === "round-match" ? "圆形接镜" : pk + " 卡"}
            </button>
          ))}
          <div style={{ width: 1, height: 18, background: "var(--border-strong)" }}></div>
          <button
            className={`btn btn-xs ${sortMode === "swap" ? "btn-active" : ""}`}
            onClick={() => setSortMode("swap")}
          >
            <ArrowLeftRight size={12} /> 互换模式
          </button>
          <button
            className={`btn btn-xs ${sortMode === "insert" ? "btn-active" : ""}`}
            onClick={() => setSortMode("insert")}
          >
            插入顺移
          </button>
          <button
            className={`btn btn-xs ${lockClosing ? "btn-sky-active" : ""}`}
            onClick={() => setLockClosing((v) => !v)}
            title="开启后防止误拖改变终幕槽位"
          >
            {lockClosing ? <Lock size={11} /> : <Unlock size={11} />}
            {lockClosing ? "终幕已锁" : "终幕解锁"}
          </button>
        </div>

        <div className="flex-row" style={{ gap: 6 }}>
          <button
            className={`btn btn-xs ${highlightVeo ? "btn-jade-active" : ""}`}
            onClick={() => setHighlightVeo((v) => !v)}
          >
            高亮真视频 ({activeVeoCount})
          </button>
          <button className={`btn btn-xs ${showText ? "btn-active" : ""}`} onClick={() => setShowText((v) => !v)}>
            叠字：{showText ? "开" : "关"}
          </button>
          <button
            className={`btn btn-xs ${showArc ? "btn-gold-active" : ""}`}
            onClick={() => setShowArc((v) => !v)}
          >
            <Compass size={12} /> {project.canvas.guide === "circle" ? "圆心参考" : "锁弧线"}：{showArc ? "开" : "关"}
          </button>
          <button className="btn btn-xs" onClick={onUndo} disabled={!canUndo}>
            <RotateCcw size={12} /> 撤销
          </button>
          <button className="btn btn-xs" onClick={onResetOrder} title="恢复素材默认 01→N 顺序">
            重置默认序
          </button>
          <button className="btn btn-xs btn-gold-active" onClick={handleCopyFinalOrder}>
            <Copy size={12} /> 复制排片单
          </button>
        </div>
      </div>

      {/* Docked Live Cinema Stage */}
      <div className="stage-dock">
        <div className={`cinema-stage ${beatFlash ? "beat-flash" : ""}`}>
          {fileMtimes[curAsset.stillFile] ? (
            <img
              className="still-bg"
              style={stageCalStyle}
              src={projectAssetUrl(project.meta.id, curAsset.stillFile, fileMtimes[curAsset.stillFile])}
              alt={curAsset.zhTitle}
            />
          ) : (
            <div className="missing-still-placeholder" style={{ position: "absolute", inset: 0, zIndex: 1 }}>
              <span className="badge badge-gold">待 AI 生成静图</span>
              <span className="mono" style={{ fontSize: 11, color: "var(--text-3)" }}>
                {curAsset.stillFile}
              </span>
            </div>
          )}

          <div className="vid-pool" ref={videoPoolRef}>
            {project.assets
              .filter((a) => Boolean(a.motion?.videoFile))
              .map((a) => (
                <video
                  key={a.id}
                  data-asset-id={a.id}
                  style={buildMediaTransform(a.calibration)}
                  src={projectAssetUrl(project.meta.id, a.motion.videoFile!, fileMtimes[a.motion.videoFile!])}
                  muted
                  playsInline
                  preload="auto"
                  className={curAsset.id === a.id && Boolean(curAsset.motion?.videoFile) ? "active" : ""}
                ></video>
              ))}
          </div>

          {showArc && (
            <svg className="overlay-svg" viewBox="0 0 1920 1080" preserveAspectRatio="none" style={{ zIndex: 5 }}>
              {project.canvas.guide === "circle" ? (
                <circle cx={ROUND_MATCH_GUIDE.cx} cy={ROUND_MATCH_GUIDE.cy} r={ROUND_MATCH_GUIDE.radius}
                fill="none" stroke="#FFEE28" strokeWidth="4" strokeDasharray="16 10" />
              ) : (
                <path d={arcPath} fill="none" stroke="#FFEE28" strokeWidth="4.5" strokeDasharray="16 10" opacity="0.92" />
              )}
              {project.canvas.guide !== "circle" && !typo.shotTitles && curSlot.textGroup !== "none" &&
                (isClosing ? (
                  <>
                    <line x1="540" y1="340" x2="1380" y2="340" stroke="#00F0FF" strokeWidth="3" strokeDasharray="10 7" opacity="0.88" />
                    <line x1="540" y1="430" x2="1380" y2="430" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.72" />
                  </>
                ) : (
                  <>
                    <line x1="340" y1="454" x2="1580" y2="454" stroke="#00F0FF" strokeWidth="3" strokeDasharray="10 7" opacity="0.88" />
                    <line x1="340" y1="562" x2="1580" y2="562" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.72" />
                  </>
                ))}
            </svg>
          )}

          {watermarkSrc && (
            <img
              className="stage-watermark"
              style={{ opacity: project.exportWatermark.opacity }}
              src={watermarkSrc}
              alt="成片水印预览"
            />
          )}

          <TypographyOverlay
            shotTitles={typo.shotTitles}
            typography={typo} asset={curAsset} slot={curSlot} frame={curFrame}
            text={curCopy}
            isClosing={isClosing}
            ink={curInk}
            fontSize={continuousPx}
            baselineY={curSlot.baselineY}
            arcRadius={typo.arcRadius}
            show={showText}
          />

          <div className="stage-grain"></div>

          <div className="stage-hud">
            <span>#{String(curSlot.slotIndex).padStart(2, "0")} / {activeCount}</span>
            <span style={{ color: "var(--gold)" }}>{audioState.currentTime.toFixed(2)}s</span>
            <span style={{ color: "var(--text-2)" }}>f{String(curFrame).padStart(3, "0")}</span>
            {curAsset.motion?.videoFile && (
              <span style={{ color: "#4ADE80" }}>VEO {curAsset.motion.playbackRate}×</span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="flex-row" style={{ justifyContent: "space-between" }}>
            <div>
              <strong style={{ fontSize: 14.5 }}>
                #{String(curSlot.slotIndex).padStart(2, "0")} · {curAsset.zhTitle}
              </strong>
              <div style={{ fontSize: 12, color: "var(--text-2)", marginTop: 2 }}>
                {curSlot.act} · {(curSlot.startFrame / fps).toFixed(2)}s–
                {((curSlot.startFrame + curSlot.durationFrames) / fps).toFixed(2)}s ({curSlot.durationFrames}f) ·{" "}
                {curSlot.tip}
              </div>
            </div>
            <div className="flex-row">
              {totalPairs > 0 && (
                <span className={`badge mono ${altHitCount >= totalPairs - 4 ? "badge-jade" : "badge-gold"}`}>
                  明暗交替 {altHitCount}/{totalPairs}
                </span>
              )}
              <span className="badge badge-jade">真视频占片长 {veoPct}%</span>
              <span className={`badge badge-${curAsset.polarity}`}>
                {curAsset.polarity === "L" ? "亮底 L" : "暗底 D"}
              </span>
            </div>
          </div>

          <div className="timeline-track">
            {project.slots.map((s, idx) => {
              const asset = assetsById[activeIds[idx]];
              return (
                <div
                  key={s.slotIndex}
                  className={`tl-block ${s.beatLevel} ${idx === safeIdx ? "active" : ""} ${asset?.motion?.videoFile ? "has-veo" : ""}`}
                  style={{ flex: s.durationFrames }}
                  title={`#${s.slotIndex} · ${asset?.zhTitle || ""}`}
                  onClick={() => onSeekToSlot(idx, true)}
                ></div>
              );
            })}
          </div>

          {/* Smooth draggable audio scrubber right under the beat strip */}
          <div className="scrubber-row">
            <span className="mono" style={{ fontSize: 10.5, color: "var(--gold)", minWidth: 44 }}>
              {audioState.currentTime.toFixed(2)}s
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
            <span className="mono" style={{ fontSize: 10.5, color: "var(--text-3)", minWidth: 88, textAlign: "right" }}>
              {totalSec.toFixed(2)}s · {project.canvas.totalFrames}f
            </span>
          </div>

          <div className="flex-row" style={{ justifyContent: "space-between", fontSize: 11.5, color: "var(--text-2)" }}>
            <div className="flex-row" style={{ gap: 10 }}>
              <span><strong style={{ color: "var(--accent)" }}>■</strong> 强重拍/爆点</span>
              <span><strong style={{ color: "var(--violet)" }}>■</strong> 1s+ 长镜位</span>
              <span><strong style={{ color: "var(--sky)" }}>■</strong> 终幕落版</span>
              <span><strong style={{ color: "#4ADE80" }}>▂</strong> 真视频</span>
            </div>
            <span className="mono">拖拽卡片即刻自动保存 project.json</span>
          </div>

          <div className="info-box" style={{ padding: "8px 12px" }}>
            <div style={{ fontSize: 11.5, color: "var(--text-2)", lineHeight: 1.55 }}>
              <strong style={{ color: "var(--text)" }}>槽位锁死 + 构图微调：</strong>
              时长、重拍与四幕弧字绑定在槽位上，拖拽卡片只换素材；点击卡片「微调」可实时校准单镜缩放、上下偏移与叠字基线，直接同步至 1080p 渲染引擎。
            </div>
          </div>
        </div>
      </div>

      {/* Active Slots Grid */}
      <div className="flex-row" style={{ justifyContent: "space-between" }}>
        <strong style={{ fontSize: 14 }}>入选成片槽位（共 {activeCount} 卡）</strong>
        <span style={{ fontSize: 11.5, color: "var(--text-2)" }}>
          当前模式：{sortMode === "swap" ? "互换位置（推荐）" : "插入顺移"} · {lockClosing ? "终幕槽位已锁定" : "终幕已解锁"}
        </span>
      </div>

      <div className="sorter-grid">
        {project.slots.map((slot, idx) => {
          const aid = activeIds[idx];
          const asset = assetsById[aid];
          if (!asset) return null;
          const prevPol = idx > 0 ? assetsById[activeIds[idx - 1]]?.polarity : null;
          const hasClash = prevPol && prevPol === asset.polarity && idx < activeCount - 1;
          const slotCopy = shotCopy(typo, slot, asset);
          const hasVeo = Boolean(asset.motion?.videoFile);
          const isDim = highlightVeo && !hasVeo;
          const startSec = slot.startFrame / fps;
          const endSec = (slot.startFrame + slot.durationFrames) / fps;
          const isLockedCard = lockClosing && idx === closingIdx;
          const isCalOpen = calibratingSlot === slot.slotIndex;

          // Compute card overlay text size at slot midpoint
          const midFrame = slot.startFrame + Math.floor(slot.durationFrames / 2);
          const cardRamp = Math.min(
            1,
            Math.max(0, (midFrame - typo.startFrame) / Math.max(1, typo.endFrame - typo.startFrame))
          );
          const cardFontSize = typo.startPx + cardRamp * (typo.endPx - typo.startPx);
          const cardInk: "white" | "black" = asset.polarity === "L" ? "black" : "white";
          const cardCalStyle = buildMediaTransform(asset.calibration);

          return (
            <div
              key={slot.slotIndex}
              className={`slot-card beat-${slot.beatLevel} ${idx === safeIdx ? "playing-now" : ""} ${dragOver === idx ? "drag-over" : ""} ${isDim ? "dimmed" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOver !== idx) setDragOver(idx);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                handleDropOn(idx);
              }}
            >
              <div className="slot-top">
                <div className="slot-row">
                  <div className="flex-row" style={{ gap: 5 }}>
                    <span className="slot-num">
                      #{String(slot.slotIndex).padStart(2, "0")}
                      {isLockedCard ? " 🔒" : ""}
                    </span>
                    <span className="badge mono">{(slot.durationFrames / fps).toFixed(2)}s · {slot.durationFrames}f</span>
                    {slotCopy && !typo.shotTitles && <span className="badge badge-violet">“{slotCopy}”</span>}
                  </div>
                  <div className="flex-row" style={{ gap: 4 }}>
                    <button
                      className={`btn btn-xs ${isCalOpen ? "btn-gold-active" : "btn-ghost"}`}
                      title="微调缩放、上下偏移与叠字基线"
                      onClick={() => setCalibratingSlot((cur) => (cur === slot.slotIndex ? null : slot.slotIndex))}
                    >
                      <Sliders size={10} /> 微调
                    </button>
                    <button className="btn btn-xs" onClick={() => onAuditionSlot(idx)}>
                      <Play size={10} /> 听节拍
                    </button>
                  </div>
                </div>
                <div className="slot-row">
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: slot.beatLevel === "heavy" ? "var(--accent)" : "var(--text-2)",
                    }}
                  >
                    {slot.beatLabel}
                  </span>
                  <span className="mono" style={{ fontSize: 10.5, color: "var(--text-3)" }}>
                    {startSec.toFixed(2)}s–{endSec.toFixed(2)}s
                  </span>
                </div>
                {slot.tip && <div className="slot-tip-line">{slot.tip}</div>}
                <div className="dur-bar-bg">
                  <div
                    className={`dur-bar-fill beat-bg-${slot.beatLevel}`}
                    style={{ width: `${Math.min(100, Math.round(((slot.durationFrames / fps) / 1.35) * 100))}%` }}
                  ></div>
                </div>
              </div>

              <div
                className="drag-body"
                draggable={!isLockedCard}
                style={isLockedCard ? { cursor: "default" } : undefined}
                onDragStart={() => {
                  if (!isLockedCard) setDragFrom(idx);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
              >
                <div className="frame-16x9" onClick={() => onSeekToSlot(idx, false)}>
                  {playingCardId === asset.id && hasVeo ? (
                    <video
                      style={cardCalStyle}
                      src={projectAssetUrl(project.meta.id, asset.motion.videoFile!, fileMtimes[asset.motion.videoFile!])}
                      autoPlay
                      muted
                      loop
                      playsInline
                    ></video>
                  ) : fileMtimes[asset.stillFile] ? (
                    <img
                      style={cardCalStyle}
                      src={projectAssetUrl(project.meta.id, asset.stillFile, fileMtimes[asset.stillFile])}
                      alt={asset.zhTitle}
                      loading="lazy"
                    />
                  ) : (
                    <div className="missing-still-placeholder">
                      <span className="badge badge-gold">待 AI 生成静图</span>
                      <span className="mono" style={{ fontSize: 10.5, color: "var(--text-3)" }}>
                        {asset.stillFile}
                      </span>
                    </div>
                  )}
                  {showArc && (
                    <svg className="overlay-svg" viewBox="0 0 1920 1080" preserveAspectRatio="none" style={{ zIndex: 5 }}>
                      {project.canvas.guide === "circle" ? (
                        <circle cx={ROUND_MATCH_GUIDE.cx} cy={ROUND_MATCH_GUIDE.cy} r={ROUND_MATCH_GUIDE.radius}
                fill="none" stroke="#FFEE28" strokeWidth="4" strokeDasharray="16 10" />
                      ) : (
                        <path d={arcPath} fill="none" stroke="#FFEE28" strokeWidth="4.5" strokeDasharray="16 10" opacity="0.9" />
                      )}
                      {!typo.shotTitles && slot.textGroup !== "none" &&
                        (slot.textGroup === "closing" ? (
                          <>
                            <line x1="540" y1="340" x2="1380" y2="340" stroke="#00F0FF" strokeWidth="3.5" strokeDasharray="10 7" opacity="0.86" />
                            <line x1="540" y1="430" x2="1380" y2="430" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.72" />
                          </>
                        ) : (
                          <>
                            <line x1="340" y1="454" x2="1580" y2="454" stroke="#00F0FF" strokeWidth="3.5" strokeDasharray="10 7" opacity="0.86" />
                            <line x1="340" y1="562" x2="1580" y2="562" stroke="#00F0FF" strokeWidth="2.5" strokeDasharray="10 7" opacity="0.72" />
                          </>
                        ))}
                    </svg>
                  )}
                  {showText && slotCopy && (
                    <TypographyOverlay
                      shotTitles={typo.shotTitles}
                      typography={typo} asset={asset} slot={slot}
                      text={slotCopy}
                      isClosing={slot.textGroup === "closing"}
                      ink={cardInk}
                      fontSize={cardFontSize}
                      baselineY={slot.baselineY}
                      arcRadius={typo.arcRadius}
                      show={true}
                    />
                  )}
                  {hasVeo && (
                    <>
                      <span className="veo-chip">真视频 {asset.motion.grade || "OK"}</span>
                      <button
                        className="veo-inline-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPlayingCardId((cur) => (cur === asset.id ? null : asset.id));
                        }}
                      >
                        {playingCardId === asset.id ? "停止预览" : "试看动效"}
                      </button>
                    </>
                  )}
                </div>

                {/* Inline Calibration Drawer */}
                {isCalOpen && (
                  <div className="calibration-drawer" onClick={(e) => e.stopPropagation()}>
                    <div className="cal-row">
                      <span>缩放</span>
                      <input
                        type="range"
                        min="0.95"
                        max="1.35"
                        step="0.01"
                        value={asset.calibration?.scale ?? 1.04}
                        onChange={(e) =>
                          onUpdateAsset(asset.id, {
                            calibration: { ...asset.calibration, scale: Number(e.target.value) },
                          })
                        }
                      />
                      <span className="mono">{(asset.calibration?.scale ?? 1.04).toFixed(2)}×</span>
                    </div>
                    <div className="cal-row">
                      <span>上下偏移</span>
                      <input
                        type="range"
                        min="-140"
                        max="140"
                        step="4"
                        value={asset.calibration?.offsetY ?? 0}
                        onChange={(e) =>
                          onUpdateAsset(asset.id, {
                            calibration: { ...asset.calibration, offsetY: Number(e.target.value) },
                          })
                        }
                      />
                      <span className="mono">{asset.calibration?.offsetY ?? 0}px</span>
                    </div>
                    {!typo.shotTitles && slot.textGroup !== "none" && (
                      <div className="cal-row">
                        <span>叠字基线</span>
                        <input
                          type="range"
                          min="260"
                          max="640"
                          step="4"
                          value={slot.baselineY ?? (slot.textGroup === "closing" ? 368 : 516)}
                          onChange={(e) => onUpdateSlot(slot.slotIndex, { baselineY: Number(e.target.value) })}
                        />
                        <span className="mono">y={slot.baselineY ?? (slot.textGroup === "closing" ? 368 : 516)}</span>
                      </div>
                    )}
                    <div className="flex-row" style={{ justifyContent: "space-between", marginTop: 2 }}>
                      <div className="flex-row" style={{ gap: 4 }}>
                        <button
                          className="btn btn-xs"
                          onClick={() =>
                            onUpdateAsset(asset.id, { polarity: asset.polarity === "L" ? "D" : "L" })
                          }
                        >
                          切 {asset.polarity === "L" ? "D" : "L"}
                        </button>
                        <button
                          className={`btn btn-xs ${asset.qcStatus === "redraw" ? "btn-active" : ""}`}
                          onClick={() => {
                            onUpdateAsset(asset.id, {
                              qcStatus: asset.qcStatus === "redraw" ? "approved" : "redraw",
                            });
                            onToast(
                              asset.qcStatus === "redraw"
                                ? `素材 #${asset.id} 已改回「通过」`
                                : `已将素材 #${asset.id} 标记为「重绘」（可在 02 静图盲审导出修改清单）`
                            );
                          }}
                        >
                          {asset.qcStatus === "redraw" ? "取消重绘" : "标重绘"}
                        </button>
                      </div>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() =>
                          onUpdateAsset(asset.id, {
                            calibration: { scale: 1.04, offsetX: 0, offsetY: 0 },
                          })
                        }
                      >
                        恢复默认
                      </button>
                    </div>
                  </div>
                )}

                <div className="card-body">
                  <div className="card-title">{asset.zhTitle}</div>
                  {hasVeo && asset.motion.note && (
                    <div className="veo-audit-pill" title={asset.motion.note}>
                      [{asset.motion.grade || "OK"} · t={(asset.motion.startOffsetSec || 0).toFixed(2)}s · {asset.motion.playbackRate || 1}×] {asset.motion.note}
                    </div>
                  )}
                  <div className="flex-row" style={{ gap: 5 }}>
                    <span className={`badge badge-${asset.polarity}`}>
                      {asset.polarity === "L" ? "亮底 L" : "暗底 D"}
                    </span>
                    <span className="badge mono">素材 #{asset.id}</span>
                    {asset.qcStatus === "redraw" && <span className="badge badge-accent">待重绘</span>}
                    {hasClash && <span className="badge badge-gold">同明暗连镜</span>}
                  </div>

                  <div className="flex-row" style={{ marginTop: "auto", paddingTop: 4, justifyContent: "space-between" }}>
                    <div className="flex-row" style={{ gap: 4 }}>
                      <button
                        className="btn btn-xs"
                        disabled={idx === 0 || isLockedCard}
                        onClick={() => safeReorder(idx, idx - 1, "swap")}
                      >
                        ◀
                      </button>
                      <button
                        className="btn btn-xs"
                        disabled={idx === activeCount - 1 || isLockedCard || (lockClosing && idx + 1 === closingIdx)}
                        onClick={() => safeReorder(idx, idx + 1, "swap")}
                      >
                        ▶
                      </button>
                    </div>
                    <div className="flex-row" style={{ gap: 4 }}>
                      <span style={{ fontSize: 11, color: "var(--text-3)" }}>换至 #</span>
                      <input
                        className="jump-input"
                        disabled={isLockedCard}
                        value={jumpDrafts[idx] ?? ""}
                        placeholder={String(slot.slotIndex)}
                        onChange={(e) => setJumpDrafts((d) => ({ ...d, [idx]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const n = parseInt(jumpDrafts[idx] || "", 10);
                            if (n >= 1 && n <= activeCount && n - 1 !== idx) {
                              safeReorder(idx, n - 1, sortMode);
                              setJumpDrafts((d) => ({ ...d, [idx]: "" }));
                            }
                          }
                        }}
                      />
                      <button
                        className="btn btn-xs"
                        disabled={isLockedCard}
                        onClick={() => {
                          const n = parseInt(jumpDrafts[idx] || "", 10);
                          if (n >= 1 && n <= activeCount && n - 1 !== idx) {
                            safeReorder(idx, n - 1, sortMode);
                            setJumpDrafts((d) => ({ ...d, [idx]: "" }));
                          } else {
                            onToast(`请输入 1–${activeCount} 之间的目标槽位号`);
                          }
                        }}
                      >
                        跳转
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Reserve Pool */}
      {reserveIds.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <div className="divider"></div>
          <strong style={{ fontSize: 14 }}>
            备选 / 淘汰素材池（剩余 {reserveIds.length} 镜 · 可直接拖入上方任意槽位互换）
          </strong>
          <div className="reserve-grid">
            {reserveIds.map((aid, rIdx) => {
              const globalIdx = activeCount + rIdx;
              const asset = assetsById[aid];
              if (!asset) return null;
              return (
                <div
                  key={aid}
                  className="reserve-card"
                  draggable
                  onDragStart={() => setDragFrom(globalIdx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOn(globalIdx);
                  }}
                >
                  <div className="frame-16x9">
                    <img
                      src={projectAssetUrl(project.meta.id, asset.stillFile, fileMtimes[asset.stillFile])}
                      alt={asset.zhTitle}
                      loading="lazy"
                    />
                    {asset.motion?.videoFile && <span className="veo-chip">真视频 {asset.motion.grade || "OK"}</span>}
                  </div>
                  <div className="card-body">
                    <div className="card-title">#{asset.id} · {asset.zhTitle}</div>
                    <div className="flex-row" style={{ justifyContent: "space-between", gap: 4 }}>
                      <span className={`badge badge-${asset.polarity}`}>
                        {asset.polarity === "L" ? "亮底 L" : "暗底 D"}
                      </span>
                      <div className="flex-row" style={{ gap: 4 }}>
                        <span style={{ fontSize: 11, color: "var(--text-3)" }}>换入 #</span>
                        <input
                          className="jump-input"
                          type="number"
                          min={1}
                          max={activeCount}
                          value={reserveTargets[aid] ?? String(Math.min(11, Math.max(1, activeCount - 1)))}
                          onChange={(e) => setReserveTargets((m) => ({ ...m, [aid]: e.target.value }))}
                        />
                        <button
                          className="btn btn-xs btn-active"
                          onClick={() => {
                            const raw = parseInt(
                              reserveTargets[aid] ?? String(Math.min(11, Math.max(1, activeCount - 1))),
                              10
                            );
                            const targetIdx = Math.max(0, Math.min(activeCount - 1, (raw || 1) - 1));
                            safeReorder(globalIdx, targetIdx, "swap");
                          }}
                        >
                          换入
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

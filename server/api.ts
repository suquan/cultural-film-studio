import { AuditError, runStudioAudit } from "./audit";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import multer from "multer";
import { getVisualStyle, isVisualStyleId, VISUAL_STYLES } from "../shared/visualStyles";
import { roundMatchDefaults, roundMatchTimeline } from "../shared/roundMatch";
import { ProjectSchema, RenderModeSchema, type AssetItem, type ProjectData } from "../shared/schema";
import { TIMELINE_PRESETS, buildTimelineSlots, getPresetKey, getSelectablePresetKey } from "../shared/presets";
import {
  analyzeAudioWaveform,
  checkSystemDoctor,
  collectProjectFileMtimes,
  computeRgbRmse,
  computeRgbSignature,
  detectImagePolarity,
  masterAudioLoudnorm,
  openLocalFolder,
  packMotionCandidateStills,
  scanDownloadsForMotionClips,
  snapSlotsToRealDrumOnsets,
  unlockAndInspectMotionClip,
} from "./media";
import {
  PROJECTS_DIR,
  REPO_ROOT,
  assertSafeSlug,
  ensureProjectSubdirs,
  getProjectDir,
  getProjectJsonPath,
} from "./paths";
import { getRenderEmitter, getRenderJob, RenderRejectedError, startProjectRenderJob } from "./renderer";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 250 * 1024 * 1024 },
});

/** Track timestamps of writes initiated by this server so fs.watch distinguishes external Agent writes */
const recentSelfWriteMs = new Map<string, number>();

function readProject(slug: string): ProjectData {
  const jsonPath = getProjectJsonPath(slug);
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Project "${slug}" not found.`);
  }
  const raw = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
  const project = ProjectSchema.parse(raw);
  if (project.meta.id !== slug) throw new Error("目录名与工程 meta.id 不一致，请先核实工程。");
  return project;
}

function writeProjectAtomic(slug: string, project: ProjectData): { project: ProjectData; projectMtimeMs: number } {
  const valid = ProjectSchema.parse({
    ...project,
    meta: { ...project.meta, updatedAt: new Date().toISOString() },
  });
  if (valid.meta.id !== slug) throw new Error("工程 ID 与保存目录不一致。");
  const jsonPath = getProjectJsonPath(slug);
  const tmpPath = `${jsonPath}.tmp`;
  recentSelfWriteMs.set(slug, Date.now());
  fs.writeFileSync(tmpPath, JSON.stringify(valid, null, 2), "utf-8");
  fs.renameSync(tmpPath, jsonPath);
  const st = fs.statSync(jsonPath);
  return { project: valid, projectMtimeMs: Math.round(st.mtimeMs) };
}

function getProjectDetailPayload(slug: string) {
  const project = readProject(slug);
  const pDir = getProjectDir(slug);
  let waveform: number[] = [];
  if (project.audio.waveformFile) {
    const wfPath = path.join(pDir, project.audio.waveformFile);
    if (fs.existsSync(wfPath)) {
      try {
        waveform = JSON.parse(fs.readFileSync(wfPath, "utf-8"));
      } catch {
        waveform = [];
      }
    }
  }
  const projectMtimeMs = Math.round(fs.statSync(getProjectJsonPath(slug)).mtimeMs);
  const fileMtimes = collectProjectFileMtimes(pDir);
  return { project, waveform, fileMtimes, projectMtimeMs, studioRoot: REPO_ROOT };
}

export function createApiRouter(getServerOrigin: () => string): express.Router {
  const router = express.Router();

  // 1. System Doctor
  router.get("/system/doctor", async (_req, res) => {
    try {
      res.json(await checkSystemDoctor());
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 2. List all projects (sorted by most recently updated, demo-china pinned at bottom if user has active projects)
  router.get("/projects", (_req, res) => {
    try {
      fs.mkdirSync(PROJECTS_DIR, { recursive: true });
      const entries = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true });
      const list = [];
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        const pJson = path.join(PROJECTS_DIR, e.name, "project.json");
        if (!fs.existsSync(pJson)) continue;
        try {
          const data = readProject(e.name);
          list.push({
            id: data.meta.id,
            title: data.meta.title,
            theme: data.meta.theme,
            updatedAt: data.meta.updatedAt,
            slotCount: data.slots.length,
            assetCount: data.assets.length,
            motionCount: data.assets.filter((a) => Boolean(a.motion?.videoFile)).length,
            durationSec: data.audio.durationSec,
          });
        } catch {
          // ignore malformed folders
        }
      }
      list.sort((a, b) => {
        if (a.id === "demo-china" && b.id !== "demo-china") return 1;
        if (b.id === "demo-china" && a.id !== "demo-china") return -1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
      res.json({ projects: list });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 3. Create a new project from preset
  router.post("/projects", (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.body?.id || "").trim());
      const title = String(req.body?.title || slug).trim();
      const theme = String(req.body?.theme || title).trim();
      const requestedStyle = req.body?.styleId;
      if (requestedStyle !== undefined && !isVisualStyleId(requestedStyle)) {
        res.status(400).json({error:"未知的视觉风格"});
        return;
      }
      // 兼容只传圆形节奏预设的旧客户端。新客户端独立选择两者。
      const styleId = requestedStyle ?? (req.body?.presetId === "round-match" ? "round-match" : "arc");
      const profile = VISUAL_STYLES[styleId as keyof typeof VISUAL_STYLES];
      const presetId = getSelectablePresetKey(req.body?.presetId) ?? "36";
      const slots = buildTimelineSlots(presetId);
      const round = styleId === "round-match" ? roundMatchDefaults(theme, slots) : undefined;

      const pDir = getProjectDir(slug);
      if (fs.existsSync(getProjectJsonPath(slug))) {
        res.status(409).json({ error: `项目目录 "${slug}" 已存在` });
        return;
      }

      ensureProjectSubdirs(slug);

      let audioSource = "";
      let waveformFile: string | null = null;
      const demoAudio = path.join(PROJECTS_DIR, "demo-china", "audio", "demo_china_beats_24s.m4a");
      const demoWave = path.join(PROJECTS_DIR, "demo-china", "audio", "waveform.json");
      if (fs.existsSync(demoAudio)) {
        fs.copyFileSync(demoAudio, path.join(pDir, "audio", "starter_beats_24s.m4a"));
        audioSource = "audio/starter_beats_24s.m4a";
      }
      if (fs.existsSync(demoWave)) {
        fs.copyFileSync(demoWave, path.join(pDir, "audio", "waveform.json"));
        waveformFile = "audio/waveform.json";
      }

      const preset = TIMELINE_PRESETS[presetId];
      const now = new Date().toISOString();
      const project: ProjectData = {
        schemaVersion: "1.1.0",
        styleId: profile.id,
        meta: { id: slug, title, theme, createdAt: now, updatedAt: now },
        directorPlan: round?.directorPlan ?? { logline: "", visualTone: "", acts: [], musicPrompts: [] },
        canvas: {
          width: 1920,
          height: 1080,
          fps: 24,
          totalFrames: preset.totalFrames,
          arcCx: 960,
          arcApexY: 560,
          arcRadius: 2200,
          filmGrainOpacity: 0.045,
          ...(round ? {fadeIn:false} : {}),
        },
        audio: {
          sourceFile: audioSource,
          masteredFile: null,
          waveformFile,
          durationSec: Number((preset.totalFrames / 24).toFixed(2)),
          lufs: -14.0,
          truePeakDb: -1.0,
          activePresetId: presetId,
        },
        typography: {
          startFrame: preset.typeStartFrame,
          endFrame: preset.typeEndFrame,
          startPx: 74,
          endPx: 224,
          arcRadius: 3400,
          acts: {
            act3_a: "There’s",
            act3_b: "more to",
            act3_c: "discover",
            closing: theme,
          },
          ...round?.typography,
        },
        exportWatermark: {
          enabled: false,
          lightBgLogo: "",
          darkBgLogo: "",
          heightPx: 44,
          opacity: 0.4,
        },
        order: [],
        slots: round?.slots ?? slots,
        assets: [],
        lastRender: null,
      };

      const saved = writeProjectAtomic(slug, project);
      res.status(201).json({ ...getProjectDetailPayload(slug), ...saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 4. Get single project + waveform + fileMtimes (cache busting!)
  router.get("/projects/:id", (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      res.json(getProjectDetailPayload(slug));
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.post("/projects/:id/audit", async (req, res) => {
    if (!req.is("application/json")) {
      res.status(400).json({error: "请通过工作台提交当前的工程版本。"});
      return;
    }
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const report = await runStudioAudit(slug, req.body?.expectedMtimeMs);
      res.json(report);
    } catch (error) {
      if (error instanceof AuditError) {
        res.status(error.status).json({error: error.message});
      } else {
        res.status(500).json({error: "检查未完成，请核实工程格式、静图与本机 FFmpeg。"});
      }
    }
  });

  // 5. Watch project folder via SSE so external AI Agent edits notify the browser instantly
  router.get("/projects/:id/watch", (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const pDir = getProjectDir(slug);
      if (!fs.existsSync(pDir)) {
        res.status(404).end();
        return;
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();
      res.write(`data: ${JSON.stringify({ type: "connected", slug })}\n\n`);

      let timer: NodeJS.Timeout | null = null;
      const watchers: fs.FSWatcher[] = [];
      const watchTargets = [pDir, path.join(pDir, "stills"), path.join(pDir, "videos"), path.join(pDir, "audio")];

      const triggerNotify = (reason: string) => {
        // Ignore our own PUT writes within 1200ms
        const lastSelf = recentSelfWriteMs.get(slug) || 0;
        if (Date.now() - lastSelf < 1200 && reason.includes("project.json")) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          try {
            const st = fs.existsSync(getProjectJsonPath(slug))
              ? Math.round(fs.statSync(getProjectJsonPath(slug)).mtimeMs)
              : 0;
            res.write(
              `data: ${JSON.stringify({ type: "external-change", reason, projectMtimeMs: st, ts: Date.now() })}\n\n`
            );
          } catch {
            // ignore closed stream
          }
        }, 300);
      };

      for (const dir of watchTargets) {
        if (!fs.existsSync(dir)) continue;
        try {
          const w = fs.watch(dir, (_ev, fname) => {
            if (!fname || String(fname).endsWith(".tmp")) return;
            triggerNotify(String(fname));
          });
          watchers.push(w);
        } catch {
          // ignore watch limit
        }
      }

      req.on("close", () => {
        if (timer) clearTimeout(timer);
        watchers.forEach((w) => w.close());
      });
    } catch {
      res.status(400).end();
    }
  });

  // 6. Save full project state (with optional expectedMtimeMs guard against overwriting fresh Agent writes)
  router.put("/projects/:id", (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const expectedMtimeMs = req.headers["x-expected-mtime"] ? Number(req.headers["x-expected-mtime"]) : null;
      const force = req.query.force === "1";

      if (expectedMtimeMs && !force && fs.existsSync(getProjectJsonPath(slug))) {
        const diskMtimeMs = Math.round(fs.statSync(getProjectJsonPath(slug)).mtimeMs);
        if (diskMtimeMs > expectedMtimeMs + 500) {
          res.status(409).json({
            error: "磁盘上的 project.json 已被外部 AI Agent 更新，请先同步最新数据避免覆盖",
            diskMtimeMs,
          });
          return;
        }
      }

      const saved = writeProjectAtomic(slug, req.body);
      res.json({
        project: saved.project,
        projectMtimeMs: saved.projectMtimeMs,
        fileMtimes: collectProjectFileMtimes(getProjectDir(slug)),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 7. Upload stills (single replacement or batch append, auto-detects L/D polarity, sets pending or approved)
  router.post("/projects/:id/upload/still", upload.array("files", 60), async (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      ensureProjectSubdirs(slug);
      const project = readProject(slug);
      const files = (req.files as Express.Multer.File[]) || [];
      const replaceAssetId = req.body?.assetId ? String(req.body.assetId) : null;

      if (!files.length) {
        res.status(400).json({ error: "请至少选择一个图片文件" });
        return;
      }

      const pDir = getProjectDir(slug);
      const updatedAssets = [...project.assets];
      const updatedOrder = [...project.order];

      for (const file of files) {
        const ext = (path.extname(file.originalname) || ".jpg").toLowerCase().replace(/[^a-z0-9.]/g, "");
        const safeExt = [".png", ".jpg", ".jpeg", ".webp"].includes(ext) ? ext : ".jpg";

        if (replaceAssetId && files.length === 1) {
          const idx = updatedAssets.findIndex((a) => a.id === replaceAssetId);
          if (idx >= 0) {
            const rel = `stills/shot_${replaceAssetId}_${Date.now()}${safeExt}`;
            const abs = path.join(pDir, rel);
            fs.writeFileSync(abs, file.buffer);
            const pol = await detectImagePolarity(abs);
            updatedAssets[idx] = {
              ...updatedAssets[idx],
              stillFile: rel,
              polarity: pol,
              qcStatus: "pending",
              qcNote: "",
            };
            continue;
          }
        }

        const nextNum = updatedAssets.length + 1;
        const newId = String(nextNum).padStart(2, "0");
        const rel = `stills/shot_${newId}_${Date.now()}${safeExt}`;
        const abs = path.join(pDir, rel);
        fs.writeFileSync(abs, file.buffer);
        const pol = await detectImagePolarity(abs);
        const stem = path.basename(file.originalname, path.extname(file.originalname));
        const newItem: AssetItem = {
          id: newId,
          zhTitle: stem || `分镜素材 #${newId}`,
          enTitle: stem,
          area: "自定义上传",
          shotBrief: "",
          imagePrompt: "",
          polarity: pol,
          stillFile: rel,
          qcStatus: "pending",
          qcNote: "",
          vfx: "mist_drift",
          calibration: { scale: 1.04, offsetX: 0, offsetY: 0 },
          motion: {
            submitted: false,
            motionIdea: "",
            prompt: "",
            videoFile: null,
            stripFile: null,
            elstUnlocked: false,
            extendedClosing: false,
            startOffsetSec: 0,
            playbackRate: 1,
            grade: "",
            note: "",
          },
        };
        updatedAssets.push(newItem);
        updatedOrder.push(newId);
      }

      writeProjectAtomic(slug, { ...project, assets: updatedAssets, order: updatedOrder });
      res.json({ ...getProjectDetailPayload(slug), uploadedCount: files.length });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 8. Upload custom BGM audio + real FFmpeg waveform extraction (and optional auto-beat snap!)
  router.post("/projects/:id/upload/audio", upload.single("file"), async (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      ensureProjectSubdirs(slug);
      const project = readProject(slug);
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: "请上传音频文件 (MP3 / WAV / M4A)" });
        return;
      }

      const ext = (path.extname(file.originalname) || ".m4a").toLowerCase().replace(/[^a-z0-9.]/g, "");
      const rel = `audio/bgm_${Date.now()}${ext}`;
      const pDir = getProjectDir(slug);
      const abs = path.join(pDir, rel);
      fs.writeFileSync(abs, file.buffer);

      const wfRel = "audio/waveform.json";
      const { durationSec } = await analyzeAudioWaveform(abs, path.join(pDir, wfRel));

      // Auto-adapt canvas totalFrames & snap beats to the uploaded track's real duration (clamped cleanly 15s..32s)
      const fps = project.canvas.fps || 24;
      const targetSec = Math.min(Math.max(15, durationSec), 30);
      const totalFrames = Math.round(targetSec * fps);
      const presetKey = getPresetKey(project.audio.activePresetId) ?? (targetSec <= 21.5 ? "26" : "36");
      const scaledSlots = buildTimelineSlots(presetKey, totalFrames);
      const { slots: snappedSlots } = await snapSlotsToRealDrumOnsets(abs, scaledSlots, totalFrames, fps);

      const firstTextSlot = snappedSlots.find((s) => s.textGroup === "act3_a");
      const closingSlot = snappedSlots[snappedSlots.length - 1];

      writeProjectAtomic(slug, {
        ...project,
        canvas: { ...project.canvas, totalFrames },
        audio: {
          ...project.audio,
          sourceFile: rel,
          masteredFile: null,
          waveformFile: wfRel,
          durationSec,
          lufs: null,
          truePeakDb: null,
          activePresetId: presetKey,
        },
        typography: {
          ...project.typography,
          startFrame: firstTextSlot ? firstTextSlot.startFrame : project.typography.startFrame,
          endFrame: closingSlot ? Math.max(1, closingSlot.startFrame - 1) : project.typography.endFrame,
        },
        ...(getVisualStyle(project).id === "round-match"
          ? roundMatchTimeline(snappedSlots, project)
          : { slots: snappedSlots }),
      });

      res.json(getProjectDetailPayload(slug));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 9. Re-align timeline slots to REAL audio drum onsets for any duration (20s / 24s / full track) & density (24/26/28/36)
  router.post("/projects/:id/audio/auto-beats", async (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const project = readProject(slug);
      const activeAudioRel = project.audio.masteredFile || project.audio.sourceFile;
      if (!activeAudioRel) {
        res.status(400).json({ error: "当前项目尚未加载音频文件" });
        return;
      }
      const absAudio = path.join(getProjectDir(slug), activeAudioRel);
      const presetId = getPresetKey(req.body?.presetId) ?? "26";
      const fps = project.canvas.fps || 24;
      const requestedSec = Number(req.body?.targetDurationSec || 0);
      const actualDur = project.audio.durationSec || 24.04;
      const targetSec =
        requestedSec >= 12 ? Math.min(requestedSec, actualDur) : Math.min(actualDur, presetId === "36" || presetId === "round-match" ? 24.04 : 20.0);
      const totalFrames = Math.round(targetSec * fps);

      const baseSlots = buildTimelineSlots(presetId, totalFrames);
      const { slots: snappedSlots, snappedCount } = await snapSlotsToRealDrumOnsets(
        absAudio,
        baseSlots,
        totalFrames,
        fps
      );

      const firstTextSlot = snappedSlots.find((s) => s.textGroup === "act3_a");
      const closingSlot = snappedSlots[snappedSlots.length - 1];

      // Preserve closing shot locked to the last active slot
      const prevClosingId = project.order[project.slots.length - 1];
      const withoutClosing = project.order.filter((id) => id !== prevClosingId);
      const nextOrder =
        prevClosingId && project.order.length >= snappedSlots.length
          ? [
              ...withoutClosing.slice(0, snappedSlots.length - 1),
              prevClosingId,
              ...withoutClosing.slice(snappedSlots.length - 1),
            ]
          : project.order;

      writeProjectAtomic(slug, {
        ...project,
        canvas: { ...project.canvas, totalFrames },
        audio: { ...project.audio, activePresetId: presetId },
        typography: {
          ...project.typography,
          startFrame: firstTextSlot ? firstTextSlot.startFrame : project.typography.startFrame,
          endFrame: closingSlot ? Math.max(1, closingSlot.startFrame - 1) : project.typography.endFrame,
        },
        ...(getVisualStyle(project).id === "round-match"
          ? roundMatchTimeline(snappedSlots, project)
          : { slots: snappedSlots }),
        order: nextOrder,
      });

      res.json({ ...getProjectDetailPayload(slug), snappedCount, totalFrames });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 10. Real two-pass FFmpeg -14 LUFS loudness mastering
  router.post("/projects/:id/audio/master", async (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const project = readProject(slug);
      if (!project.audio.sourceFile) {
        res.status(400).json({ error: "当前项目尚未加载音频文件" });
        return;
      }
      const pDir = getProjectDir(slug);
      const inAbs = path.join(pDir, project.audio.sourceFile);
      const outRel = `audio/master_14lufs_${Date.now()}.m4a`;
      const outAbs = path.join(pDir, outRel);

      const { lufs, truePeakDb } = await masterAudioLoudnorm(inAbs, outAbs);
      const wfRel = "audio/waveform.json";
      await analyzeAudioWaveform(outAbs, path.join(pDir, wfRel));

      writeProjectAtomic(slug, {
        ...project,
        audio: {
          ...project.audio,
          masteredFile: outRel,
          waveformFile: wfRel,
          lufs,
          truePeakDb,
        },
      });
      res.json({ ...getProjectDetailPayload(slug), lufs, truePeakDb });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 11. Upload user custom export watermark
  router.post("/projects/:id/upload/watermark", upload.single("file"), (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      ensureProjectSubdirs(slug);
      const project = readProject(slug);
      const file = req.file;
      const variant = req.body?.variant === "lightBg" ? "lightBg" : "darkBg";
      if (!file) {
        res.status(400).json({ error: "请选择 SVG 或 PNG 水印文件" });
        return;
      }
      const ext = (path.extname(file.originalname) || ".svg").toLowerCase().replace(/[^a-z0-9.]/g, "");
      const rel = `brand/watermark_${variant}_${Date.now()}${ext}`;
      fs.writeFileSync(path.join(getProjectDir(slug), rel), file.buffer);

      writeProjectAtomic(slug, {
        ...project,
        exportWatermark: {
          ...project.exportWatermark,
          enabled: true,
          ...(variant === "lightBg" ? { lightBgLogo: rel } : { darkBgLogo: rel }),
        },
      });
      res.json(getProjectDetailPayload(slug));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 12. Pack Chinese-named motion candidate stills into flow_candidates/ & optionally open in Finder
  router.post("/projects/:id/motion/pack", (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const project = readProject(slug);
      const pDir = getProjectDir(slug);
      const packed = packMotionCandidateStills(project, pDir);
      if (req.body?.openFolder !== false) {
        openLocalFolder(packed.dirPath);
      }
      res.json(packed);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 13. 1-Click Auto-Scan ~/Downloads for recent MP4/MOV clips (RMSE match + elst unlock + closing minterpolate + 6f strips)
  router.post("/projects/:id/motion/scan-downloads", async (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      ensureProjectSubdirs(slug);
      const project = readProject(slug);
      const pDir = getProjectDir(slug);
      const hours = Number(req.body?.hours || 72);
      const maxRmse = Number(req.body?.maxRmse || 44);
      const result = await scanDownloadsForMotionClips(project, pDir, { hours, maxRmse });

      if (result.matched.length > 0) {
        writeProjectAtomic(slug, { ...project, assets: result.updatedAssets });
      }
      res.json({
        ...getProjectDetailPayload(slug),
        scannedCount: result.scannedCount,
        matched: result.matched,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 14. Open a project folder (flow_candidates / out / stills / root) in Finder/Explorer
  router.post("/projects/:id/open-folder", (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const pDir = getProjectDir(slug);
      const sub = String(req.body?.sub || "");
      const allowed = ["", "flow_candidates", "out", "stills", "videos", "audio"];
      if (!allowed.includes(sub)) {
        res.status(400).json({ error: "Unsupported subfolder" });
        return;
      }
      const target = sub ? path.join(pDir, sub) : pDir;
      openLocalFolder(target);
      res.json({ opened: target });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 15. Manual Upload Motion Ingest
  router.post("/projects/:id/motion/ingest", upload.array("files", 24), async (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      ensureProjectSubdirs(slug);
      const project = readProject(slug);
      const files = (req.files as Express.Multer.File[]) || [];
      const explicitAssetId = req.body?.assetId ? String(req.body.assetId) : null;

      if (!files.length) {
        res.status(400).json({ error: "请拖入或选择至少一个 MP4 / MOV 视频文件" });
        return;
      }

      const pDir = getProjectDir(slug);
      const updatedAssets = [...project.assets];

      const stillSigs: { id: string; sig: Buffer }[] = [];
      if (!explicitAssetId) {
        for (const a of updatedAssets) {
          const stillAbs = path.join(pDir, a.stillFile);
          if (fs.existsSync(stillAbs)) {
            stillSigs.push({ id: a.id, sig: await computeRgbSignature(stillAbs, false) });
          }
        }
      }

      const closingSlot = project.slots[project.slots.length - 1];
      const closingAssetId = project.order[project.slots.length - 1];
      const matched: Array<{ filename: string; assetId: string; rmse: number; rawFrames: number; extendedClosing: boolean }> = [];

      for (const file of files) {
        const tmpIn = path.join(pDir, "tmp", `ingest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp4`);
        fs.writeFileSync(tmpIn, file.buffer);

        let targetId = explicitAssetId;
        let bestRmse = 0;

        if (!targetId) {
          const vidSig = await computeRgbSignature(tmpIn, true);
          let minScore = Infinity;
          for (const cand of stillSigs) {
            const score = computeRgbRmse(vidSig, cand.sig);
            if (score < minScore) {
              minScore = score;
              targetId = cand.id;
            }
          }
          bestRmse = Number(minScore.toFixed(1));
        }

        const idx = updatedAssets.findIndex((a) => a.id === targetId);
        if (idx < 0 || !targetId) {
          fs.unlinkSync(tmpIn);
          continue;
        }

        const outVidRel = `videos/shot_${targetId}.mp4`;
        const outStripRel = `strips/strip_${targetId}.jpg`;
        const isClosing = targetId === closingAssetId;

        const info = await unlockAndInspectMotionClip(
          tmpIn,
          path.join(pDir, outVidRel),
          path.join(pDir, outStripRel),
          {
            isClosingSlot: isClosing,
            targetClosingFrames: (closingSlot?.durationFrames || 100) + 2,
          }
        );
        fs.unlinkSync(tmpIn);

        updatedAssets[idx] = {
          ...updatedAssets[idx],
          motion: {
            ...updatedAssets[idx].motion,
            videoFile: outVidRel,
            stripFile: outStripRel,
            elstUnlocked: true,
            extendedClosing: info.extendedClosing,
            rawFrames: info.rawFrames,
            durationSec: info.durationSec,
            grade: updatedAssets[idx].motion.grade || "S+",
            note:
              updatedAssets[idx].motion.note ||
              `已自动解锁 elst 隐藏帧 (${info.rawFrames}f / ${info.durationSec}s)${info.extendedClosing ? " · 已光流延展防定格" : ""}`,
          },
        };

        matched.push({
          filename: file.originalname,
          assetId: targetId,
          rmse: bestRmse,
          rawFrames: info.rawFrames,
          extendedClosing: info.extendedClosing,
        });
      }

      writeProjectAtomic(slug, { ...project, assets: updatedAssets });
      res.json({ ...getProjectDetailPayload(slug), matched });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 16. Trigger real Remotion 1080p24 render + automatic 3-frame collision audit
  router.post("/projects/:id/render", (req, res) => {
    try {
      const slug = assertSafeSlug(String(req.params.id));
      const project = readProject(slug);
      if (!project.assets.length || !project.order.length) {
        res.status(400).json({ error: "该项目暂无可用分镜素材，请先上传静图" });
        return;
      }
      const mode = RenderModeSchema.parse(req.body?.mode ?? "preview");
      const job = startProjectRenderJob(slug, project, getServerOrigin(), mode);
      res.status(202).json(job);
    } catch (err) {
      res.status(err instanceof RenderRejectedError ? 409 : 400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  // 17. Stream live render progress over SSE
  router.get("/projects/:id/render/:jobId/stream", (req, res) => {
    const jobId = String(req.params.jobId);
    const job = getRenderJob(jobId);
    const emitter = getRenderEmitter(jobId);
    if (!job || !emitter) {
      res.status(404).json({ error: "Render job not found" });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const send = (state: unknown) => {
      res.write(`data: ${JSON.stringify(state)}\n\n`);
    };

    send(job);
    if (job.status === "done" || job.status === "error") {
      res.end();
      return;
    }

    const onUpdate = (state: { status: string }) => {
      send(state);
      if (state.status === "done" || state.status === "error") {
        emitter.off("update", onUpdate);
        res.end();
      }
    };
    emitter.on("update", onUpdate);
    req.on("close", () => emitter.off("update", onUpdate));
  });

  return router;
}

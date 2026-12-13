import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { shotCopy, type Polarity, type ProjectData, type TimelineSlot } from "../shared/schema";
import { detectChromeExecutable } from "./paths";

const execFileAsync = promisify(execFile);

export interface DoctorReport {
  ok: boolean;
  nodeVersion: string;
  ffmpeg: { ok: boolean; version: string };
  ffprobe: { ok: boolean; version: string };
  chrome: { ok: boolean; path: string };
}

export async function checkSystemDoctor(): Promise<DoctorReport> {
  const probeBin = async (bin: string): Promise<{ ok: boolean; version: string }> => {
    try {
      const { stdout } = await execFileAsync(bin, ["-version"], { timeout: 5000 });
      return { ok: true, version: stdout.split("\n")[0]?.trim() || "available" };
    } catch {
      return { ok: false, version: "not found in PATH" };
    }
  };

  const [ffmpeg, ffprobe] = await Promise.all([probeBin("ffmpeg"), probeBin("ffprobe")]);
  const chromePath = detectChromeExecutable();

  return {
    ok: ffmpeg.ok && ffprobe.ok,
    nodeVersion: process.version,
    ffmpeg,
    ffprobe,
    chrome: {
      ok: true,
      path: chromePath || "Remotion bundled headless shell (auto)",
    },
  };
}

/** Collect mtimeMs for all media files inside a project directory for instant browser cache-busting */
export function collectProjectFileMtimes(projectDir: string): Record<string, number> {
  const mtimes: Record<string, number> = {};
  for (const sub of ["stills", "videos", "strips", "audio", "brand", "out"]) {
    const dir = path.join(projectDir, sub);
    if (!fs.existsSync(dir)) continue;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const abs = path.join(dir, entry.name);
        const st = fs.statSync(abs);
        mtimes[`${sub}/${entry.name}`] = Math.round(st.mtimeMs);
      }
    } catch {
      // ignore transient errors
    }
  }
  return mtimes;
}

/** Measure average luminance of upper 44% of an image via FFmpeg -> "L" or "D" */
export async function detectImagePolarity(imgPath: string): Promise<Polarity> {
  try {
    const { stdout } = await execFileAsync(
      "ffmpeg",
      [
        "-v", "error",
        "-i", imgPath,
        "-vf", "crop=iw:ih*0.44:0:0,scale=32:16,format=gray",
        "-f", "rawvideo",
        "-pix_fmt", "gray",
        "pipe:1",
      ],
      { encoding: "buffer", maxBuffer: 1024 * 1024 }
    );
    const buf = stdout as unknown as Buffer;
    if (!buf.length) return "L";
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i];
    const avg = sum / buf.length;
    return avg >= 115 ? "L" : "D";
  } catch {
    return "L";
  }
}

/** Probe media duration & video stream metadata */
export async function probeMedia(filePath: string): Promise<{
  durationSec: number;
  width: number;
  height: number;
  nbFrames: number;
}> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration:stream=codec_type,width,height,nb_frames,duration",
    "-of", "json",
    filePath,
  ]);
  const parsed = JSON.parse(stdout);
  const vStream = (parsed.streams || []).find((s: { codec_type?: string }) => s.codec_type === "video");
  const dur = Number(parsed.format?.duration || vStream?.duration || 0);
  return {
    durationSec: Number.isFinite(dur) ? Number(dur.toFixed(3)) : 0,
    width: Number(vStream?.width || 0),
    height: Number(vStream?.height || 0),
    nbFrames: Number(vStream?.nb_frames || Math.round(dur * 24)),
  };
}

/** Extract 240-bin peak waveform envelope directly from any audio file via FFmpeg */
export async function analyzeAudioWaveform(
  audioPath: string,
  outWaveformJsonPath: string,
  bins = 240
): Promise<{ durationSec: number; peaks: number[] }> {
  const meta = await probeMedia(audioPath);
  const { stdout } = await execFileAsync(
    "ffmpeg",
    [
      "-v", "error",
      "-i", audioPath,
      "-ac", "1",
      "-ar", "8000",
      "-f", "s16le",
      "pipe:1",
    ],
    { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 }
  );

  const raw = stdout as unknown as Buffer;
  const totalSamples = Math.floor(raw.length / 2);
  const step = Math.max(1, totalSamples / bins);
  const peaks: number[] = [];
  let maxPeak = 0.0001;

  for (let b = 0; b < bins; b++) {
    const s0 = Math.floor(b * step);
    const s1 = Math.min(totalSamples, Math.floor((b + 1) * step));
    let pk = 0;
    for (let i = s0; i < s1; i++) {
      const v = Math.abs(raw.readInt16LE(i * 2)) / 32768;
      if (v > pk) pk = v;
    }
    if (pk > maxPeak) maxPeak = pk;
    peaks.push(pk);
  }

  const normalized = peaks.map((p) => Number(Math.min(1, p / maxPeak).toFixed(3)));
  fs.writeFileSync(outWaveformJsonPath, JSON.stringify(normalized), "utf-8");
  return { durationSec: meta.durationSec, peaks: normalized };
}

/**
 * Compute per-video-frame positive onset energy envelope (at 24fps) via FFmpeg PCM decode,
 * then snap every slot boundary (except frame 0) within ±5 frames onto the strongest real drum attack transient.
 */
export async function snapSlotsToRealDrumOnsets(
  audioPath: string,
  baseSlots: TimelineSlot[],
  totalFrames: number,
  fps = 24
): Promise<{ slots: TimelineSlot[]; snappedCount: number }> {
  const sr = 12000;
  const { stdout } = await execFileAsync(
    "ffmpeg",
    ["-v", "error", "-i", audioPath, "-ac", "1", "-ar", String(sr), "-f", "s16le", "pipe:1"],
    { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 }
  );

  const raw = stdout as unknown as Buffer;
  const totalSamples = Math.floor(raw.length / 2);
  const samplesPerFrame = Math.floor(sr / fps);
  const maxFrames = Math.max(totalFrames, Math.floor(totalSamples / samplesPerFrame));

  // RMS energy per video frame
  const rms: number[] = new Array(maxFrames).fill(0);
  for (let f = 0; f < maxFrames; f++) {
    const s0 = f * samplesPerFrame;
    const s1 = Math.min(totalSamples, s0 + samplesPerFrame);
    let sumSq = 0;
    for (let i = s0; i < s1; i++) {
      const v = raw.readInt16LE(i * 2) / 32768;
      sumSq += v * v;
    }
    rms[f] = Math.sqrt(sumSq / Math.max(1, s1 - s0));
  }

  // Positive onset strength (drum attack spike = sharp upward RMS jump)
  const onset: number[] = new Array(maxFrames).fill(0);
  for (let f = 1; f < maxFrames; f++) {
    const prev = f >= 2 ? (rms[f - 1] + rms[f - 2]) / 2 : rms[f - 1];
    onset[f] = Math.max(0, rms[f] - prev * 0.85) + rms[f] * 0.2;
  }

  const snappedStarts: number[] = [0];
  let snappedCount = 0;

  for (let i = 1; i < baseSlots.length; i++) {
    const orig = baseSlots[i].startFrame;
    const prevStart = snappedStarts[i - 1];
    const nextOrig = i + 1 < baseSlots.length ? baseSlots[i + 1].startFrame : totalFrames;
    const windowRadius = Math.min(5, Math.max(2, Math.floor((nextOrig - orig) * 0.35)));

    const lo = Math.max(prevStart + 4, orig - windowRadius);
    const hi = Math.min(totalFrames - 6, orig + windowRadius);

    let bestF = orig;
    let bestScore = -1;
    for (let f = lo; f <= hi; f++) {
      const distPenalty = 1 - Math.abs(f - orig) * 0.04;
      const score = (onset[f] || 0) * distPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestF = f;
      }
    }
    if (bestF !== orig) snappedCount++;
    snappedStarts.push(bestF);
  }

  const outSlots: TimelineSlot[] = baseSlots.map((slot, i) => {
    const sf = snappedStarts[i];
    const nextSf = i + 1 < snappedStarts.length ? snappedStarts[i + 1] : totalFrames;
    const df = Math.max(4, nextSf - sf);
    const durSec = (df / fps).toFixed(2);
    return {
      ...slot,
      startFrame: sf,
      durationFrames: df,
      beatLabel: `${slot.act} ${durSec}s`,
    };
  });

  return { slots: outSlots, snappedCount };
}

/** Two-pass FFmpeg EBU R128 loudnorm to -14 LUFS / -1.0 dBTP */
export async function masterAudioLoudnorm(
  inputPath: string,
  outputPath: string
): Promise<{ lufs: number; truePeakDb: number }> {
  const { stderr: pass1Log } = await execFileAsync("ffmpeg", [
    "-y",
    "-i", inputPath,
    "-af", "loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json",
    "-f", "null",
    "-",
  ]);

  const jsonMatch = pass1Log.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  let filter = "loudnorm=I=-14:TP=-1.0:LRA=11";
  if (jsonMatch) {
    try {
      const m = JSON.parse(jsonMatch[0]);
      filter =
        `loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}` +
        `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true:print_format=json`;
    } catch {
      // fallback
    }
  }

  const { stderr: pass2Log } = await execFileAsync("ffmpeg", [
    "-y",
    "-i", inputPath,
    "-af", filter,
    "-ar", "48000",
    "-c:a", "aac",
    "-b:a", "256k",
    "-movflags", "+faststart",
    outputPath,
  ]);

  let lufs = -14.0;
  let truePeakDb = -1.0;
  const outMatch = pass2Log.match(/\{[\s\S]*"output_i"[\s\S]*\}/);
  if (outMatch) {
    try {
      const m2 = JSON.parse(outMatch[0]);
      const parsedI = Number(m2.output_i);
      const parsedTp = Number(m2.output_tp);
      if (Number.isFinite(parsedI)) lufs = Number(parsedI.toFixed(1));
      if (Number.isFinite(parsedTp)) truePeakDb = Number(parsedTp.toFixed(1));
    } catch {
      // keep defaults
    }
  }
  return { lufs, truePeakDb };
}

/** Extract 64x36 RGB24 visual fingerprint for RMSE first-frame matching */
export async function computeRgbSignature(filePath: string, isVideo: boolean): Promise<Buffer> {
  const args = ["-v", "error"];
  if (isVideo) args.push("-ignore_editlist", "1");
  args.push(
    "-i", filePath,
    "-vframes", "1",
    "-vf", "scale=64:36:force_original_aspect_ratio=increase,crop=64:36",
    "-f", "rawvideo",
    "-pix_fmt", "rgb24",
    "pipe:1"
  );
  const { stdout } = await execFileAsync("ffmpeg", args, {
    encoding: "buffer",
    maxBuffer: 1024 * 1024,
  });
  return stdout as unknown as Buffer;
}

export function computeRgbRmse(a: Buffer, b: Buffer): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 999;
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const d = a[i] - b[i];
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / len);
}

/**
 * Unlock Veo `elst` hidden frames (`-ignore_editlist 1`), optionally extend short closing clips
 * via optical flow `minterpolate`, and generate a 6-frame horizontal inspection strip (`tile=6x1`).
 */
export async function unlockAndInspectMotionClip(
  inputMp4: string,
  outVideoPath: string,
  outStripPath: string,
  opts: { isClosingSlot?: boolean; targetClosingFrames?: number } = {}
): Promise<{ durationSec: number; rawFrames: number; extendedClosing: boolean }> {
  const tmpUnlocked = `${outVideoPath}.unlocked.mp4`;

  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-ignore_editlist", "1",
    "-i", inputMp4,
    "-c:v", "libx264", "-preset", "fast", "-crf", "18",
    "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart",
    tmpUnlocked,
  ]);

  let meta = await probeMedia(tmpUnlocked);
  let extendedClosing = false;
  const needFrames = opts.targetClosingFrames ?? 102;

  if (opts.isClosingSlot && meta.nbFrames > 10 && meta.nbFrames < needFrames) {
    const ptsFactor = Number(((needFrames + 2) / meta.nbFrames).toFixed(3));
    await execFileAsync("ffmpeg", [
      "-y", "-v", "error",
      "-i", tmpUnlocked,
      "-vf", `setpts=${ptsFactor}*PTS,minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`,
      "-c:v", "libx264", "-preset", "fast", "-crf", "18",
      "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart",
      outVideoPath,
    ]);
    fs.unlinkSync(tmpUnlocked);
    meta = await probeMedia(outVideoPath);
    extendedClosing = true;
  } else {
    fs.renameSync(tmpUnlocked, outVideoPath);
  }

  const dur = Math.max(0.2, meta.durationSec);
  const fpsSelect = (6 / dur).toFixed(4);
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-i", outVideoPath,
    "-vf", `fps=${fpsSelect},scale=320:180:force_original_aspect_ratio=increase,crop=320:180,tile=6x1:padding=4:color=0x0B0B0D`,
    "-frames:v", "1",
    "-q:v", "3",
    outStripPath,
  ]);

  return {
    durationSec: meta.durationSec,
    rawFrames: meta.nbFrames,
    extendedClosing,
  };
}

/** Pack selected motion candidates into `flow_candidates/` with crystal-clear numbered Chinese filenames */
export function packMotionCandidateStills(
  project: ProjectData,
  projectDir: string
): { dirPath: string; packedCount: number; files: Array<{ assetId: string; filename: string; tier: string }> } {
  const outDir = path.join(projectDir, "flow_candidates");
  if (fs.existsSync(outDir)) {
    for (const f of fs.readdirSync(outDir)) {
      fs.rmSync(path.join(outDir, f), { recursive: true, force: true });
    }
  } else {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const tierRank = (t?: string) => (t === "tier1" ? 1 : t === "tier2" ? 2 : t === "tier3" ? 3 : 4);
  const cands = project.assets
    .filter((a) => Boolean(a.motion?.tier || a.motion?.prompt || a.motion?.videoFile))
    .sort((a, b) => tierRank(a.motion?.tier) - tierRank(b.motion?.tier) || a.id.localeCompare(b.id));

  const packed: Array<{ assetId: string; filename: string; tier: string }> = [];
  cands.forEach((asset, idx) => {
    const src = path.join(projectDir, asset.stillFile);
    if (!fs.existsSync(src)) return;
    const ext = path.extname(src) || ".jpg";
    const safeTitle = asset.zhTitle
      .replace(/[\\/:*?"<>|·\s]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 26);
    const filename = `${String(idx + 1).padStart(2, "0")}_#${asset.id}_${safeTitle}${ext}`;
    fs.copyFileSync(src, path.join(outDir, filename));
    packed.push({ assetId: asset.id, filename, tier: asset.motion?.tier || "tier2" });
  });

  return { dirPath: outDir, packedCount: packed.length, files: packed };
}

/** Open a local project folder directly in macOS Finder / Windows Explorer / Linux file manager */
export function openLocalFolder(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true });
  const platform = process.platform;
  const cmd = platform === "darwin" ? "open" : platform === "win32" ? "explorer" : "xdg-open";
  const child = spawn(cmd, [dirPath], { detached: true, stdio: "ignore" });
  child.unref();
}

/** Scan ~/Downloads for recent MP4/MOV clips, visually match via RMSE, unlock elst & build 6-frame strips */
export async function scanDownloadsForMotionClips(
  project: ProjectData,
  projectDir: string,
  opts: { hours?: number; maxRmse?: number } = {}
): Promise<{
  scannedCount: number;
  matched: Array<{ filename: string; assetId: string; rmse: number; rawFrames: number; extendedClosing: boolean }>;
  updatedAssets: ProjectData["assets"];
}> {
  const dlDir = path.join(os.homedir(), "Downloads");
  const hours = opts.hours ?? 72;
  const maxRmse = opts.maxRmse ?? 44;
  if (!fs.existsSync(dlDir)) {
    return { scannedCount: 0, matched: [], updatedAssets: project.assets };
  }

  const cutoffMs = Date.now() - hours * 3600 * 1000;
  const videos = fs
    .readdirSync(dlDir, { withFileTypes: true })
    .filter((e) => e.isFile() && /\.(mp4|mov)$/i.test(e.name))
    .map((e) => {
      const abs = path.join(dlDir, e.name);
      return { name: e.name, abs, mtimeMs: fs.statSync(abs).mtimeMs };
    })
    .filter((v) => v.mtimeMs >= cutoffMs)
    .sort((a, b) => a.mtimeMs - b.mtimeMs); // oldest -> newest so latest download wins

  const stillSigs: Array<{ id: string; sig: Buffer }> = [];
  for (const a of project.assets) {
    const abs = path.join(projectDir, a.stillFile);
    if (fs.existsSync(abs)) {
      stillSigs.push({ id: a.id, sig: await computeRgbSignature(abs, false) });
    }
  }

  const bestByAsset = new Map<string, { name: string; abs: string; rmse: number }>();
  for (const v of videos) {
    try {
      const vidSig = await computeRgbSignature(v.abs, true);
      let bestId = "";
      let bestScore = Infinity;
      for (const s of stillSigs) {
        const score = computeRgbRmse(vidSig, s.sig);
        if (score < bestScore) {
          bestScore = score;
          bestId = s.id;
        }
      }
      if (bestId && bestScore <= maxRmse) {
        bestByAsset.set(bestId, { name: v.name, abs: v.abs, rmse: Number(bestScore.toFixed(1)) });
      }
    } catch {
      // skip unreadable partial downloads
    }
  }

  const updatedAssets = [...project.assets];
  const closingSlot = project.slots[project.slots.length - 1];
  const closingAssetId = project.order[project.slots.length - 1];
  const matched: Array<{ filename: string; assetId: string; rmse: number; rawFrames: number; extendedClosing: boolean }> = [];

  for (const [assetId, hit] of bestByAsset.entries()) {
    const idx = updatedAssets.findIndex((a) => a.id === assetId);
    if (idx < 0) continue;
    const outVidRel = `videos/shot_${assetId}.mp4`;
    const outStripRel = `strips/strip_${assetId}.jpg`;
    const info = await unlockAndInspectMotionClip(
      hit.abs,
      path.join(projectDir, outVidRel),
      path.join(projectDir, outStripRel),
      {
        isClosingSlot: assetId === closingAssetId,
        targetClosingFrames: (closingSlot?.durationFrames || 100) + 2,
      }
    );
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
          `来自 ~/Downloads (${hit.name}, RMSE=${hit.rmse}) · 已解锁 ${info.rawFrames}f${info.extendedClosing ? " · 已光流延展" : ""}`,
      },
    };
    matched.push({
      filename: hit.name,
      assetId,
      rmse: hit.rmse,
      rawFrames: info.rawFrames,
      extendedClosing: info.extendedClosing,
    });
  }

  return { scannedCount: videos.length, matched, updatedAssets };
}

/** Extract real Start / Mid / End frames from rendered master MP4 for every motion shot */
export async function extractRenderedThreeFrameAudit(
  renderedMp4Path: string,
  project: ProjectData,
  projectDir: string,
  outputMode?: "preview" | "final"
): Promise<NonNullable<ProjectData["lastRender"]>["qcFrames"]> {
  const outDir = path.join(projectDir, "out");
  fs.mkdirSync(outDir, { recursive: true });
  const fps = project.canvas.fps || 24;
  const assetsById = Object.fromEntries(project.assets.map((a) => [a.id, a]));
  const results: NonNullable<ProjectData["lastRender"]>["qcFrames"] = [];

  for (let i = 0; i < project.slots.length; i++) {
    const slot = project.slots[i];
    const asset = assetsById[project.order[i]];
    if (!asset?.motion?.videoFile) continue;

    const fStart = slot.startFrame + 1;
    const fMid = slot.startFrame + Math.floor(slot.durationFrames / 2);
    const fEnd = slot.startFrame + Math.max(1, slot.durationFrames - 2);
    const points = [
      { key: "start", frame: fStart },
      { key: "mid", frame: fMid },
      { key: "end", frame: fEnd },
    ];

    const relPaths: Record<string, string> = {};
    for (const pt of points) {
      const sec = Math.max(0, pt.frame / fps).toFixed(3);
      const prefix = outputMode ? `qc_${outputMode}_slot` : "qc_slot";
    const fname = `${prefix}${String(slot.slotIndex).padStart(2, "0")}_${asset.id}_${pt.key}.jpg`;
      const absOut = path.join(outDir, fname);
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        "-ss", sec,
        "-i", renderedMp4Path,
        "-frames:v", "1",
        "-vf", "scale=640:360",
        "-q:v", "3",
        absOut,
      ]);
      relPaths[pt.key] = `out/${fname}`;
    }

    const copy = shotCopy(project.typography, slot, asset);

    results.push({
      slotIndex: slot.slotIndex,
      assetId: asset.id,
      zhTitle: asset.zhTitle,
      copy,
      startImg: relPaths.start,
      midImg: relPaths.mid,
      endImg: relPaths.end,
    });
  }

  return results;
}

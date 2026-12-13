import fs from "node:fs";
import path from "node:path";
import { ProjectSchema } from "../shared/schema";
import { analyzeAudioWaveform, detectImagePolarity } from "./media";
import { assertSafeSlug, getProjectDir, getProjectJsonPath } from "./paths";

async function main() {
  const idx = process.argv.indexOf("--project");
  const slug = assertSafeSlug(idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : "demo-china");
  const fixPolarity = process.argv.includes("--fix-polarity");
  const jsonPath = getProjectJsonPath(slug);
  const pDir = getProjectDir(slug);

  if (!fs.existsSync(jsonPath)) {
    console.error(`❌ project.json not found at: ${jsonPath}`);
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
  const project = ProjectSchema.parse(raw);

  const missing: string[] = [];
  let updated = false;

  for (const a of project.assets) {
    const stillAbs = path.join(pDir, a.stillFile);
    if (!fs.existsSync(stillAbs)) {
      missing.push(`still missing: #${a.id} -> ${a.stillFile}`);
    } else if (fixPolarity) {
      const detected = await detectImagePolarity(stillAbs);
      if (detected !== a.polarity) {
        a.polarity = detected;
        updated = true;
      }
    }
    if (a.motion.videoFile && !fs.existsSync(path.join(pDir, a.motion.videoFile))) {
      missing.push(`video missing: #${a.id} -> ${a.motion.videoFile}`);
    }
  }

  const audioRel = project.audio.masteredFile || project.audio.sourceFile;
  if (audioRel) {
    const audioAbs = path.join(pDir, audioRel);
    if (!fs.existsSync(audioAbs)) {
      missing.push(`audio missing: ${audioRel}`);
    } else if (!project.audio.waveformFile || !fs.existsSync(path.join(pDir, project.audio.waveformFile))) {
      const wfRel = "audio/waveform.json";
      const info = await analyzeAudioWaveform(audioAbs, path.join(pDir, wfRel));
      project.audio.waveformFile = wfRel;
      project.audio.durationSec = info.durationSec;
      updated = true;
    }
  }

  if (project.exportWatermark.enabled) {
    if (
      project.exportWatermark.lightBgLogo &&
      !fs.existsSync(path.join(pDir, project.exportWatermark.lightBgLogo))
    ) {
      missing.push(`watermark lightBgLogo missing: ${project.exportWatermark.lightBgLogo}`);
    }
    if (
      project.exportWatermark.darkBgLogo &&
      !fs.existsSync(path.join(pDir, project.exportWatermark.darkBgLogo))
    ) {
      missing.push(`watermark darkBgLogo missing: ${project.exportWatermark.darkBgLogo}`);
    }
  }

  if (updated) {
    project.meta.updatedAt = new Date().toISOString();
    fs.writeFileSync(jsonPath, JSON.stringify(project, null, 2), "utf-8");
  }

  const counts = {
    pending: project.assets.filter((a) => a.qcStatus === "pending").length,
    approved: project.assets.filter((a) => a.qcStatus === "approved").length,
    redraw: project.assets.filter((a) => a.qcStatus === "redraw").length,
    replace: project.assets.filter((a) => a.qcStatus === "replace").length,
    motionReady: project.assets.filter((a) => Boolean(a.motion.videoFile)).length,
    motionCandidates: project.assets.filter((a) => Boolean(a.motion.tier || a.motion.prompt)).length,
  };

  console.log(`\n✅ Project "${project.meta.id}" (${project.meta.title}) schema valid!`);
  console.log(`   Slots: ${project.slots.length} (${project.canvas.totalFrames}f @ ${project.canvas.fps}fps)`);
  console.log(
    `   Assets: ${project.assets.length} (pending=${counts.pending}, approved=${counts.approved}, redraw=${counts.redraw}, replace=${counts.replace})`
  );
  console.log(`   Motion: ${counts.motionReady} videos ready / ${counts.motionCandidates} candidates`);
  if (
    project.exportWatermark.enabled &&
    !project.exportWatermark.lightBgLogo &&
    !project.exportWatermark.darkBgLogo
  ) {
    console.log(
      `   ⚠️ Watermark: enabled, but no user logo uploaded yet (no default logo is bundled; exported MP4 will have no watermark)`
    );
  }
  if (missing.length) {
    console.error(`\n⚠️ Missing files (${missing.length}):`);
    missing.forEach((m) => console.error(`   - ${m}`));
    process.exit(2);
  }
  const guide = project.canvas.guide === "circle" ? "circle" : "arc";
  const auditSheet1 = path.join(pDir, "work", `audit_${guide}_01.jpg`);
  if (project.assets.length > 0 && !fs.existsSync(auditSheet1)) {
    console.log(`\n📐 Reminder: Gate-2 arc audit sheets not generated yet! Run:`);
    console.log(`   npm run audit-sheets -- --project ${slug}`);
  }
  console.log(`\n🔗 Studio Deep Links (make sure \`npm run studio\` is running):`);
  console.log(`   Treatment  : http://127.0.0.1:3456/?project=${slug}&tab=project`);
  console.log(`   Stills QC  : http://127.0.0.1:3456/?project=${slug}&tab=stills`);
  console.log(`   Motion Hub : http://127.0.0.1:3456/?project=${slug}&tab=motion`);
  console.log(`   Live Sorter: http://127.0.0.1:3456/?project=${slug}&tab=sorter\n`);
}

main().catch((err) => {
  console.error("❌ Validation failed:", err);
  process.exit(1);
});

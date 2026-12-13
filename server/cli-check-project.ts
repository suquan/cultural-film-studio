import fs from "node:fs";
import path from "node:path";
import { getVisualStyle } from "../shared/visualStyles";
import { inspectProject } from "../shared/projectReview";
import { findMissingProjectFiles, getFinalExportIssues } from "./projectValidation";
import { ProjectSchema } from "../shared/schema";
import { analyzeAudioWaveform, detectImagePolarity } from "./media";
import { assertSafeSlug, getProjectDir, getProjectJsonPath } from "./paths";

async function main() {
  const idx = process.argv.indexOf("--project");
  const slug = assertSafeSlug(idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : "demo-china");
  const fixPolarity = process.argv.includes("--fix-polarity");
  const requireApproved = process.argv.includes("--require-approved");
  const jsonPath = getProjectJsonPath(slug);
  const pDir = getProjectDir(slug);

  if (!fs.existsSync(jsonPath)) {
    console.error(`❌ project.json not found at: ${jsonPath}`);
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
  const project = ProjectSchema.parse(raw);

  const missing = findMissingProjectFiles(project,pDir,requireApproved);
  let updated = false;

  for (const a of project.assets) {
    const stillAbs = path.join(pDir, a.stillFile);
    if (fixPolarity && fs.existsSync(stillAbs)) {
      const detected = await detectImagePolarity(stillAbs);
      if (detected !== a.polarity) {
        a.polarity = detected;
        updated = true;
      }
    }
  }

  const audioRel = project.audio.masteredFile || project.audio.sourceFile;
  if (audioRel) {
    const audioAbs = path.join(pDir, audioRel);
    if (fs.existsSync(audioAbs) && (!project.audio.waveformFile || !fs.existsSync(path.join(pDir, project.audio.waveformFile)))) {
      const wfRel = "audio/waveform.json";
      const info = await analyzeAudioWaveform(audioAbs, path.join(pDir, wfRel));
      project.audio.waveformFile = wfRel;
      project.audio.durationSec = info.durationSec;
      updated = true;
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
  const style = getVisualStyle(project);
  console.log(`   视觉风格：${style.label} · ${style.guideName} · $${style.skillName}`);
  if (missing.length) {
    console.error(`\n⚠️ Missing files (${missing.length}):`);
    missing.forEach((m) => console.error(`   - ${m}`));
    process.exit(2);
  }
  const review = inspectProject(project);
  for (const item of style.reviewItems) console.log("   人工审图 · " + item);
  for (const issue of review.timelineIssues) console.log("   时间线提示 · " + issue);
  console.log(`   在用素材中有 ${review.unapproved.length} 个待审或待修，详见审图页`);
  if (requireApproved) {
    const issues = getFinalExportIssues(project,pDir);
    if (issues.length) {
      for (const issue of issues) console.error("   正式导出阻塞 · " + issue);
      process.exit(3);
    }
    console.log("   正式导出检查通过");
  }
  const guide = style.guide;
  const auditSheet1 = path.join(pDir, "work", `audit_${guide}_01.jpg`);
  if (project.assets.length > 0 && !fs.existsSync(auditSheet1)) {
    console.log(`\n📐 提示：当前风格的审图拼图尚未生成 Run:`);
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

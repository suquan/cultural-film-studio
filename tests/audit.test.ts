import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { PROJECTS_DIR, REPO_ROOT } from "../server/paths";
import { runStudioAudit } from "../server/audit";

function fixture(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(PROJECTS_DIR, "audit-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const slug = path.basename(dir);
  const json = path.join(dir, "project.json");
  const image = path.join(dir, "stills/01.jpg");
  fs.mkdirSync(path.dirname(image));
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=160x90", "-frames:v", "1", image]);
  const project = {
    meta: { id: slug, title: "试镜", createdAt: "", updatedAt: "" },
    styleId: "round-match", canvas: { totalFrames: 24 }, audio: { sourceFile: "" }, typography: { acts: {} },
    order: ["01", "02"],
    assets: [
      { id: "01", zhTitle: "主镜", stillFile: "stills/01.jpg", qcStatus: "redraw" },
      { id: "02", zhTitle: "备选", stillFile: "stills/02.jpg", qcStatus: "pending" },
    ],
    slots: [{ slotIndex: 1, startFrame: 0, durationFrames: 24, act: "试镜" }],
  };
  const save = () => {
    fs.writeFileSync(json, JSON.stringify(project));
    return Math.round(fs.statSync(json).mtimeMs);
  };
  const run = (cli: string, ...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", "server/cli-" + cli + ".ts", "--project", slug, ...args],
    { cwd: REPO_ROOT, encoding: "utf8" });
  return { dir, slug, project, save, run, json, image, report: path.join(dir, "work/audit_report.json") };
}

// 在黑色测试帧上取局部亮度，防止只改文件名却仍画了另一种风格的参考线。
function hasGuide(image: string, x: number, y: number) {
  const pixels = execFileSync("ffmpeg", [
    "-v", "error", "-i", image, "-vf", `crop=20:20:${x - 10}:${y - 10},format=gray`, "-f", "rawvideo", "pipe:1",
  ]);
  return pixels.some(value => value > 128);
}

test("命令行检查与拼图标识相同的圆形技能，审片状态保持原样", (t) => {
  const data = fixture(t);
  data.project.assets.pop();
  data.project.order.pop();
  data.save();
  const before = fs.readFileSync(data.json);
  const audit = data.run("audit-sheets");
  assert.equal(audit.status, 0, audit.stderr);
  const report = JSON.parse(fs.readFileSync(data.report, "utf8"));
  assert.equal(report.skillName, "cultural-film-round-match");
  assert.deepEqual(report.sheets, ["work/audit_blind_01.jpg", "work/audit_circle_01.jpg"]);
  assert.equal(report.slots[0].qcStatus, "redraw");
  assert.equal(hasGuide(path.join(data.dir, report.sheets[0]), 240, 60), false);
  assert.equal(hasGuide(path.join(data.dir, report.sheets[1]), 240, 60), true);
  assert.equal(hasGuide(path.join(data.dir, report.sheets[1]), 100, 158), false);
  const check = data.run("check-project");
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /cultural-film-round-match/);
  assert.deepEqual(fs.readFileSync(data.json), before);
});

test("时间线尚未排满时不发布误导性的完整拼图", (t) => {
  const data = fixture(t);
  data.project.order = ["01"];
  data.project.slots.push({ slotIndex: 2, startFrame: 24, durationFrames: 24, act: "收尾" });
  data.project.canvas.totalFrames = 48;
  data.save();
  const audit = data.run("audit-sheets");
  assert.equal(audit.status, 1, audit.stderr);
  assert.match(audit.stderr, /第 2 镜/);
  assert.equal(fs.existsSync(data.report), false);
});

test("命令行局部试镜单独存放，不改变之前的整片报告", (t) => {
  const data = fixture(t);
  data.project.order = [];
  data.save();
  const partial = data.run("audit-sheets", "--partial");
  assert.equal(partial.status, 0, partial.stderr);
  const report = JSON.parse(fs.readFileSync(path.join(data.dir, "work/partial/audit_report.json"), "utf8"));
  assert.equal(report.partial, true);
  assert.deepEqual(report.slots.map((slot: {assetId:string}) => slot.assetId), ["01"]);
  assert.equal(fs.existsSync(data.report), false);
});

test("工作台仅检查在用文件，旧版本和缺失静图均不能生成拼图", async (t) => {
  const data = fixture(t);
  const version = data.save();
  await assert.rejects(runStudioAudit(data.slug, version - 100), { status: 409 });
  fs.unlinkSync(data.image);
  await assert.rejects(runStudioAudit(data.slug, version), { status: 422 });
  assert.equal(fs.existsSync(data.report), false);
});

test("工作台阻止重复请求和途中换图，重试仅生成宽弧拼图并保留待修状态", async (t) => {
  const data = fixture(t);
  data.project.styleId = "arc";
  const version = data.save();
  const before = fs.readFileSync(data.json);
  const rendering = runStudioAudit(data.slug, version);
  await assert.rejects(runStudioAudit(data.slug, version), { status: 409 });
  const time = new Date(Date.now() + 5000);
  fs.utimesSync(data.image, time, time);
  await assert.rejects(rendering, { status: 409 });
  assert.equal(fs.existsSync(data.report), false);
  const report = await runStudioAudit(data.slug, version);
  assert.equal(report.skillName, "cultural-film");
  assert.deepEqual(report.sheets, ["work/audit_blind_01.jpg", "work/audit_arc_01.jpg"]);
  assert.equal(report.slots[0].qcStatus, "redraw");
  assert.equal(hasGuide(path.join(data.dir, report.sheets[0]), 100, 158), false);
  assert.equal(hasGuide(path.join(data.dir, report.sheets[1]), 100, 158), true);
  assert.equal(hasGuide(path.join(data.dir, report.sheets[1]), 240, 60), false);
  assert.deepEqual(fs.readFileSync(data.json), before);
});

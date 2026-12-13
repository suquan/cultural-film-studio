import assert from "node:assert/strict";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { ProjectSchema } from "../shared/schema";
import { findMissingProjectFiles, getFinalExportIssues, renderInputVersion } from "../server/projectValidation";

function fixture() {
  return ProjectSchema.parse({
    meta:{id:"style-test",title:"测试",createdAt:"",updatedAt:""},
    styleId:"round-match",canvas:{totalFrames:48},audio:{sourceFile:""},typography:{acts:{}},
    order:["01","02"],
    assets:[
      {id:"01",zhTitle:"一镜",stillFile:"stills/01.jpg",qcStatus:"pending"},
      {id:"02",zhTitle:"备选",stillFile:"stills/02.jpg",qcStatus:"redraw"},
    ],
    slots:[{slotIndex:1,startFrame:0,durationFrames:48,act:"试验"}],
  });
}

test("正式导出失败会说明待审或缺失素材，闲置镜头无需通过", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(),"visual-style-test-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const p = fixture();
  assert.equal(findMissingProjectFiles(p,dir).length,2);
  assert.match(getFinalExportIssues(p,dir).join(" "),/#01 静图缺失.*#01 待审/);
  mkdirSync(path.join(dir,"stills"));
  writeFileSync(path.join(dir,"stills/01.jpg"),"用于检查路径存在");
  p.assets[0].qcStatus="approved";
  assert.deepEqual(getFinalExportIssues(p,dir),[]);
  p.assets[0].motion.videoFile="videos/test.mp4";
  assert.match(getFinalExportIssues(p,dir).join(" "),/#01 动效缺失/);
});

test("导出过程中工程备注变化可保留，风格或在用素材变化会作废正式导出", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(),"visual-style-test-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  mkdirSync(path.join(dir,"stills"));
  writeFileSync(path.join(dir,"stills/01.jpg"),"内容");
  const p=fixture();
  const version=renderInputVersion(p,dir);
  p.assets[0].qcNote="仅记录这一镜的意见";
  p.directorPlan.logline="导演备注";
  assert.equal(renderInputVersion(p,dir),version);
  p.styleId="arc";
  assert.notEqual(renderInputVersion(p,dir),version);
  p.styleId="round-match";
  writeFileSync(path.join(dir,"stills/01.jpg"),"替换后尺寸也变了");
  assert.notEqual(renderInputVersion(p,dir),version);
});

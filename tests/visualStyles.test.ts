import assert from "node:assert/strict";
import test from "node:test";
import { ProjectSchema } from "../shared/schema";
import { buildTimelineSlots } from "../shared/presets";
import { getVisualStyle, getStyleGuide, VISUAL_STYLES } from "../shared/visualStyles";
import { inspectProject } from "../shared/projectReview";

function makeProject() {
  const slots = [{...buildTimelineSlots("36")[0], durationFrames: 48 }];
  return ProjectSchema.parse({
    meta: {id: "fixture", title:"样片", createdAt:"", updatedAt:""},
    canvas:{totalFrames:48},audio:{sourceFile:""},
    typography:{acts:{}},order:["01","reserve"],slots,
    assets:[
      {id:"01",zhTitle:"样片",stillFile:"stills/01.jpg",qcStatus:"pending"},
      {id:"reserve",zhTitle:"备选",stillFile:"stills/reserve.jpg",qcStatus:"redraw"}
    ]
  });
}

test("旧弧形和圆心工程可读，风格不会被配乐预设切换覆盖", () => {
  const p = makeProject();
  assert.equal(getVisualStyle(p).id,"arc");
  const legacyCircle = {...p,canvas:{...p.canvas,guide:"circle" as const},audio:{...p.audio,activePresetId:"36" as const}};
  assert.equal(getVisualStyle(legacyCircle).id,"round-match");
  const explicit = ProjectSchema.parse({...legacyCircle,styleId:"arc"});
  assert.equal(explicit.styleId,"arc");
  assert.equal(getVisualStyle(explicit).id,"arc");
  assert.equal(getVisualStyle({...p,audio:{...p.audio,activePresetId:"round-match"}}).id,"arc");
});

test("不同风格生成各自的参考线和可描述的人工审图项", () => {
  const p = makeProject();
  const arc = getStyleGuide(p, p.slots[0]);
  const circle = getStyleGuide({...p, styleId:"round-match"},p.slots[0]);
  assert.equal(arc.find(s=>s.kind==="reference")?.points[60]?.[1],560);
  assert.ok(circle.some(s=>s.kind==="reference"&&s.closed));
  assert.deepEqual(Object.keys(VISUAL_STYLES),["arc","round-match"]);
  assert.equal(ProjectSchema.safeParse({...p,styleId:"unknown"}).success,false);
  for (const style of Object.values(VISUAL_STYLES)) assert.ok(style.reviewItems.length>=2);
});

test("技术检查与人工过审分开，正式导出只要求在用素材通过", () => {
  const p=makeProject();
  const result=inspectProject(p);
  assert.deepEqual(result.timelineIssues,[]);
  assert.deepEqual(result.unapproved.map(e=>e.assetId),["01"]);
  p.assets[0].qcStatus="approved";
  assert.equal(inspectProject(p).unapproved.length,0);
  p.order[0]="unknown";
  assert.ok(inspectProject(p).timelineIssues.some(message=>message.includes("unknown")));
  p.order[0]="01";
  p.slots[0].durationFrames=40;
  assert.ok(inspectProject(p).timelineIssues.some(message=>message.includes("48")));
});

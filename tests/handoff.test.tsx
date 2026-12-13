import { buildAgentBrief } from "../shared/agentBrief";
import { existsSync } from "node:fs";
import { REPO_ROOT } from "../server/paths";

import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildTimelineSlots } from "../shared/presets";
import { ProjectSchema } from "../shared/schema";
import { getVisualStyle, getStyleGuide } from "../shared/visualStyles";
import { StillsQcTab } from "../apps/studio/src/components/StillsQcTab";
import { ProjectAudioTab } from "../apps/studio/src/components/ProjectAudioTab";

function fixture() {
  return ProjectSchema.parse({
    meta:{id:"trial",title:"试镜",createdAt:"",updatedAt:""}, canvas:{totalFrames:480},
    audio:{sourceFile:"audio/changed.m4a",activePresetId:"24"}, typography:{acts:{}},
    order:[],assets:[],slots:buildTimelineSlots("24"),
  });
}

test("新项目在配乐页和空素材审图页都能取到对应的生图指令", () => {
  for (const [styleId, name] of [["arc","cultural-film"], ["round-match","cultural-film-round-match"]] as const) {
    const props = {project: {...fixture(), styleId}, fileMtimes:{}, studioRoot:"/Studio Dir",
      audioState:{isPlaying:false,currentTime:0},waveform:[],saved:true,projectMtimeMs:10};
    for(const View of [ProjectAudioTab, StillsQcTab]){
      const html=renderToStaticMarkup(<View {...props as React.ComponentProps<typeof View>} />);
      assert.ok(html.includes("$" + name),styleId + " 缺少技能指令");
      assert.ok(html.includes("复制生图指令"));
    }
  }
});

test("显式选择优先于旧标记，未标记的旧工程能定位对应的独立技能", () => {
  const p=fixture();
  assert.equal(getVisualStyle(p).skillName, "cultural-film");
  p.typography.roundMatch=true;
  assert.equal(getVisualStyle(p).skillName, "cultural-film-round-match");
  p.styleId="arc";
  assert.equal(getVisualStyle(p).skillName, "cultural-film");
});

test("圆形项目启用逐镜标题后，保留圆心线，排字参考随实际字层切换",()=>{
  const p=fixture();
  p.styleId="round-match";
  const slot=p.slots[0];
  assert.equal(getStyleGuide(p,slot).filter(s=>s.kind==="title").length,0);
  p.typography.shotTitles=true;
  const guides=getStyleGuide(p,slot);
  assert.ok(guides.some(s=>s.closed&&s.kind==="reference"));
  const title=guides.find(s=>s.kind==="title");
  assert.ok(title?.closed);
  assert.equal(title.points[0][1],225);
  assert.ok(getStyleGuide(p,p.slots.at(-1)).every(s=>s.kind==="title"));
});

test("重排后按素材定向重绘，指令中带相邻槽位、批注和本风格检查，已通过镜头仅作参照",()=>{
  const p=fixture();
  p.styleId="round-match";
  p.slots=p.slots.slice(0,3);
  p.order=["04","17","14"];
  p.assets=["04","14","17"].map(id=>({...ProjectSchema.shape.assets.element.parse({
    id,stillFile:"stills/"+id+".jpg",zhTitle:"样片",qcStatus:id==="17"?"redraw":"approved",
    qcNote:id==="17"?"配菜太亮":"不应当进入修改项",
  })}));
  const props={project:p,studioRoot:"/Studio Dir",saved:true,projectMtimeMs:10,
    fileMtimes:{"stills/04.jpg":1,"stills/14.jpg":1,"stills/17.jpg":1}};
  const html=renderToStaticMarkup(<StillsQcTab {...props as React.ComponentProps<typeof StillsQcTab>} />);
  assert.ok(html.includes("/Studio Dir/projects/trial/project.json"));
  assert.ok(html.includes("04 → 17 → 14"));
  assert.ok(html.includes("audit_circle_"));
  assert.ok(!html.includes("audit_arc_"));
});

test("两套技能全流程使用真实可读的手册、项目路径和对应拼图，审图不校准工程",()=>{
  for(const [styleId,skill,guide] of [["arc","cultural-film","arc"],["round-match","cultural-film-round-match","circle"]] as const){
    const p=fixture();
    p.styleId=styleId;
    const ctx={project:p,fileMtimes:{},studioRoot:REPO_ROOT};
    const create=buildAgentBrief(ctx,"produce");
    assert.equal(create.kind,"create");
    assert.ok(create.text.includes("24 槽"));
    assert.ok(create.text.includes("audio/changed.m4a"));
    for (const action of ["produce","revise","review"] as const){
      const task=buildAgentBrief(ctx,action);
      assert.equal(task.text.split(" ")[0],"$"+skill);
      for(const file of ["SKILL.md","references/prompt-playbook.md"]){
        const ref=REPO_ROOT+"/skills/"+skill+"/"+file;
        assert.ok(task.text.includes(ref));
        assert.ok(existsSync(ref));
      }
      assert.ok(task.text.includes("audit_"+guide+"_"));
      assert.ok(task.text.includes("npm run audit-sheets -- --project trial"));
      assert.equal(task.text.includes("--fix-polarity"),action!=="review");
    }
  }
});

test("补图、重绘、换题材和只同步配乐不会混用镜号或修改范围",()=>{
  const p=fixture();
  p.slots=p.slots.slice(0,3);
  p.order=["04","17","14"];
  p.assets=["17","14","04"].map(id=>ProjectSchema.shape.assets.element.parse({
    id, zhTitle:"题材",stillFile:"stills/"+id+".jpg",qcStatus:id==="17"?"redraw":id==="14"?"replace":"approved",
    qcNote:id==="17"?"配菜太亮":id==="04"?"已经通过":"另换主题",
  }));
  const files:Record<string,number>={"stills/04.jpg":1,"stills/14.jpg":2};
  const ctx={project:p,fileMtimes:files,studioRoot:REPO_ROOT};
  const fill=buildAgentBrief(ctx,"produce");
  assert.equal(fill.kind,"fill");
  assert.match(fill.text,/#17/);
  assert.doesNotMatch(fill.text,/#04|#14/);
  const rev=buildAgentBrief(ctx,"revise");
  assert.equal(rev.revisionCount,2);
  assert.ok(rev.text.includes("重绘 #17"));
  assert.ok(rev.text.includes("换题材 #14"));
  assert.ok(rev.text.includes("配菜太亮")&&rev.text.includes("另换主题"));
  assert.ok(!rev.text.includes("已经通过"));
  files["stills/17.jpg"]=3;
  const sync=buildAgentBrief(ctx,"produce");
  assert.equal(sync.kind,"sync");
  assert.ok(!sync.text.includes("--fix-polarity"));
  p.order.pop();
  assert.equal(buildAgentBrief(ctx,"produce").vacantCount,1);
});

test("重绘目标使用已有动效或与其他素材共用静图时，交接给出关联文件和受影响的 ID",()=>{
  const p=fixture();
  p.order=["17","14"];
  p.assets=["17","14"].map(id=>ProjectSchema.shape.assets.element.parse({
    id,zhTitle:"共用",stillFile:"stills/common.jpg",qcStatus:id==="17"?"redraw":"approved",
    motion:id==="17"?{videoFile:"videos/old.mp4"}:{},
  }));
  const result=buildAgentBrief({project:p,fileMtimes:{"stills/common.jpg":1},studioRoot:REPO_ROOT},"revise");
  assert.ok(result.text.includes("videos/old.mp4"));
  assert.ok(result.text.includes("#14"));
});

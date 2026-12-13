import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {buildTimelineSlots, getPresetKey, getSelectablePresetKey, PRESET_KEYS, TIMELINE_PRESETS} from "../shared/presets";
import {ProjectSchema} from "../shared/schema";
import {roundMatchDefaults, ROUND_MATCH_GUIDE} from "../shared/roundMatch";
import {RoundMatchTitle} from "../shared/RoundMatchTitle";

test("圆形接镜模板从零开始并连续排到片尾，兼容原来四套预设",()=>{
  assert.deepEqual(PRESET_KEYS, ["36", "28", "26", "24"]);
  assert.equal(getPresetKey("round-match"),"round-match");
  assert.equal(getSelectablePresetKey("round-match"),undefined);
  assert.equal(getPresetKey("custom"),undefined);
  for(const key of ["36","28","26","24"] as const) assert.equal(buildTimelineSlots(key).length,Number(key));
  const spec = TIMELINE_PRESETS["round-match"];
  for(const total of [spec.totalFrames,288,480]){
    let end=0;
    const slots=buildTimelineSlots("round-match",total);
    assert.equal(slots.length,23);
    for(const slot of slots){
      assert.equal(slot.startFrame,end);
      assert.ok(slot.durationFrames>=4);
      end+=slot.durationFrames;
    }
    assert.equal(end,total);
    assert.equal(slots.at(-1)?.textGroup,"closing");
  }
});

test("模板设置往返工程 JSON 时保留，旧工程保留原配置",()=>{
  const template=roundMatchDefaults("随州");
  const options={meta:{id:"demo",title:"测试",createdAt:"",updatedAt:""},
    directorPlan:template.directorPlan,canvas:{guide:"circle",fadeIn:false},
    audio:{sourceFile:"",activePresetId:"round-match"},typography:{...template.typography},order:[],slots:[],assets:[]};
  const p=ProjectSchema.parse(JSON.parse(JSON.stringify(options)));
  assert.equal(p.canvas.guide,"circle");
  assert.equal(p.typography.roundMatch,true);
  assert.equal(p.typography.acts.closing,"随州");
  assert.equal(p.audio.activePresetId,"round-match");
  const old=ProjectSchema.parse({...options,canvas:{},typography:{acts:{}},audio:{sourceFile:""}});
  assert.equal(old.canvas.guide,undefined);
  assert.equal(old.typography.roundMatch,undefined);
  assert.equal(old.audio.activePresetId,"36");
  assert.equal(ROUND_MATCH_GUIDE.cx,960);
});

test("中段短句居中，终幕提供可选英文",()=>{
  const chapter=renderToStaticMarkup(<RoundMatchTitle text="入味" isClosing={false} ink="white" english="SUIZHOU"/>);
  const closing=renderToStaticMarkup(<RoundMatchTitle text="随州" isClosing ink="white" english="SUIZHOU"/>);
  assert.match(chapter,/x="960" y="555"/);
  assert.doesNotMatch(chapter,/SUIZHOU/);
  assert.match(closing,/SUIZHOU/);
});

import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {buildTimelineSlots, getPresetKey, getSelectablePresetKey, PRESET_KEYS, TIMELINE_PRESETS} from "../shared/presets";
import {ProjectSchema} from "../shared/schema";
import {roundMatchDefaults, roundMatchTimeline, ROUND_MATCH_GUIDE} from "../shared/roundMatch";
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

test("中央圆形的四幕跟随所选槽位，旧圆形时间线保留原有过渡镜", () => {
  for (const [key, ranges] of [
    ["36", ["01–05", "06–15", "16–35", "36"]],
    ["28", ["01–04", "05–12", "13–27", "28"]],
    ["26", ["01–04", "05–12", "13–25", "26"]],
    ["24", ["01–04", "05–11", "12–23", "24"]],
    ["round-match", ["01–02", "03–10", "11–21", "22–23"]],
  ] as const) {
    const template = roundMatchDefaults("随州", buildTimelineSlots(key));
    assert.deepEqual(template.directorPlan.acts.map(act => act.range), ranges, key);
  }
});

test("圆形短句的槽位不提示弧字，其他节奏信息与原模板保持一致", () => {
  for (const key of PRESET_KEYS) {
    const slots = buildTimelineSlots(key);
    const template = roundMatchDefaults("随州", slots);
    assert.ok(template.slots.every(slot => !slot.tip.includes("弧字")));
    assert.deepEqual(template.slots.map(({tip, ...slot}) => slot), slots.map(({tip, ...slot}) => slot));
    assert.ok(buildTimelineSlots(key).some(slot => slot.tip.includes("弧字")));
  }
});

test("换配乐和切换节奏仅更新默认分幕，保护自定义策划、配乐提示及四幕范围", () => {
  const defaults = roundMatchDefaults("随州", buildTimelineSlots("36"));
  const project = ProjectSchema.parse({
    meta: {id: "fixture", title: "测试", createdAt: "", updatedAt: ""},
    styleId: "round-match", canvas: {}, audio: {sourceFile: ""}, typography: defaults.typography,
    order: [], assets: [], slots: buildTimelineSlots("36"),
    directorPlan: {...defaults.directorPlan, logline: "我的城市", musicPrompts: [{title: "鼓点", prompt: "木鼓"}]},
  });
  const nextSlots = buildTimelineSlots("24", 435);
  const next = roundMatchTimeline(nextSlots, project);
  assert.equal(next.directorPlan.acts.at(-1)?.range, "24");
  assert.equal(next.directorPlan.logline, "我的城市");
  assert.deepEqual(next.directorPlan.musicPrompts, project.directorPlan.musicPrompts);
  assert.ok(next.slots.every(slot => !slot.tip.includes("弧字")));
  assert.equal(next.slots.at(-1)?.startFrame, 348);

  const stale = {...project, directorPlan: roundMatchDefaults("随州", buildTimelineSlots("round-match")).directorPlan};
  assert.equal(roundMatchTimeline(nextSlots, stale).directorPlan.acts.at(-1)?.range, "24");

  project.directorPlan.acts[0].range = "01–03";
  assert.deepEqual(roundMatchTimeline(nextSlots, project).directorPlan.acts.map(act => act.range),
    ["01–03", "06–15", "16–35", "36"]);
});

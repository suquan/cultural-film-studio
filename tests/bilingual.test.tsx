import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import test from "node:test";
import assert from "node:assert/strict";
import {ProjectSchema} from "../shared/schema";
import {StillsQcTab} from "../apps/studio/src/components/StillsQcTab";
import {OpusTypography} from "../engine/components/OpusTypography";

function demo() {
  return ProjectSchema.parse({
    meta:{id:"sample",title:"随州",createdAt:"",updatedAt:""},
    canvas:{totalFrames:156},audio:{sourceFile:""},
    typography:{shotTitles:true,bilingual:true,signature:{zh:"中国 · 随州",en:"Suizhou · China"},acts:{}},
    order:["a","b","c"],
    assets:[
      {id:"a",zhTitle:"厉山晨雾",enTitle:"Lishan at Dawn",stillFile:"a.jpg",titlePosition:"left",polarity:"L"},
      {id:"b",zhTitle:"编钟上扬",enTitle:"Bronze Chimes",stillFile:"b.jpg",polarity:"D"},
      {id:"c",zhTitle:"徐家河归舟",enTitle:"Xujiahe Lake",stillFile:"c.jpg",polarity:"D"}
    ],
    slots:[0,1,2].map(i=>({slotIndex:i+1,startFrame:i*30,durationFrames:i===2?96:30,
      act:"随州",textGroup:i===2?"closing":"none"}))
  });
}
function draw(p:ReturnType<typeof demo>,idx:number,frame:number) {
  return renderToStaticMarkup(<OpusTypography project={p} activeSlot={p.slots[idx]}
    activeAsset={p.assets.find(a=>a.id===p.order[idx])} globalFrame={frame}/>);
}
test("双语主副标题在同一条中心线上，首镜避开雕像，随素材调序",()=>{
  const p=demo();
  const hero=draw(p,0,0),bells=draw(p,1,34);
  assert.match(hero,/厉山晨雾<\/text>.*LISHAN AT DAWN<\/text>/s);
  assert.match(hero,/translate\(480 0\)/);
  assert.match(bells,/translate\(960 0\)/);
  assert.match(bells,/font-size="56"/);
  assert.match(bells,/font-size="24"/);
  assert.match(bells,/BRONZE CHIMES/);
  p.order.reverse();
  assert.match(draw(p,2,61),/LISHAN AT DAWN/);
});
test("盲审预览和成片显示相同英文，旧版仍保留原有版式",()=>{
  const p=demo();
  const html=renderToStaticMarkup(<StillsQcTab project={p} fileMtimes={{"a.jpg":1,"b.jpg":2,"c.jpg":3}}
    onUpdateAsset={()=>{}} onUpdateProject={()=>{}} onReplaceDetail={()=>{}} onToast={()=>{}}/>);
  assert.match(html,/BRONZE CHIMES/);
  p.typography.bilingual=false;
  assert.doesNotMatch(draw(p,1,34),/BRONZE CHIMES/);
  assert.match(draw(p,1,34),/font-size="88"/);
});
test("片尾先显示归舟镜头名，后显示中英文城市落款",()=>{
  const p=demo();
  assert.match(draw(p,2,66),/XUJIAHE LAKE/);
  assert.doesNotMatch(draw(p,2,66),/SUIZHOU/);
  assert.match(draw(p,2,140),/中国 · 随州<\/text>.*SUIZHOU · CHINA/s);
  assert.doesNotMatch(draw(p,2,140),/XUJIAHE/);
});

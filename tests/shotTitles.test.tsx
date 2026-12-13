import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import assert from "node:assert/strict";
import test from "node:test";
import { ProjectSchema } from "../shared/schema";
import { StillsQcTab } from "../apps/studio/src/components/StillsQcTab";
import { OpusTypography } from "../engine/components/OpusTypography";

function example(shotTitles?: boolean) {
  return ProjectSchema.parse({
    meta: { id: "test", title: "样片", createdAt: "", updatedAt: "" },
    canvas: {}, audio: { sourceFile: "" },
    typography: { shotTitles, acts: { closing: "随州" } },
    order: ["02","01"],
    assets: [
      { id:"01", zhTitle:"洛阳镇的秋天", area:"洛阳镇", polarity:"L", stillFile:"01.jpg" },
      { id:"02", zhTitle:"编钟上扬", area:"随州", polarity:"D", stillFile:"02.jpg" }
    ],
    slots: [
      { slotIndex:1, startFrame:0, durationFrames:24, act:"开篇", textGroup:"none" },
      { slotIndex:2, startFrame:24, durationFrames:24, act:"终幕", textGroup:"closing" }
    ]
  });
}
function preview(project: ReturnType<typeof example>) {
  return renderToStaticMarkup(<StillsQcTab project={project} fileMtimes={{"01.jpg":1,"02.jpg":2}}
    onUpdateAsset={()=>{}} onUpdateProject={()=>{}} onReplaceDetail={()=>{}} onToast={()=>{}} />);
}
function frame(project: ReturnType<typeof example>, i: number) {
  return renderToStaticMarkup(<OpusTypography project={project} activeSlot={project.slots[i]}
    activeAsset={project.assets.find(a=>a.id===project.order[i])} globalFrame={project.slots[i].startFrame}/>);
}
test("审图画面有独立的标题，换字不会改图片路径",()=>{
  const p=example(true);
  const html=preview(p);
  assert.ok(html.includes(">洛阳镇的秋天</text>") && html.includes(">编钟上扬</text>"));
  p.assets[1].zhTitle="演奏编钟";
  assert.ok(preview(p).includes(">演奏编钟</text>"));
  assert.ok(preview(p).includes("/projects/test/02.jpg?v=2"));
});
test("排版跟随调序，两个明暗镜头标题锚点一致且不叠加幕文案",()=>{
  const p=example(true);
  const a=frame(p,0), b=frame(p,1);
  assert.match(a,/>编钟上扬<\/text>/);
  assert.match(b,/>洛阳镇的秋天<\/text>/);
  assert.doesNotMatch(b,/>随州<\/text>/);
  const pos=(s:string)=>s.match(/<text[^>]+x="([\d.]+)" y="([\d.]+)"/)?.slice(1).map(Number);
  assert.deepEqual(pos(a),pos(b));
  assert.ok(pos(a)![1] < 1080*.42);
  assert.notEqual(a.match(/fill="(.*?)"/)?.[1],b.match(/fill="(.*?)"/)?.[1]);
});
test("不启用标题的项目保留空白开篇和终幕文案",()=>{
  for(const flag of [undefined,false]){
    const p=example(flag);
    assert.equal(frame(p,0),"");
    assert.match(frame(p,1),/>随州<\/text>/);
    assert.ok(!preview(p).includes(">编钟上扬</text>"));
  }
});

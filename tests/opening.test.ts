import assert from "node:assert/strict";
import test from "node:test";
import { ProjectSchema } from "../shared/schema";
import { filmOpacity } from "../engine/ArcFilm";

const schema = ProjectSchema.shape.canvas;

test("关闭片头淡入后，从第一帧就完整显示画面和片名", () => {
  const canvas = schema.parse({ fadeIn: false, totalFrames: 576 });
  assert.equal(canvas.fadeIn, false);
  for (let frame = 0; frame <= 5; frame++) assert.equal(filmOpacity(frame, canvas), 1);
});

test("未设置及启用淡入的项目保留原来的五帧过渡", () => {
  for (const fadeIn of [undefined, true]) {
    const canvas = schema.parse({ fadeIn });
    for (let frame = 0; frame <= 5; frame++) assert.equal(filmOpacity(frame, canvas), frame / 5);
  }
});

test("片头设置不影响最后十六帧的淡出", () => {
  for (const fadeIn of [false, true]) {
    const canvas = schema.parse({ fadeIn, totalFrames: 577 });
    assert.equal(filmOpacity(561, canvas), 1);
    assert.ok(Math.abs(filmOpacity(571, canvas) - 1 / 3) < 1e-8);
    assert.equal(filmOpacity(576, canvas), 0);
  }
});

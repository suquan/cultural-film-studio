import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import path from "node:path";
import express from "express";
import { createApiRouter } from "../server/api";

test("本机工作台能指向正在服务的工程根目录，避免其他工作区收到相对路径", async (t) => {
  const app = express();
  app.use("/api", createApiRouter(() => ""));
  const server = app.listen(0,"127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const res = await fetch("http://127.0.0.1:" + addr.port + "/api/projects/demo-china");
  assert.equal(res.status,200);
  const data = await res.json();
  assert.equal(data.studioRoot, path.resolve(fileURLToPath(new URL("..", import.meta.url))));
  assert.equal(data.project.studioRoot,undefined);
});

test("工作台拒绝按过期页面生成新拼图",async t=>{
  const app=express();
  app.use(express.json());
  app.use("/api",createApiRouter(()=>""));
  const server=app.listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await once(server,"listening");
  const addr=server.address();
  assert.ok(addr&&typeof addr==="object");
  const res=await fetch("http://127.0.0.1:"+addr.port+"/api/projects/demo-china/audit",{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({expectedMtimeMs:1}),
  });
  assert.equal(res.status,409);
});

test("复制目录时若工程 ID 沿用原名，工作台不生成指回原目录的任务",async t=>{
  const fs=await import("node:fs");
  const { PROJECTS_DIR }=await import("../server/paths");
  const copy=fs.mkdtempSync(path.join(PROJECTS_DIR,"hand-off-copy-"));
  t.after(()=>fs.rmSync(copy,{recursive:true,force:true}));
  fs.copyFileSync(path.join(PROJECTS_DIR,"demo-china/project.json"),path.join(copy,"project.json"));
  const app=express();
  app.use("/api",createApiRouter(()=>""));
  const server=app.listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await once(server,"listening");
  const addr=server.address();
  assert.ok(addr&&typeof addr==="object");
  const res=await fetch("http://127.0.0.1:"+addr.port+"/api/projects/"+path.basename(copy));
  assert.equal(res.ok,false);
});

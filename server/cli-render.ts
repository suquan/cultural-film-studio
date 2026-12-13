import fs from "node:fs";
import http from "node:http";
import express from "express";
import { ProjectSchema } from "../shared/schema";
import { PROJECTS_DIR, SHARED_ASSETS_DIR, assertSafeSlug, getProjectJsonPath } from "./paths";
import { getRenderEmitter, startProjectRenderJob } from "./renderer";

async function main() {
  const idx = process.argv.indexOf("--project");
  const slug = assertSafeSlug(idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : "demo-china");
  const jsonPath = getProjectJsonPath(slug);
  if (!fs.existsSync(jsonPath)) {
    console.error(`Project "${slug}" not found at ${jsonPath}`);
    process.exit(1);
  }

  const project = ProjectSchema.parse(JSON.parse(fs.readFileSync(jsonPath, "utf-8")));

  // Spin up ephemeral local asset server with CORS (for Remotion @font-face) & Range support
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    next();
  });
  app.use("/projects", express.static(PROJECTS_DIR, { acceptRanges: true }));
  app.use("/shared-assets", express.static(SHARED_ASSETS_DIR, { acceptRanges: true }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 3456;
  const origin = `http://127.0.0.1:${port}`;

  const mode = process.argv.includes("--final") ? "final" : "preview";
  let job;
  try {
    job = startProjectRenderJob(slug, project, origin, mode);
  } catch (error) {
    server.close();
    throw error;
  }
  const emitter = getRenderEmitter(job.jobId)!;

  await new Promise<void>((resolve, reject) => {
    emitter.on("update", (state) => {
      process.stdout.write(`\r[${String(state.progress).padStart(3, " ")}%] ${state.message}   `);
      if (state.status === "done") {
        console.log(`\n\nOutput: projects/${slug}/${state.mp4File}`);
        resolve();
      } else if (state.status === "error") {
        console.error(`\n\nRender failed: ${state.error}`);
        reject(new Error(state.error));
      }
    });
  });

  server.close();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

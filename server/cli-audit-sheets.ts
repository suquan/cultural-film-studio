import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ROUND_MATCH_GUIDE } from "../shared/roundMatch";
import { ProjectSchema } from "../shared/schema";
import { assertSafeSlug, getProjectDir, getProjectJsonPath } from "./paths";

const execFileAsync = promisify(execFile);

const TILE_W = 480;
const TILE_H = 270;
const COLS = 4;
const ROWS = 3;
const SHEET_W = TILE_W * COLS; // 1920
const SHEET_H = TILE_H * ROWS; // 810

// Crisp 5x7 pixel bitmap font for digits, #, L, D, S, Z, space (zero system font dependencies!)
const FONT_5X7: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
  "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crcBuf]);
}

function encodeRgbaPng(width: number, height: number, rgba: Buffer): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function setPx(buf: Buffer, w: number, h: number, x: number, y: number, r: number, g: number, b: number, a: number) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
  const idx = (iy * w + ix) * 4;
  buf[idx] = r;
  buf[idx + 1] = g;
  buf[idx + 2] = b;
  buf[idx + 3] = a;
}

function fillRect(
  buf: Buffer,
  w: number,
  h: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  r: number,
  g: number,
  b: number,
  a: number
) {
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) {
      setPx(buf, w, h, x, y, r, g, b, a);
    }
  }
}

function drawBitmapText(
  buf: Buffer,
  w: number,
  h: number,
  text: string,
  x0: number,
  y0: number,
  scale: number,
  r: number,
  g: number,
  b: number,
  a = 255
) {
  let cx = x0;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT_5X7[ch] || FONT_5X7[" "];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === "1") {
          fillRect(buf, w, h, cx + gx * scale, y0 + gy * scale, scale, scale, r, g, b, a);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawDashedHLine(
  buf: Buffer,
  w: number,
  h: number,
  xStart: number,
  xEnd: number,
  y: number,
  thickness: number,
  r: number,
  g: number,
  b: number,
  a: number
) {
  for (let x = xStart; x <= xEnd; x++) {
    if ((x - xStart) % 10 >= 6) continue;
    for (let dy = 0; dy < thickness; dy++) {
      setPx(buf, w, h, x, y + dy, r, g, b, a);
    }
  }
}

interface TileMeta {
  slotIndex: number;
  assetId: string;
  polarity: "L" | "D";
  textGroup: string;
  stillAbs: string | null;
}

function buildOverlayPng(
  tiles: TileMeta[],
  mode: "blind" | "arc" | "circle",
  arcCx1080: number,
  arcApexY1080: number,
  arcRadius1080: number
): Buffer {
  const rgba = Buffer.alloc(SHEET_W * SHEET_H * 4, 0);
  const scaleX = TILE_W / 1920;
  const scaleY = TILE_H / 1080;

  tiles.forEach((tile, idx) => {
    const r = Math.floor(idx / COLS);
    const c = idx % COLS;
    const ox = c * TILE_W;
    const oy = r * TILE_H;

    // Subtle tile divider border
    for (let x = 0; x < TILE_W; x++) {
      setPx(rgba, SHEET_W, SHEET_H, ox + x, oy, 30, 30, 34, 220);
      setPx(rgba, SHEET_W, SHEET_H, ox + x, oy + TILE_H - 1, 30, 30, 34, 220);
    }
    for (let y = 0; y < TILE_H; y++) {
      setPx(rgba, SHEET_W, SHEET_H, ox, oy + y, 30, 30, 34, 220);
      setPx(rgba, SHEET_W, SHEET_H, ox + TILE_W - 1, oy + y, 30, 30, 34, 220);
    }

    if (mode === "circle") {
      // 圆心便于比较相邻镜头的位置，圆的大小仍随景别变化。
      const { cx, cy, radius } = ROUND_MATCH_GUIDE;
      for (let degree = 0; degree < 360; degree++) {
        if (degree % 10 >= 6) continue;
        const theta = degree * Math.PI / 180;
        const x = ox + Math.round((cx + radius * Math.cos(theta)) * scaleX);
        const y = oy + Math.round((cy + radius * Math.sin(theta)) * scaleY);
        fillRect(rgba, SHEET_W, SHEET_H, x, y, 2, 2, 255, 238, 40, 240);
      }
      const x = ox + Math.round(cx * scaleX);
      const y = oy + Math.round(cy * scaleY);
      fillRect(rgba, SHEET_W, SHEET_H, x - 6, y, 13, 1, 255, 238, 40, 240);
      fillRect(rgba, SHEET_W, SHEET_H, x, y - 6, 1, 13, 255, 238, 40, 240);
    }
    if (mode === "arc") {
      // Exact R=2200px master convex arc (bright yellow #FFEE28)
      const cx = arcCx1080 * scaleX;
      const apexY = arcApexY1080 * scaleY;
      const rad = arcRadius1080 * scaleX;
      const cy = apexY + rad;
      for (let x = 0; x < TILE_W; x++) {
        if (x % 12 >= 8) continue; // crisp dashed line
        const dx = x - cx;
        const y = cy - Math.sqrt(Math.max(0, rad * rad - dx * dx));
        for (let dy = -1; dy <= 1; dy++) {
          setPx(rgba, SHEET_W, SHEET_H, ox + x, oy + Math.round(y) + dy, 255, 238, 40, 240);
        }
      }

      // Dual cyan typography safe lines (y=454..562 for curved acts, y=340..430 for closing)
      if (tile.textGroup === "closing") {
        const x1 = ox + Math.round(540 * scaleX);
        const x2 = ox + Math.round(1380 * scaleX);
        drawDashedHLine(rgba, SHEET_W, SHEET_H, x1, x2, oy + Math.round(340 * scaleY), 2, 0, 240, 255, 225);
        drawDashedHLine(rgba, SHEET_W, SHEET_H, x1, x2, oy + Math.round(430 * scaleY), 1, 0, 240, 255, 185);
      } else if (tile.textGroup !== "none") {
        const x1 = ox + Math.round(340 * scaleX);
        const x2 = ox + Math.round(1580 * scaleX);
        drawDashedHLine(rgba, SHEET_W, SHEET_H, x1, x2, oy + Math.round(454 * scaleY), 2, 0, 240, 255, 225);
        drawDashedHLine(rgba, SHEET_W, SHEET_H, x1, x2, oy + Math.round(562 * scaleY), 1, 0, 240, 255, 185);
      }
    }

    // Minimal corner ID badge (ZERO titles so Gate-2 blind recognition stays 100% honest!)
    const tag = mode === "blind" ? `#${tile.assetId}` : `#${tile.assetId} ${tile.polarity}`;
    const boxW = mode === "blind" ? 56 : 82;
    fillRect(rgba, SHEET_W, SHEET_H, ox, oy, boxW, 24, 10, 10, 12, 225);
    if (mode === "blind") {
      drawBitmapText(rgba, SHEET_W, SHEET_H, tag, ox + 7, oy + 5, 2, 255, 255, 255, 255);
    } else {
      drawBitmapText(rgba, SHEET_W, SHEET_H, `#${tile.assetId}`, ox + 7, oy + 5, 2, 255, 238, 40, 255);
      const isLight = tile.polarity === "L";
      drawBitmapText(
        rgba,
        SHEET_W,
        SHEET_H,
        tile.polarity,
        ox + 60,
        oy + 5,
        2,
        isLight ? 120 : 180,
        isLight ? 240 : 210,
        isLight ? 180 : 255,
        255
      );
    }
  });

  return encodeRgbaPng(SHEET_W, SHEET_H, rgba);
}

async function renderSheetJpg(tiles: TileMeta[], overlayPngPath: string, outJpgPath: string) {
  const args: string[] = ["-y"];
  const filterParts: string[] = [];
  const xstackInputs: string[] = [];
  const layoutParts: string[] = [];

  for (let i = 0; i < COLS * ROWS; i++) {
    const t = tiles[i];
    if (t && t.stillAbs && fs.existsSync(t.stillAbs)) {
      args.push("-i", t.stillAbs);
      filterParts.push(
        `[${i}:v]scale=${TILE_W}:${TILE_H}:force_original_aspect_ratio=increase,crop=${TILE_W}:${TILE_H},setsar=1[t${i}]`
      );
    } else {
      args.push("-f", "lavfi", "-i", `color=c=#181214:s=${TILE_W}x${TILE_H}:d=1`);
      filterParts.push(`[${i}:v]setsar=1[t${i}]`);
    }
    xstackInputs.push(`[t${i}]`);
    const r = Math.floor(i / COLS);
    const c = i % COLS;
    layoutParts.push(`${c * TILE_W}_${r * TILE_H}`);
  }

  const overlayIdx = COLS * ROWS;
  args.push("-i", overlayPngPath);

  const filterComplex = [
    ...filterParts,
    `${xstackInputs.join("")}xstack=inputs=${COLS * ROWS}:layout=${layoutParts.join("|")}[grid]`,
    `[grid][${overlayIdx}:v]overlay=0:0[out]`,
  ].join(";");

  args.push("-filter_complex", filterComplex, "-map", "[out]", "-frames:v", "1", "-q:v", "3", outJpgPath);
  await execFileAsync("ffmpeg", args, { maxBuffer: 20 * 1024 * 1024 });
}

async function main() {
  const args = process.argv.slice(2);
  const pIdx = args.indexOf("--project");
  const rawSlug = pIdx >= 0 ? args[pIdx + 1] : args.find((a) => !a.startsWith("-"));
  if (!rawSlug) {
    console.error("Usage: npm run audit-sheets -- --project <slug>");
    process.exit(1);
  }

  const slug = assertSafeSlug(rawSlug);
  const pDir = getProjectDir(slug);
  const jsonPath = getProjectJsonPath(slug);
  if (!fs.existsSync(jsonPath)) {
    console.error(`❌ Project not found: ${jsonPath}`);
    process.exit(1);
  }

  const project = ProjectSchema.parse(JSON.parse(fs.readFileSync(jsonPath, "utf-8")));
  const workDir = path.join(pDir, "work");
  fs.mkdirSync(workDir, { recursive: true });

  const assetsById = Object.fromEntries(project.assets.map((a) => [a.id, a]));
  const orderedIds = project.order.length ? project.order : project.assets.map((a) => a.id);

  const allTiles: TileMeta[] = orderedIds.map((aid, idx) => {
    const asset = assetsById[aid];
    const slot = project.slots[idx];
    const stillAbs = asset?.stillFile ? path.join(pDir, asset.stillFile) : null;
    return {
      slotIndex: slot?.slotIndex ?? idx + 1,
      assetId: aid,
      polarity: asset?.polarity ?? "L",
      textGroup: slot?.textGroup ?? (idx >= 15 && idx < orderedIds.length - 1 ? "act3_a" : idx === orderedIds.length - 1 ? "closing" : "none"),
      stillAbs,
    };
  });

  // Hard Gate-2 Guard: NEVER allow audit-sheets to pass on missing/un-generated stills!
  const missingTiles = allTiles.filter((t) => !t.stillAbs || !fs.existsSync(t.stillAbs));
  if (allTiles.length === 0 || missingTiles.length > 0) {
    console.error(
      `\n❌ Gate-2 BLOCKED: "${slug}" has ${missingTiles.length}/${allTiles.length} missing still image files in stills/!`
    );
    if (missingTiles.length > 0) {
      console.error(
        `   Missing IDs: ${missingTiles.slice(0, 12).map((m) => `#${m.assetId}`).join(", ")}${
          missingTiles.length > 12 ? ` ... (+${missingTiles.length - 12} more)` : ""
        }`
      );
    }
    console.error(
      `   You MUST actually generate all 16:9 still images into projects/${slug}/stills/ BEFORE running audit-sheets or handing off to the user.\n`
    );
    process.exit(1);
  }

  const sheetCount = Math.ceil(allTiles.length / (COLS * ROWS));
  const generated: string[] = [];
  const guide = project.canvas.guide === "circle" ? "circle" : "arc";

  for (let s = 0; s < sheetCount; s++) {
    const chunk = allTiles.slice(s * COLS * ROWS, (s + 1) * COLS * ROWS);
    const num = String(s + 1).padStart(2, "0");

    for (const mode of ["blind", guide] as const) {
      const overlayPng = buildOverlayPng(
        chunk,
        mode,
        project.canvas.arcCx,
        project.canvas.arcApexY,
        project.canvas.arcRadius
      );
      const tmpOverlay = path.join(workDir, `_tmp_overlay_${mode}_${num}.png`);
      const outJpg = path.join(workDir, `audit_${mode}_${num}.jpg`);
      fs.writeFileSync(tmpOverlay, overlayPng);
      try {
        await renderSheetJpg(chunk, tmpOverlay, outJpg);
        generated.push(outJpg);
      } finally {
        if (fs.existsSync(tmpOverlay)) fs.unlinkSync(tmpOverlay);
      }
    }
  }

  console.log(`\n✅ Gate-2 Audit Sheets generated for "${slug}" (${allTiles.length} shots across ${sheetCount} sheets each):`);
  console.log(`\n👁️  Unlabeled Blind-Recognition Sheets (0.3s instant recognition, ZERO titles):`);
  generated
    .filter((f) => f.includes("audit_blind_"))
    .forEach((f) => console.log(`   - ${f}`));
  console.log(guide === "circle" ? "\n圆心参考拼图" : `\n参考弧线拼图，半径 ${project.canvas.arcRadius} px`);
  generated.filter((f) => f.includes("audit_" + guide + "_")).forEach((f) => console.log("   - " + f));
  console.log(guide === "circle"
    ? "请逐张看图，确认连续镜头的圆心位置、主体辨识度与文字可读性。"
    : "请逐张看图，确认主体的弧线和留白，标出需要修正的镜头。");
}

main().catch((err) => {
  console.error("❌ audit-sheets failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});

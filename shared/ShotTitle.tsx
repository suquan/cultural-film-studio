import React from "react";

import type { AssetItem, ProjectData, TimelineSlot } from "./schema";

export interface TitleLayout {
  typography?: ProjectData["typography"];
  asset?: AssetItem;
  slot?: TimelineSlot;
  frame?: number;
}

type TitleProps = TitleLayout & { text: string; ink: "white" | "black" };

// 英文排在中文下方，两个字行以同一条垂直线为中心。
function BilingualTitle({ text, ink, typography, asset, slot, frame }: TitleProps) {
  const closing = slot?.textGroup === "closing" ? typography?.signature : undefined;
  const progress = slot && frame != null ? (frame - slot.startFrame) / slot.durationFrames : 0;
  const signature = closing && progress >= 0.45 ? closing : undefined;
  const alpha = closing ? Math.min(1, Math.abs(progress - 0.45) / 0.064) : 1;
  const zh = (signature?.zh ?? text).trim();
  const en = (signature?.en ?? asset?.enTitle ?? "").trim().toUpperCase();
  const x = asset?.titlePosition === "left" && !signature ? 480 : 960;
  const fill = ink === "white" ? "#FFF9EC" : "#241F1B";
  const size = Math.min(signature ? 65 : 56, (x === 480 ? 606 : 1290) / (Array.from(zh).length * 1.18));
  const gap = size * (signature ? 0.18 : 0.195);
  const enSize = Math.min(24, (x === 480 ? 604 : 1300) / Math.max(1, en.length * 0.82));
  const enGap = enSize * (signature ? 0.20 : 0.128);
  return (
    <svg className="shot-title-layer bilingual" viewBox="0 0 1920 1080"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 7, pointerEvents: "none" }}>
      <g transform={`translate(${x} 0)`} fill={fill} opacity={alpha} textAnchor="middle">
        <text lang="zh-CN" x={gap / 2} y={signature ? 324 : 314}
          fontFamily="'ZhuqueFilm', 'Songti SC', serif" fontSize={size} fontWeight={400}
          stroke={fill} strokeWidth={0.58} strokeLinejoin="round" letterSpacing={gap}>{zh}</text>
        {en && <text lang="en" x={enGap / 2} y={signature ? 375 : 360}
          fontFamily="'Avenir Next', Avenir, 'Helvetica Neue', Arial, sans-serif"
          fontSize={enSize} fontWeight={500} letterSpacing={enGap} opacity={0.95}>{en}</text>}
      </g>
    </svg>
  );
}

// 以画幅为坐标系，字层不随底图的推拉移动。偏左排版给中间的高主体让出空间。
export function ShotTitle({ text, ink, ...layout }: TitleProps) {
  const title = text.trim();
  if (!title) return null;
  if (layout.typography?.bilingual) return <BilingualTitle text={title} ink={ink} {...layout} />;
  const size = Math.min(88, 1580 / (Array.from(title).length * 1.15));
  return (
    <svg
      className="shot-title-layer"
      viewBox="0 0 1920 1080"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 7, pointerEvents: "none" }}
    >
      <text
        x="144" y="330"
        fill={ink === "white" ? "#FFF9EB" : "#231F1B"}
        fontFamily="'Songti SC', 'Noto Serif SC', 'STSong', serif"
        fontSize={size}
        fontWeight={600}
        letterSpacing={size * 0.095}
      >
        {title}
      </text>
    </svg>
  );
}

import React from "react";
import { RoundMatchTitle } from "./RoundMatchTitle";
import type { AssetItem, ProjectData } from "./schema";

export function VisualStyleTitle({layout,text,isClosing,ink,typography,asset}: {
  layout: "center" | "left";
  text: string;
  isClosing: boolean;
  ink: "white" | "black";
  typography?: ProjectData["typography"];
  asset?: AssetItem;
}) {
  if (layout === "center") {
    return <RoundMatchTitle text={text} isClosing={isClosing} ink={isClosing ? ink : "white"}
      english={typography?.signature?.en} />;
  }
  const title = (isClosing ? typography?.acts.closing || text : text).trim();
  const english = (isClosing ? typography?.signature?.en : asset?.enTitle)?.trim();
  const fill = ink === "black" ? "#261d19" : "#fff6e6";
  const fontSize = Math.min(74, 660 / Math.max(1, Array.from(title).length * 1.1));
  return (
    <svg className="visual-style-title" viewBox="0 0 1920 1080"
      style={{position:"absolute",inset:0,width:"100%",height:"100%",zIndex:7,pointerEvents:"none"}}>
      <g fill={fill} style={{filter: ink === "white" ? "drop-shadow(0 2px 6px #13110d99)" : undefined}}>
        <text x="154" y="553" fontSize={fontSize} fontWeight={400} letterSpacing={fontSize * .08}
          fontFamily="'ZhuqueFilm', 'Songti SC', serif">{title}</text>
        {english && <text x="154" y="607" fontSize={Math.min(26, 1200 / Math.max(1, english.length))}
          letterSpacing={2} fontFamily="'Avenir Next', 'Helvetica Neue', sans-serif">{english}</text>}
      </g>
    </svg>
  );
}

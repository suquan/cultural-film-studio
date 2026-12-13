import React from "react";

export function RoundMatchTitle({text, isClosing, ink, english}: {
  text: string;
  isClosing: boolean;
  ink: "white" | "black";
  english?: string;
}) {
  const fill = ink === "black" ? "#261d19" : "#fff6e6";
  const fontSize = Math.min(isClosing ? 114 : 67, 1320 / Math.max(1, Array.from(text).length));
  return (
    <svg className="round-match-title" viewBox="0 0 1920 1080"
      style={{position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 7, pointerEvents: "none"}}>
      <g textAnchor="middle" fill={fill}
        style={{filter: ink === "white" ? "drop-shadow(0 2px 5px #150e0bb8)" : undefined}}>
        <text x="960" y={isClosing ? 389 : 555} fontSize={fontSize} fontWeight={isClosing ? 600 : 400}
          fontFamily={isClosing ? "'Kaiti SC', 'ZhuqueFilm', 'Songti SC', serif" : "'ZhuqueFilm', 'Songti SC', serif"}
          letterSpacing={isClosing ? 14 : 5}>{text}</text>
        {isClosing && english?.trim() && <text x="960" y="460" fontSize={25} letterSpacing={7}
          fontFamily="'Avenir Next', 'Helvetica Neue', sans-serif">{english.trim().toUpperCase()}</text>}
      </g>
    </svg>
  );
}

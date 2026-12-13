import React from "react";
import { VisualStyleTitle } from "@shared/VisualStyleTitle";
import { ShotTitle, type TitleLayout } from "@shared/ShotTitle";

interface TypographyOverlayProps extends TitleLayout {
  styleLayout?: "original" | "center" | "left";
  text: string;
  shotTitles?: boolean;
  isClosing: boolean;
  ink: "white" | "black";
  fontSize: number;
  baselineY?: number;
  arcRadius?: number;
  show: boolean;
}

const CJK_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;

function computeCurvedGlyphs(text: string, fontSize: number, baselineY: number, radius: number) {
  const chars = Array.from(text || "");
  if (!chars.length) return [];
  const hasCjk = CJK_RE.test(text);
  const cx = 960;
  const cy = baselineY + radius;
  const widths = chars.map((ch) => {
    if (ch === " ") return fontSize * 0.26;
    if ("ijl’'".includes(ch)) return fontSize * 0.28;
    if ("frt".includes(ch)) return fontSize * 0.39;
    if ("mMwW".includes(ch)) return fontSize * 0.80;
    if (CJK_RE.test(ch)) return fontSize * 1.02;
    return fontSize * 0.54;
  });
  const track = hasCjk ? fontSize * 0.045 : -fontSize * 0.018;
  let cursor = 0;
  const centers = widths.map((w, i) => {
    const mid = cursor + w / 2;
    cursor += w + (i < widths.length - 1 ? track : 0);
    return mid;
  });
  const totalW = cursor;
  return chars.map((char, i) => {
    const arcLen = centers[i] - totalW / 2;
    const theta = arcLen / radius;
    const x = cx + radius * Math.sin(theta);
    const y = cy - radius * Math.cos(theta);
    const deg = (theta * 180) / Math.PI;
    return { char, x, y, deg };
  });
}

export const TypographyOverlay: React.FC<TypographyOverlayProps> = ({
  text,
  shotTitles,
  isClosing,
  ink,
  fontSize,
  baselineY = 516,
  arcRadius = 3400,
  show,
  styleLayout,
  ...layout
}) => {
  if (!show || !text) return null;
  if (styleLayout === "left" || (!shotTitles && (styleLayout === "center" || !styleLayout && layout.typography?.roundMatch))) {
    return <VisualStyleTitle layout={styleLayout === "left" ? "left" : "center"} text={text} isClosing={isClosing} ink={ink}
      typography={layout.typography} asset={layout.asset} />;
  }
  if (shotTitles) return <ShotTitle text={text} ink={ink} {...layout} />;
  const hasCjk = CJK_RE.test(text);
  const fill = ink === "white" ? "#EFECE3" : "#1A1815";
  const opacity = ink === "white" ? 0.96 : 0.91;
  const filter = ink === "white" ? "drop-shadow(0px 2px 10px rgba(0,0,0,0.34))" : "none";
  const fontStack = "'NewsreaderLocal', 'Songti SC', 'Noto Serif SC', 'STSong', Georgia, serif";

  if (isClosing) {
    return (
      <svg
        className="overlay-svg"
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid meet"
        style={{ zIndex: 7, opacity, filter }}
      >
        <text
          x="960"
          y={baselineY || 368}
          textAnchor="middle"
          fill={fill}
          fontFamily={fontStack}
          fontSize={hasCjk ? "102" : "94"}
          fontWeight={hasCjk ? "500" : "480"}
          letterSpacing={hasCjk ? "0.14em" : "-0.015em"}
        >
          {text}
        </text>
      </svg>
    );
  }

  const effectiveSize = hasCjk ? Math.min(fontSize * 0.88, 198) : fontSize;
  const glyphs = computeCurvedGlyphs(text, effectiveSize, baselineY, arcRadius);
  return (
    <svg
      className="overlay-svg"
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid meet"
      style={{ zIndex: 7, opacity, filter }}
    >
      {glyphs.map((g, i) =>
        g.char === " " ? null : (
          <text
            key={`${text}-${i}`}
            x="0"
            y="0"
            textAnchor="middle"
            fill={fill}
            fontFamily={fontStack}
            fontSize={effectiveSize}
            fontWeight={hasCjk ? "500" : "485"}
            transform={`translate(${g.x.toFixed(1)}, ${g.y.toFixed(1)}) rotate(${g.deg.toFixed(2)})`}
          >
            {g.char}
          </text>
        )
      )}
    </svg>
  );
};

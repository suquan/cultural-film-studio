import React from "react";
import type { ProjectData, TimelineSlot } from "@shared/schema";
import { getStyleGuide } from "@shared/visualStyles";

export function CompositionGuide({project,slot,reference=true,titles=false}: {
  project: ProjectData; slot?: TimelineSlot; reference?: boolean; titles?: boolean;
}) {
  const strokes = getStyleGuide(project,slot).filter(s => s.kind === "title" ? titles : reference);
  if (!strokes.length) return null;
  return (
    <svg className="overlay-svg composition-guide" viewBox="0 0 1920 1080"
      preserveAspectRatio="none" aria-hidden="true" style={{zIndex:5,pointerEvents:"none"}}>
      {strokes.map(({kind,points,closed},index) => {
        const path = points.map(([x,y],i)=>(i ? "L" : "M")+`${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + (closed ? " Z" : "");
        return <path key={index} d={path} fill="none" stroke={kind === "title" ? "#00F0FF" : "#FFEE28"}
          strokeWidth={kind === "title" ? 3 : 4} strokeDasharray="16 10" opacity={.92} />;
      })}
    </svg>
  );
}

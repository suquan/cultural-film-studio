import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  useCurrentFrame,
} from "remotion";
import type { ArcFilmInputProps, AssetItem, ProjectData, TimelineSlot } from "../shared/schema";
import { OpusTypography } from "./components/OpusTypography";
import { ShotVFXOverlay, computeShotMotion } from "./components/ShotVFX";

function resolveAssetUrl(baseUrl: string, relPath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanRel = relPath.replace(/^\/+/, "");
  return `${cleanBase}/${cleanRel}`;
}

const ShotLayer: React.FC<{
  slot: TimelineSlot;
  asset: AssetItem;
  canvas: ProjectData["canvas"];
  assetBaseUrl: string;
}> = ({ slot, asset, canvas, assetBaseUrl }) => {
  const localFrame = useCurrentFrame();
  const hasRealVideo = Boolean(asset.motion?.videoFile);
  const motion = computeShotMotion(asset, slot, canvas, localFrame, hasRealVideo);
  const stillUrl = resolveAssetUrl(assetBaseUrl, asset.stillFile);
  const videoUrl = asset.motion?.videoFile
    ? resolveAssetUrl(assetBaseUrl, asset.motion.videoFile)
    : null;

  return (
    <AbsoluteFill style={{ backgroundColor: "#060709", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: motion.outerTransform,
          transformOrigin: motion.outerOrigin,
          willChange: "transform",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: motion.innerTransform,
            transformOrigin: motion.innerOrigin,
            filter: motion.filter,
            willChange: "transform",
          }}
        >
          {videoUrl ? (
            <OffthreadVideo
              src={videoUrl}
              startFrom={Math.round((asset.motion?.startOffsetSec ?? 0) * canvas.fps)}
              playbackRate={asset.motion?.playbackRate ?? 1}
              muted
              style={{
                width: canvas.width,
                height: canvas.height,
                objectFit: "cover",
              }}
            />
          ) : (
            <Img
              src={stillUrl}
              style={{
                width: canvas.width,
                height: canvas.height,
                objectFit: "cover",
              }}
            />
          )}
        </div>
      </div>

      <ShotVFXOverlay
        asset={asset}
        slot={slot}
        canvas={canvas}
        localFrame={localFrame}
        hasRealVideo={hasRealVideo}
      />
    </AbsoluteFill>
  );
};

export function filmOpacity(frame: number, canvas: ProjectData["canvas"]): number {
  // 旧工程保留淡入。关闭时，播放器停在第零帧也能看到完整画面。
  const opening = canvas.fadeIn === false
    ? 1
    : interpolate(frame, [0, 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    opening *
    interpolate(frame, [canvas.totalFrames - 16, canvas.totalFrames - 1], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );
}

export const ArcFilm: React.FC<ArcFilmInputProps> = ({
  project,
  assetBaseUrl,
  fontUrl,
}) => {
  const frame = useCurrentFrame();
  const { canvas, slots, assets, order, audio, exportWatermark } = project;

  const assetsById = useMemo(() => {
    const map: Record<string, AssetItem> = {};
    for (const a of assets) map[a.id] = a;
    return map;
  }, [assets]);

  const activeIdx = slots.findIndex(
    (s) => frame >= s.startFrame && frame < s.startFrame + s.durationFrames
  );
  const activeSlot = activeIdx >= 0 ? slots[activeIdx] : undefined;
  const activeAsset = activeIdx >= 0 ? assetsById[order[activeIdx]] : undefined;

  const masterFade = filmOpacity(frame, canvas);

  const activeAudioRel = audio.masteredFile || audio.sourceFile;
  const audioUrl = activeAudioRel ? resolveAssetUrl(assetBaseUrl, activeAudioRel) : null;

  // Optional user-uploaded adaptive top-right watermark (sits UNDER film grain).
  // No built-in default logo: renders ONLY when enabled AND user has uploaded their own logo(s).
  // If only one variant is uploaded, reuse that user-uploaded logo across all shots.
  let watermarkUrl: string | null = null;
  if (exportWatermark.enabled) {
    const isLightBg = activeAsset?.polarity === "L";
    const customRel = isLightBg
      ? exportWatermark.lightBgLogo || exportWatermark.darkBgLogo
      : exportWatermark.darkBgLogo || exportWatermark.lightBgLogo;
    if (customRel) {
      watermarkUrl = resolveAssetUrl(assetBaseUrl, customRel);
    }
  }

  return (
    <AbsoluteFill style={{ backgroundColor: "#050608" }}>
      <style>{`
        @font-face {
          font-family: 'ZhuqueFilm';
          src: url('${fontUrl.replace(/[^/]+$/, "ZhuqueFangsong-Regular.ttf")}') format('truetype');
          font-weight: 400;
          font-style: normal;
        }
        @font-face {
          font-family: 'NewsreaderLocal';
          src: url('${fontUrl}') format('truetype');
          font-weight: 200 800;
          font-style: normal;
        }
      `}</style>

      {audioUrl && <Audio src={audioUrl} />}

      <AbsoluteFill style={{ opacity: masterFade }}>
        {slots.map((slot, idx) => {
          const asset = assetsById[order[idx]];
          if (!asset) return null;
          return (
            <Sequence
              key={`slot-${slot.slotIndex}-${asset.id}`}
              from={slot.startFrame}
              durationInFrames={slot.durationFrames}
              name={`Slot #${slot.slotIndex} (Asset ${asset.id}) - ${asset.zhTitle}`}
            >
              <ShotLayer
                slot={slot}
                asset={asset}
                canvas={canvas}
                assetBaseUrl={assetBaseUrl}
              />
            </Sequence>
          );
        })}

        <OpusTypography
          activeSlot={activeSlot}
          activeAsset={activeAsset}
          project={project}
          globalFrame={frame}
        />

        {watermarkUrl && (
          <Img
            src={watermarkUrl}
            style={{
              position: "absolute",
              right: 52,
              top: 44,
              height: exportWatermark.heightPx || 44,
              width: "auto",
              opacity: exportWatermark.opacity ?? 0.4,
              pointerEvents: "none",
            }}
          />
        )}
      </AbsoluteFill>

      {/* Subtle 35mm cinema radial vignette */}
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse 84% 78% at 50% 50%, rgba(0,0,0,0) 64%, rgba(0,0,0,0.22) 100%)",
        }}
      />

      {/* Unified 35mm film grain over footage, typography & watermark */}
      <svg
        width={canvas.width}
        height={canvas.height}
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          opacity: canvas.filmGrainOpacity ?? 0.045,
          mixBlendMode: "overlay",
        }}
      >
        <filter id="filmGrain35mm">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="2"
            seed={frame % 97}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width={canvas.width} height={canvas.height} filter="url(#filmGrain35mm)" />
      </svg>
    </AbsoluteFill>
  );
};

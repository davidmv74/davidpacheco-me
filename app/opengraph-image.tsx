import { ImageResponse } from "next/og";
import { serifFontData } from "./og-serif";

const TAGLINE =
  "By day I build healthcare products at scale. On the side I build things, at hackathons and on my own, and write to think harder about where the technology is going.";

// Image metadata
export const alt =
  `David Pacheco. ${TAGLINE}`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

// Image generation
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          backgroundColor: "#05070d",
          color: "#e6edf7",
          fontFamily: "Noto Serif",
        }}
      >
        <div
          style={{
            width: "72px",
            height: "6px",
            backgroundColor: "#22d3ee",
            marginBottom: "44px",
          }}
        />
        <div style={{ fontSize: "96px", lineHeight: 1.05 }}>
          David Pacheco
        </div>
        <div
          style={{
            marginTop: "30px",
            fontSize: "35px",
            lineHeight: 1.45,
            color: "#8b98ad",
            maxWidth: "920px",
          }}
        >
          {TAGLINE}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: "Noto Serif",
          data: serifFontData,
          style: "normal",
          weight: 400,
        },
      ],
    },
  );
}

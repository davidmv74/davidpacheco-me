import { ImageResponse } from "next/og";
import { serifFontData } from "./og-serif";

// Image metadata
export const alt =
  "David Pacheco — By day I build healthcare products at scale. I write short sci-fi to think harder about where the technology I ship is actually going.";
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
          backgroundColor: "#0c0a09",
          color: "#f5f0ea",
          fontFamily: "Noto Serif",
        }}
      >
        <div
          style={{
            width: "72px",
            height: "6px",
            backgroundColor: "#f59e0b",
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
            color: "#cdc6bd",
            maxWidth: "920px",
          }}
        >
          By day I build healthcare products at scale. I write short sci-fi to
          think harder about where the technology I ship is actually going.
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

import { ImageResponse } from "next/og";

export const alt = "Terriva — Privacy-First Period & Cycle Tracker";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #f3e4e4 0%, #f7ebeb 60%, #e9d9f6 100%)",
          color: "#2f4f4f",
          fontFamily: "serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div
            style={{
              fontSize: 22,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              fontWeight: 700,
              color: "#2f4f4f",
            }}
          >
            TERRIVA BY SKYBEE
          </div>
          <div
            style={{
              padding: "10px 20px",
              borderRadius: 9999,
              backgroundColor: "#2f4f4f",
              color: "#ffffff",
              fontSize: 18,
              fontWeight: 600,
            }}
          >
            Privacy-First PWA
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              fontSize: 84,
              lineHeight: 0.95,
              fontWeight: 700,
              letterSpacing: "-0.04em",
              color: "#2f4f4f",
            }}
          >
            Clarity Every Month
          </div>
          <div
            style={{
              fontSize: 30,
              lineHeight: 1.35,
              color: "#5a5a5a",
              maxWidth: 920,
            }}
          >
            Track periods and daily flow, predict cycles &amp; fertility windows,
            and keep your health insights encrypted with passkey lock.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 16,
            alignItems: "center",
            borderTop: "2px solid rgba(47, 79, 79, 0.2)",
            paddingTop: 28,
            fontSize: 22,
            color: "#2f4f4f",
          }}
        >
          <span>Cycle Predictions</span>
          <span>•</span>
          <span>Fertility Timeline</span>
          <span>•</span>
          <span>Encrypted AI Assistant</span>
          <span>•</span>
          <span>terriva.vercel.app</span>
        </div>
      </div>
    ),
    size,
  );
}

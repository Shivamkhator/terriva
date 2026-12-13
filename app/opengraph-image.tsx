import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/seo";

export const alt = "Terriva by Vamzeno — Privacy-First Period & Cycle Tracker";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  const displayHost = SITE_URL.replace(/^https?:\/\//i, "");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 68px",
          background:
            "radial-gradient(circle at 88% 18%, rgba(236, 72, 153, 0.22) 0%, transparent 45%), linear-gradient(135deg, #f8eeee 0%, #f3e4e4 52%, #e6d8f5 100%)",
          color: "#052b33",
          fontFamily: "Georgia, serif",
          position: "relative",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                backgroundColor: "#052b33",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                fontSize: 26,
                fontWeight: 700,
              }}
            >
              T
            </div>
            <div
              style={{
                fontSize: 20,
                letterSpacing: "0.24em",
                textTransform: "uppercase",
                fontWeight: 700,
                color: "#052b33",
              }}
            >
              TERRIVA BY VAMZENO
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 22px",
              borderRadius: 9999,
              backgroundColor: "#052b33",
              color: "#ffffff",
              fontSize: 17,
              fontWeight: 600,
              fontFamily: "sans-serif",
            }}
          >
            <span>AES-256 Encrypted</span>
            <span style={{ opacity: 0.6 }}>•</span>
            <span>Passkey Lock</span>
          </div>
        </div>

        {/* Center Hero + Visual Cycle Card */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 40,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 18,
              maxWidth: 700,
            }}
          >
            <div
              style={{
                fontSize: 82,
                lineHeight: 0.94,
                fontWeight: 700,
                letterSpacing: "-0.04em",
                color: "#052b33",
              }}
            >
              Clarity Every Month
            </div>
            <div
              style={{
                fontSize: 28,
                lineHeight: 1.38,
                color: "#3f5357",
                fontFamily: "sans-serif",
              }}
            >
              Privacy-first period &amp; cycle tracker. Log daily flow, predict
              fertility windows, and chat with your encrypted AI assistant.
            </div>
          </div>

          {/* Decorative Cycle Ring Motif */}
          <div
            style={{
              width: 240,
              height: 240,
              borderRadius: 9999,
              background: "rgba(255, 255, 255, 0.72)",
              border: "3px solid rgba(5, 43, 51, 0.14)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 20px 50px rgba(5, 43, 51, 0.12)",
            }}
          >
            <div
              style={{
                fontSize: 15,
                textTransform: "uppercase",
                letterSpacing: "0.18em",
                color: "#db2777",
                fontFamily: "sans-serif",
                fontWeight: 700,
              }}
            >
              Cycle Clarity
            </div>
            <div
              style={{
                fontSize: 64,
                fontWeight: 700,
                color: "#052b33",
                lineHeight: 1.1,
              }}
            >
              28d
            </div>
            <div
              style={{
                fontSize: 16,
                color: "#526569",
                fontFamily: "sans-serif",
              }}
            >
              Your Insights, Only Yours
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid rgba(5, 43, 51, 0.15)",
            paddingTop: 24,
            fontSize: 20,
            color: "#052b33",
            fontFamily: "sans-serif",
          }}
        >
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <span>Cycle Predictions</span>
            <span style={{ opacity: 0.4 }}>•</span>
            <span>Fertility Timeline</span>
            <span style={{ opacity: 0.4 }}>•</span>
            <span>AI Cycle Assistant</span>
          </div>
          <span style={{ fontWeight: 700 }}>{displayHost}</span>
        </div>
      </div>
    ),
    size,
  );
}

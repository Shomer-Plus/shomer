import { ImageResponse } from "next/og";

export const alt = "Shomer+ | Free Open-Source Content Protection";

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
          padding: "56px 64px",
          backgroundColor: "#070A0D",
          backgroundImage:
            "radial-gradient(circle at 85% 15%, rgba(16, 185, 129, 0.24) 0%, rgba(7, 10, 13, 0) 48%), radial-gradient(circle at 12% 88%, rgba(163, 230, 53, 0.14) 0%, rgba(7, 10, 13, 0) 45%)",
          color: "#F8FAFC",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
          border: "1px solid rgba(16, 185, 129, 0.25)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "58px",
                height: "58px",
                borderRadius: "16px",
                background:
                  "linear-gradient(135deg, rgba(16, 185, 129, 0.25), rgba(163, 230, 53, 0.18))",
                border: "1.5px solid rgba(16, 185, 129, 0.6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M12 2L4 5.5V11.5C4 16.8 7.4 21.4 12 22.8C16.6 21.4 20 16.8 20 11.5V5.5L12 2Z"
                  stroke="#10B981"
                  strokeWidth="2"
                  fill="rgba(16, 185, 129, 0.18)"
                />
                <path
                  d="M9 12.2L11.1 14.3L15.4 9.8"
                  stroke="#A3E635"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "28px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#FFFFFF",
                }}
              >
                Shomer+
              </span>
              <span
                style={{
                  fontSize: "15px",
                  fontWeight: 600,
                  color: "#10B981",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                }}
              >
                Open-Source Content Protection
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              borderRadius: "999px",
              backgroundColor: "rgba(16, 185, 129, 0.14)",
              border: "1px solid rgba(16, 185, 129, 0.45)",
              color: "#A3E635",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            $0 Forever · MIT License
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "1020px",
          }}
        >
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
            }}
          >
            Shomer+ | Free Open-Source Content Protection
          </div>
          <div
            style={{
              fontSize: "26px",
              fontWeight: 500,
              lineHeight: 1.4,
              color: "#CBD5E1",
            }}
          >
            Windows · Android · iPhone · macOS · Linux · 100% On-Device
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(148, 163, 184, 0.18)",
            paddingTop: "24px",
          }}
        >
          <div style={{ display: "flex", gap: "14px" }}>
            {["On-Device DNS", "WhatsApp Channel Guard", "Zero Telemetry"].map(
              (label) => (
                <div
                  key={label}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "10px",
                    backgroundColor: "rgba(15, 23, 42, 0.85)",
                    border: "1px solid rgba(16, 185, 129, 0.3)",
                    color: "#E2E8F0",
                    fontSize: "18px",
                    fontWeight: 600,
                  }}
                >
                  {label}
                </div>
              )
            )}
          </div>

          <div
            style={{
              fontSize: "20px",
              fontWeight: 600,
              color: "#10B981",
            }}
          >
            shomer-plus.onrender.com
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}

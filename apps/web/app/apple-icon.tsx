import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#070A0D",
          borderRadius: 40,
        }}
      >
        <svg width="136" height="136" viewBox="0 0 40 40" fill="none">
          <path
            d="M20 3L6.5 8.5V19.4C6.5 28 12.2 34.8 20 37.2C27.8 34.8 33.5 28 33.5 19.4V8.5L20 3Z"
            fill="#111614"
            stroke="#10B981"
            strokeWidth="2"
          />
          <path
            d="M20 8.5L11.5 12V19.2C11.5 24.8 15.2 29.4 20 31.2C24.8 29.4 28.5 24.8 28.5 19.2V12L20 8.5Z"
            fill="rgba(16,185,129,0.16)"
            stroke="rgba(52,211,153,0.45)"
            strokeWidth="1.2"
          />
          <path
            d="M15.4 19.8L18.6 23L25 16.5"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}

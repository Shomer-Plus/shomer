"use client";

import React, { useEffect, useRef } from "react";
import QRCode from "qrcode";

interface QrCodeCardProps {
  value: string;
  size?: number;
  caption?: string;
}

export function QrCodeCard({ value, size = 200, caption }: QrCodeCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    void QRCode.toCanvas(canvas, value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0a0e12",
        light: "#ffffff",
      },
    });
  }, [value, size]);

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div
        className="inline-flex items-center justify-center rounded-2xl bg-white p-3.5 shadow-sm"
        style={{ border: "1px solid rgba(0, 0, 0, 0.08)" }}
      >
        <canvas
          ref={canvasRef}
          width={size}
          height={size}
          aria-label={caption ?? "QR Code"}
          className="block rounded-lg"
        />
      </div>
      {caption && (
        <span
          className="text-center text-[12px] font-medium"
          style={{ color: "var(--fg-dim)" }}
        >
          {caption}
        </span>
      )}
    </div>
  );
}

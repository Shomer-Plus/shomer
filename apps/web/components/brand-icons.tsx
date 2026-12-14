import React from "react";

interface IconProps {
  className?: string;
  style?: React.CSSProperties;
}

export function AppleIcon({ className = "h-4 w-4", style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.78-.96 2.84 1.04.08 2.09-.52 2.72-1.3z" />
    </svg>
  );
}

export function AndroidIcon({ className = "h-4 w-4", style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M17.523 15.341a.97.97 0 0 1-.97-.97.97.97 0 0 1 .97-.97.97.97 0 0 1 .97.97.97.97 0 0 1-.97.97m-11.046 0a.97.97 0 0 1-.97-.97.97.97 0 0 1 .97-.97.97.97 0 0 1 .97.97.97.97 0 0 1-.97.97m11.405-6.02 1.997-3.46a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152L17.136 8.95a11.83 11.83 0 0 0-10.272 0L4.841 5.446a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.46C2.688 11.186.343 14.658 0 18.761h24c-.344-4.103-2.688-7.575-6.118-9.44z" />
    </svg>
  );
}

export function WindowsIcon({ className = "h-4 w-4", style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M2 3.5 11.1 2.2v9.2H2V3.5zm10.1-1.4L22 .7v10.7h-9.9V2.1zM2 12.6h9.1v9.2L2 20.5v-7.9zm10.1 0H22v10.7l-9.9-1.4v-9.3z" />
    </svg>
  );
}

export function LinuxIcon({ className = "h-4 w-4", style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M12 2c-2.6 0-4.2 2.2-4.2 5.4 0 1.3.2 2.5.4 3.4-1.5 1.4-2.7 3.5-2.7 5.8 0 1.8.8 3.2 2.2 3.8.5.9 1.6 1.6 2.9 1.6.7 0 1.1-.2 1.4-.5.3.3.7.5 1.4.5 1.3 0 2.4-.7 2.9-1.6 1.4-.6 2.2-2 2.2-3.8 0-2.3-1.2-4.4-2.7-5.8.2-.9.4-2.1.4-3.4C16.2 4.2 14.6 2 12 2zm-1.6 5.4a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8zm3.2 0a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8zM12 10.2c1.1 0 2 .5 2 1.1s-.9 1.2-2 1.2-2-.6-2-1.2.9-1.1 2-1.1z" />
    </svg>
  );
}

export function WhatsAppIcon({ className = "h-4 w-4", style }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M12.03 2C6.51 2 2.04 6.47 2.04 11.98c0 1.76.46 3.48 1.34 5L2 22l5.17-1.35a9.95 9.95 0 0 0 4.86 1.24h.01c5.51 0 9.98-4.47 9.98-9.98S17.55 2 12.03 2zm5.82 14.12c-.25.7-1.43 1.34-1.99 1.42-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.69-.63-2.98-1.28-4.92-4.3-5.07-4.5-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.03-2.48c.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.84 2.06.92 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.09 1.33 2.39 1.48.3.15.47.12.64-.07.18-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.49.22.57.35.07.12.07.72-.18 1.42z" />
    </svg>
  );
}

export function PlatformBrandIcon({
  platform,
  className = "h-4 w-4",
  style,
}: {
  platform: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  if (platform === "ios" || platform === "macos") {
    return <AppleIcon className={className} style={style} />;
  }
  if (platform === "android") {
    return <AndroidIcon className={className} style={style} />;
  }
  if (platform === "linux") {
    return <LinuxIcon className={className} style={style} />;
  }
  return <WindowsIcon className={className} style={style} />;
}

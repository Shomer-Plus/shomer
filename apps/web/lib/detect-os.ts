"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

function detectOsName(): string {
  const ua = window.navigator.userAgent.toLowerCase();
  if (ua.includes("iphone") || ua.includes("ipad")) return "iOS";
  if (ua.includes("android")) return "Android";
  if (ua.includes("mac")) return "macOS";
  if (ua.includes("linux")) return "Linux";
  return "Windows";
}

export function useDetectedOsName(): string {
  return useSyncExternalStore(emptySubscribe, detectOsName, () => "Windows");
}

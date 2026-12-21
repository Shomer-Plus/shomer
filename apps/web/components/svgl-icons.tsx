"use client";

import React from "react";
import type { ServiceId } from "@/lib/domain/services-catalog";

/**
 * Official-style crisp SVGL brand icons (svgl.app) for Shomer+ Service Catalog.
 * Inline SVG for 0ms paint, zero network dependency, and crisp rendering in dark & light themes.
 */
export function ServiceBrandIcon({
  id,
  className = "h-5 w-5 shrink-0",
}: {
  id: ServiceId;
  className?: string;
}) {
  switch (id) {
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#FF0000"
            d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8z"
          />
          <path fill="#FFFFFF" d="M9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.87a8.16 8.16 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.3z"
          />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="svgl-ig" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FD5" />
              <stop offset="50%" stopColor="#FF543E" />
              <stop offset="100%" stopColor="#C837AB" />
            </linearGradient>
          </defs>
          <rect width="20" height="20" x="2" y="2" rx="5.5" fill="url(#svgl-ig)" />
          <circle cx="12" cy="12" r="4.2" fill="none" stroke="#FFF" strokeWidth="1.9" />
          <circle cx="17.2" cy="6.8" r="1.1" fill="#FFF" />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#1877F2" />
          <path
            fill="#FFF"
            d="M15.3 12.8l.4-2.8h-2.7V8.2c0-.8.4-1.5 1.6-1.5h1.2V4.3s-1.1-.2-2.2-.2c-2.2 0-3.7 1.3-3.7 3.8V10H7.5v2.8h2.4v6.8c.5.1 1 .1 1.5.1s1 0 1.5-.1v-6.8h2.4z"
          />
        </svg>
      );
    case "snapchat":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="5" fill="#FFFC00" />
          <path
            fill="#000"
            d="M12 6.2c-2.3 0-3.8 1.5-3.8 3.9v1.5c-.4.2-.8.2-1 .2-.3 0-.5.2-.5.5 0 .4.5.7 1.2.9-.3.9-1.1 1.7-2.2 2-.3.1-.4.3-.4.5 0 .4.5.6 1.5.7.2.5.4.9.8.9.4 0 .9-.2 1.7-.2.9 0 1.5.5 2.7.5s1.8-.5 2.7-.5c.8 0 1.3.2 1.7.2.4 0 .6-.4.8-.9 1-.1 1.5-.3 1.5-.7 0-.2-.1-.4-.4-.5-1.1-.3-1.9-1.1-2.2-2 .7-.2 1.2-.5 1.2-.9 0-.3-.2-.5-.5-.5-.2 0-.6 0-1-.2v-1.5c0-2.4-1.5-3.9-3.8-3.9z"
          />
        </svg>
      );
    case "x_twitter":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
          />
        </svg>
      );
    case "reddit":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#FF4500" />
          <circle cx="9.2" cy="12.5" r="1.2" fill="#FFF" />
          <circle cx="14.8" cy="12.5" r="1.2" fill="#FFF" />
          <path
            fill="none"
            stroke="#FFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            d="M9 15.6c.9.7 2 .9 3 .9s2.1-.2 3-.9M12 8.5l1.2-3.2 2.8.7"
          />
          <circle cx="16.8" cy="6.2" r="1.1" fill="#FFF" />
        </svg>
      );
    case "telegram":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#26A5E4" />
          <path
            fill="#FFF"
            d="M17.2 7.4L5.8 11.8c-.8.3-.8.8-.1 1l2.9.9 6.7-4.2c.3-.2.6-.1.4.1l-5.4 4.9-.2 3c.3 0 .5-.1.7-.3l1.6-1.5 3.2 2.4c.6.3 1 .2 1.2-.5l2.1-9.9c.2-.9-.3-1.2-1.7-.3z"
          />
        </svg>
      );
    case "discord":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#5865F2"
            d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3c-.2.4-.4.9-.6 1.3a18.3 18.3 0 0 0-5.6 0C9 3.9 8.8 3.4 8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9-.2 13.5.2 18a19.9 19.9 0 0 0 6 3c.5-.7.9-1.4 1.3-2.1-.7-.3-1.4-.6-2-1 .2-.1.3-.3.5-.4a14.1 14.1 0 0 0 12 0l.5.4c-.6.4-1.3.7-2 1 .4.7.8 1.4 1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.7-3.5-13.6zM8.5 15.2c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4zm7 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4z"
          />
        </svg>
      );
    case "twitch":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path fill="#9146FF" d="M4.3 2L2 5.7v14.8h5.3V22h2.7l2.7-1.5h4L22 15.2V2H4.3zm15.4 12.2l-3.2 3.2h-5.3l-2.7 2.7v-2.7H4.8V4.3h14.9v9.9z" />
          <path fill="#9146FF" d="M15.4 7.3h2.1v5.3h-2.1zm-4.8 0h2.1v5.3h-2.1z" />
        </svg>
      );
    case "netflix":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="4" fill="#141414" />
          <path fill="#E50914" d="M7.5 5.5h2.7l3.6 9.3V5.5h2.7v13h-2.7l-3.6-9.3v9.3H7.5z" />
        </svg>
      );
    case "roblox":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path fill="currentColor" d="M5.6 2L2 18.4 18.4 22 22 5.6 5.6 2zm7.8 11.4l-3.2-.7.7-3.2 3.2.7-.7 3.2z" />
        </svg>
      );
    case "chatgpt_ai":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.2 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.08zM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5zm-9.66-4.13a4.47 4.47 0 0 1-.54-3.01l.14.09 4.78 2.75a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06l-4.84 2.79a4.5 4.5 0 0 1-6.13-1.64z"
          />
        </svg>
      );
    case "spotify":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#1DB954" />
          <path
            fill="none"
            stroke="#000"
            strokeWidth="1.6"
            strokeLinecap="round"
            d="M7.2 9.8c3.1-.9 6.7-.6 9.5 1.1M7.9 12.8c2.6-.7 5.6-.5 7.9.9M8.5 15.6c2-.5 4.4-.4 6.2.7"
          />
        </svg>
      );
    case "pinterest":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#E60023" />
          <path
            fill="#FFF"
            d="M12.2 6.2c-3.3 0-5 2.4-5 4.4 0 1.2.5 2.3 1.5 2.7.2.1.3 0 .4-.2l.2-.9c.1-.2 0-.3-.1-.4-.3-.4-.5-.9-.5-1.5 0-1.9 1.4-3.6 3.7-3.6 2 0 3.1 1.2 3.1 2.9 0 2.2-1 4-2.4 4-.8 0-1.4-.6-1.2-1.4.2-.9.7-1.9.7-2.6 0-.6-.3-1.1-1-1.1-.8 0-1.4.8-1.4 1.9 0 .7.2 1.2.2 1.2l-.9 3.9c-.2.9-.1 2.1 0 2.5.1.1.2.1.3 0 .1-.2 1-1.3 1.3-2.4l.4-1.5c.3.5 1.1.9 2 .9 2.6 0 4.4-2.4 4.4-5.5 0-2.4-2-4.7-5.7-4.7z"
          />
        </svg>
      );
    case "whatsapp_channels":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#25D366" />
          <path
            fill="#FFF"
            d="M16.6 14.3c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1-.2.2-.6.8-.7.9-.1.1-.3.2-.5.1-.2-.1-1-.4-1.9-1.2-.7-.6-1.2-1.4-1.3-1.6-.1-.2 0-.4.1-.5l.4-.4c.1-.1.2-.3.2-.4.1-.1 0-.3 0-.4 0-.1-.5-1.3-.7-1.8-.2-.4-.4-.4-.5-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.4c.1.2 1.6 2.5 4 3.5.6.2 1 .4 1.3.5.6.2 1.1.1 1.5.1.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1 0-.1-.2-.2-.4-.3z"
          />
        </svg>
      );
    case "chrome_browser":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#EA4335" />
          <path fill="#FBBC05" d="M12 12l5.2 9A10 10 0 0 0 22 12H12z" />
          <path fill="#34A853" d="M12 12H2a10 10 0 0 0 15.2 9L12 12z" />
          <circle cx="12" cy="12" r="4.5" fill="#FFF" />
          <circle cx="12" cy="12" r="3.4" fill="#4285F4" />
        </svg>
      );
    case "shein":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="5" fill="#111111" />
          <text x="12" y="16" textAnchor="middle" fill="#FFF" fontSize="12" fontWeight="700" fontFamily="sans-serif">S</text>
        </svg>
      );
    case "play_store":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path fill="#00D7FE" d="M3.6 2.3 13.4 12l-9.8 9.7c-.4-.2-.6-.7-.6-1.2V3.5c0-.5.2-1 .6-1.2z" />
          <path fill="#FFCE00" d="m16.8 8.6-3.4 3.4 3.4 3.4 3.8-2.2c1.1-.6 1.1-1.8 0-2.4l-3.8-2.2z" />
          <path fill="#00F076" d="M3.6 2.3c.3-.2.8-.2 1.3.1l11.9 6.2-3.4 3.4L3.6 2.3z" />
          <path fill="#FF3A44" d="M13.4 12l3.4 3.4-11.9 6.2c-.5.3-1 .3-1.3.1L13.4 12z" />
        </svg>
      );
    case "gambling_betting":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="18" height="18" x="3" y="3" rx="4" fill="#E11D48" />
          <circle cx="8.5" cy="8.5" r="1.5" fill="#FFF" />
          <circle cx="15.5" cy="8.5" r="1.5" fill="#FFF" />
          <circle cx="12" cy="12" r="1.5" fill="#FFF" />
          <circle cx="8.5" cy="15.5" r="1.5" fill="#FFF" />
          <circle cx="15.5" cy="15.5" r="1.5" fill="#FFF" />
        </svg>
      );
    case "news_portals":
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect width="20" height="16" x="2" y="4" rx="3" fill="#0EA5E9" />
          <path fill="#FFF" d="M5 8h8v2H5zm0 4h14v1.5H5zm0 3h10v1.5H5z" />
        </svg>
      );
  }
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Compass, X } from "lucide-react";

export interface SpotlightStep {
  /** CSS selector matching the real UI element to highlight, e.g. `[data-tour="add-device"]` */
  selector: string;
  titleHe: string;
  titleEn: string;
  bodyHe: string;
  bodyEn: string;
}

interface SpotlightTourProps {
  open: boolean;
  isHe: boolean;
  steps: SpotlightStep[];
  onClose: () => void;
}

interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 10;
const POPOVER_W = 340;
const POPOVER_H_EST = 210;

export function SpotlightTour({ open, isHe, steps, onClose }: SpotlightTourProps) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<HighlightRect | null>(null);
  const [vw, setVw] = useState(1280);
  const [vh, setVh] = useState(800);

  const activeStep = steps[index] ?? null;

  const measure = useCallback(() => {
    if (!open || !activeStep) return;
    setVw(window.innerWidth);
    setVh(window.innerHeight);
    const el = document.querySelector(activeStep.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({
      top: Math.max(8, r.top - PAD),
      left: Math.max(8, r.left - PAD),
      width: Math.min(window.innerWidth - 16, r.width + PAD * 2),
      height: Math.min(window.innerHeight - 16, r.height + PAD * 2),
    });
  }, [open, activeStep]);

  const handleClose = useCallback(() => {
    setIndex(0);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open || !activeStep) return;

    const el = document.querySelector(activeStep.selector);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 420);

    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("scroll", measure, { passive: true, capture: true });
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, index, activeStep, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
      if (e.key === "ArrowRight") {
        setIndex((i) => (isHe ? Math.max(0, i - 1) : Math.min(steps.length - 1, i + 1)));
      }
      if (e.key === "ArrowLeft") {
        setIndex((i) => (isHe ? Math.min(steps.length - 1, i + 1) : Math.max(0, i - 1)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isHe, steps.length, handleClose]);

  if (!open || !activeStep) return null;

  const isFirst = index === 0;
  const isLast = index === steps.length - 1;
  const dir = isHe ? "rtl" : "ltr";
  const NextArrow = isHe ? ArrowLeft : ArrowRight;

  // Smart tooltip placement: prefer below highlight, then above, then centered fallback
  let popTop = vh / 2 - POPOVER_H_EST / 2;
  let popLeft = vw / 2 - POPOVER_W / 2;
  if (rect) {
    const spaceBelow = vh - (rect.top + rect.height);
    const spaceAbove = rect.top;
    if (spaceBelow >= POPOVER_H_EST + 20) {
      popTop = rect.top + rect.height + 16;
    } else if (spaceAbove >= POPOVER_H_EST + 20) {
      popTop = Math.max(16, rect.top - POPOVER_H_EST - 16);
    } else {
      popTop = Math.max(16, Math.min(vh - POPOVER_H_EST - 16, rect.top + 16));
    }

    // Align horizontally with target, clamped strictly inside viewport
    const idealLeft = isHe
      ? rect.left + rect.width - POPOVER_W
      : rect.left;
    popLeft = Math.max(16, Math.min(vw - POPOVER_W - 16, idealLeft));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHe ? "סיור מודרך במערכת" : "Interactive Product Tour"}
      className="fixed inset-0 z-[100]"
    >
      {/* Dimmed Backdrop with crisp SVG Cutout Spotlight around the real element */}
      <svg
        className="pointer-events-auto fixed inset-0 h-full w-full"
        onClick={handleClose}
      >
        <defs>
          <mask id="shomer-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                x={rect.left}
                y={rect.top}
                width={rect.width}
                height={rect.height}
                rx="14"
                ry="14"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(3, 6, 9, 0.76)"
          mask="url(#shomer-spotlight-mask)"
        />
      </svg>

      {/* Luminous Emerald Spotlight Ring around highlighted UI element */}
      {rect && (
        <div
          className="pointer-events-none fixed rounded-[14px] transition-all duration-300"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            border: "2px solid var(--brand-plus)",
            boxShadow:
              "0 0 0 4px rgba(163, 230, 53, 0.20), 0 0 32px rgba(16, 185, 129, 0.45)",
          }}
        />
      )}

      {/* Floating Coachmark Popover right next to the highlighted element */}
      <div
        dir={dir}
        className="fixed z-[101] w-[340px] max-w-[calc(100vw-32px)] rounded-2xl border p-5 shadow-2xl transition-all duration-300"
        style={{
          top: popTop,
          left: popLeft,
          backgroundColor: "var(--bg-elev)",
          borderColor: "var(--border-strong)",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.55)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: "var(--brand)" }}>
            <Compass className="h-3.5 w-3.5" />
            <span>
              {isHe
                ? `שלב ${index + 1} מתוך ${steps.length}`
                : `Step ${index + 1} of ${steps.length}`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={isHe ? "סגור סיור" : "Close tour"}
            style={{ color: "var(--fg-dim)" }}
            className="rounded-full p-1 transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3
          style={{ color: "var(--fg)" }}
          className="mt-2.5 text-[16px] font-semibold tracking-tight"
        >
          {isHe ? activeStep.titleHe : activeStep.titleEn}
        </h3>
        <p
          style={{ color: "var(--fg-muted)" }}
          className="mt-1.5 text-[13.5px] leading-relaxed"
        >
          {isHe ? activeStep.bodyHe : activeStep.bodyEn}
        </p>

        {/* Progress dots + Navigation */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {steps.map((s, i) => (
              <span
                key={s.selector}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: i === index ? 18 : 6,
                  backgroundColor: i === index ? "var(--brand)" : "var(--border-strong)",
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                style={{ color: "var(--fg-muted)", borderColor: "var(--border)" }}
                className="rounded-full border px-3 py-1.5 text-[12px] font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                {isHe ? "הקודם" : "Back"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  handleClose();
                } else {
                  setIndex((i) => Math.min(steps.length - 1, i + 1));
                }
              }}
              style={{
                backgroundColor: "var(--inv-bg)",
                color: "var(--inv-fg)",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
            >
              <span>
                {isLast
                  ? isHe
                    ? "סיום!"
                    : "Got it!"
                  : isHe
                    ? "הבא"
                    : "Next"}
              </span>
              {!isLast && <NextArrow className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

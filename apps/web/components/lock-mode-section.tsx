"use client";

import React from "react";
import { KeyRound, Clock, Trash2 } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { Badge } from "./ui/badge";
import { SpotlightCard } from "./spotlight-card";

const LOCK_ICONS = [KeyRound, Clock, Trash2];

export function LockModeSection() {
  const { t } = useLocale();

  return (
    <section id="lock-mode" className="relative py-24 sm:py-32">
      <div className="section-hairline absolute top-0 inset-x-0 h-px" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">
            {t.lockMode.eyebrow}
          </p>
          <h2 className="text-chrome mt-3 text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
            {t.lockMode.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            {t.lockMode.subtitle}
          </p>
        </div>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {t.lockMode.modes.map((mode, idx) => {
            const Icon = LOCK_ICONS[idx] ?? KeyRound;
            return (
              <SpotlightCard
                key={mode.title}
                glowColor={
                  idx === 1
                    ? "rgba(249, 115, 22, 0.14)"
                    : "rgba(16, 185, 129, 0.14)"
                }
                className="flex flex-col justify-between p-6"
              >
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="mb-5 flex items-center justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-white">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <Badge variant={idx === 1 ? "accent" : "secondary"}>
                        {mode.badge}
                      </Badge>
                    </div>
                    <h3 className="text-lg font-bold text-white">
                      {mode.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                      {mode.desc}
                    </p>
                  </div>

                  <div
                    dir="ltr"
                    className="mt-6 rounded-xl border border-white/[0.08] bg-black/70 px-3.5 py-3 font-mono text-xs text-zinc-200"
                  >
                    <span className="text-emerald-400">$ </span>
                    {mode.command}
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

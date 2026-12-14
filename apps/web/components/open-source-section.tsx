"use client";

import React from "react";
import { Code2, Database, HeartHandshake } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { SpotlightCard } from "./spotlight-card";

const OS_ICONS = [Code2, Database, HeartHandshake];

export function OpenSourceSection() {
  const { t } = useLocale();

  return (
    <section id="open-source" className="relative overflow-hidden py-24 sm:py-32">
      <div className="section-hairline absolute top-0 inset-x-0 h-px" />
      <div className="pointer-events-none absolute top-0 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-emerald-500/12 blur-[120px]" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
            {t.openSource.eyebrow}
          </p>
          <h2 className="text-chrome mt-3 text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
            {t.openSource.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            {t.openSource.subtitle}
          </p>
        </div>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {t.openSource.cards.map((card, idx) => {
            const Icon = OS_ICONS[idx] ?? Code2;
            return (
              <SpotlightCard key={card.title} className="p-6">
                <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-lg font-bold text-white">{card.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                  {card.desc}
                </p>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

"use client";

import React from "react";
import { motion } from "framer-motion";
import { Shield, SearchCheck, Flame, EyeOff } from "lucide-react";
import { useLocale } from "@/lib/i18n/context";
import { AnimatedNetworkSvg } from "./animated-network-svg";
import { SpotlightCard } from "./spotlight-card";

const ICONS = [Shield, SearchCheck, Flame, EyeOff];
const TELEMETRY_TAGS = [
  "0.3ms • RUST",
  "SAFESEARCH VIP",
  "WFP / PF / NFT",
  "0 BYTES CLOUD",
];

export function HowItWorksSection() {
  const { t } = useLocale();

  return (
    <section id="how-it-works" className="relative py-24 sm:py-32">
      <div className="section-hairline absolute top-0 inset-x-0 h-px" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
            {t.howItWorks.eyebrow}
          </p>
          <h2 className="text-chrome mt-3 text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
            {t.howItWorks.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            {t.howItWorks.subtitle}
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.45 }}
          className="mt-14"
        >
          <AnimatedNetworkSvg />
        </motion.div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {t.howItWorks.layers.map((layer, index) => {
            const Icon = ICONS[index] ?? Shield;
            return (
              <SpotlightCard key={layer.title} className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <span
                    dir="ltr"
                    className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-400"
                  >
                    {TELEMETRY_TAGS[index]}
                  </span>
                </div>
                <h3 className="mt-5 text-base font-bold text-white">
                  {layer.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {layer.desc}
                </p>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

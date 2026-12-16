import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "שומר+ — הגנת תוכן וסינון אינטרנט חינמי",
    short_name: "שומר+",
    description:
      "הגנת תוכן וסינון אינטרנט חינמי בקוד פתוח לכל המכשירים בבית — אנדרואיד, ווינדוס, אייפון ומק.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#070A0D",
    theme_color: "#10B981",
    dir: "rtl",
    lang: "he",
    categories: ["utilities", "security", "lifestyle"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "שומר+ | Shomer+ — סינון אינטרנט חינם וקוד פתוח",
    short_name: "שומר+",
    description:
      "סינון אינטרנט חינם, קוד פתוח ומקומי על המכשיר לאנדרואיד, ווינדוס, אייפון ומק. חסימת אפליקציות, ערוצי וואטסאפ ותמונות גוגל.",
    start_url: "/",
    display: "standalone",
    dir: "rtl",
    lang: "he",
    background_color: "#ffffff",
    theme_color: "#059669",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}

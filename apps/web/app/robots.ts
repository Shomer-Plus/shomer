import type { MetadataRoute } from "next";
import { getSiteBaseUrl } from "@/lib/domain/seo";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteBaseUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/blocked",
          "/dashboard/analytics",
          "/dashboard/apps",
          "/dashboard/lock",
          "/dashboard/schedules",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}

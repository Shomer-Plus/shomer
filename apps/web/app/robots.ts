import type { MetadataRoute } from "next";
import { getSiteBaseUrl } from "@/lib/domain/seo";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteBaseUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/blocked"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

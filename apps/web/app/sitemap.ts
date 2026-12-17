import type { MetadataRoute } from "next";
import { PUBLIC_SITEMAP_ROUTES, getSiteBaseUrl } from "@/lib/domain/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteBaseUrl();
  const lastModified = new Date();

  return PUBLIC_SITEMAP_ROUTES.map((route) => {
    const url = route.path === "/" ? `${baseUrl}/` : `${baseUrl}${route.path}`;
    return {
      url,
      lastModified,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
      alternates: {
        languages: {
          "he-IL": `${url}?lang=he`,
          "en-US": `${url}?lang=en`,
        },
      },
    };
  });
}

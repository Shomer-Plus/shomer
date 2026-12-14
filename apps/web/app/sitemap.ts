import type { MetadataRoute } from "next";

function getBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shomer.app").replace(
    /\/+$/,
    ""
  );
}

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getBaseUrl();

  return [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}

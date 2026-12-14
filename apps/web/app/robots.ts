import type { MetadataRoute } from "next";

function getBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shomer.app").replace(
    /\/+$/,
    ""
  );
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/dashboard"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

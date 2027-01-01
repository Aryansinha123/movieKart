import { SITE_URL } from "@/lib/seo.config";
import { PRIVATE_SEO_PATHS } from "@/lib/seo-privacy.mjs";

export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_SEO_PATHS.flatMap((path) => [`${path}$`, `${path}/`, `${path}?`]),
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

import HomeClient from "@/components/home/HomeClient";
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo.config";

const title = `${SITE_NAME} – Discover Movies & TV Shows, Track Your Watchlist`;
const description = "MovieKart helps you discover movies and TV shows, explore cast, trailers, seasons and episodes, find recommendations, and track your personal watchlist.";

export const metadata = {
  title: { absolute: title },
  description,
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: { type: "website", title, description, url: SITE_URL, siteName: SITE_NAME, images: [DEFAULT_OG_IMAGE] },
  twitter: { card: "summary_large_image", title, description, images: [DEFAULT_OG_IMAGE] },
};

export default function HomePage() {
  return <HomeClient />;
}

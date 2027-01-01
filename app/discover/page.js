import Link from "next/link";
import { cache } from "react";
import { loadSeoCatalog } from "@/lib/movie-seo.mjs";
import { SITE_URL } from "@/lib/seo.config";

export const revalidate = 3600;

const getCatalog = cache(() => process.env.TMDB_API_KEY ? loadSeoCatalog() : []);

export async function generateMetadata() {
  const catalog = await getCatalog();
  return {
    title: "Browse Movies & TV Shows",
    description: "Explore popular, trending and all-time favorite movies and television series. Discover title details, seasons, cast, trailers and reviews on MovieKart.",
    alternates: { canonical: `${SITE_URL}/discover` },
    openGraph: { title: "Browse Movies & TV Shows | MovieKart", url: `${SITE_URL}/discover` },
    ...(catalog.length ? {} : { robots: { index: false, follow: true } }),
  };
}

function TitleSection({ items, title, id }) {
  if (!items.length) return null;
  return (
    <section id={id} className="mt-10 scroll-mt-24" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="text-2xl font-bold text-white mb-5">{title}</h2>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((item) => (
          <li key={item.id}>
            <Link href={item.href} prefetch={false} className="block rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 hover:border-red-500/60 hover:text-red-300 transition-colors">
              <span className="font-medium">{item.title}</span>
              {item.year && <span className="text-zinc-400 text-sm ml-2">({item.year})</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function DiscoverPage() {
  const catalog = await getCatalog();
  return (
    <main className="min-h-screen bg-black text-white mx-auto max-w-7xl px-6 py-12">
      <h1 className="text-3xl md:text-5xl font-black">Discover Movies &amp; TV Shows</h1>
      <p className="mt-4 text-zinc-400 max-w-3xl">Browse trending titles and enduring favorites, then explore their cast, trailers and reviews. For TV shows, see seasons and episodes. Use MovieKart to keep track of everything you watch.</p>
      <nav aria-label="Catalog sections" className="mt-6 flex flex-wrap gap-3 text-sm">
        {catalog.some((item) => item.mediaType === "movie") && <Link href="#movies" className="rounded-lg border border-zinc-700 px-4 py-2 hover:text-red-400">Movies</Link>}
        {catalog.some((item) => item.mediaType === "tv") && <Link href="#tv" className="rounded-lg border border-zinc-700 px-4 py-2 hover:text-red-400">TV Shows</Link>}
        <Link href="/collections" className="rounded-lg border border-zinc-700 px-4 py-2 hover:text-red-400">Collections</Link>
      </nav>
      <TitleSection items={catalog.filter((item) => item.mediaType === "movie")} title="Movies" id="movies" />
      <TitleSection items={catalog.filter((item) => item.mediaType === "tv")} title="TV Shows" id="tv" />
      {catalog.length === 0 && <p className="mt-10 text-zinc-400">Title discovery is temporarily unavailable. <Link href="/" className="underline hover:text-white">Return to MovieKart</Link>.</p>}
    </main>
  );
}

import { execSync } from "child_process";
import Link from "next/link";

export default function Footer() {
  let lastUpdated = "";
  try {
    lastUpdated = execSync('git log -1 --format="%cd"').toString().trim();
  } catch (err) {
    lastUpdated = new Date().toLocaleDateString("en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  return (
    <footer className="mt-auto border-t border-indigo-500/20 bg-gradient-to-r from-[#09090f] via-[#111328] to-[#09090f] py-5 px-6">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-col items-center md:items-start">
          <Link href="/" className="text-xl font-black text-red-500 tracking-tighter">
            MovieKart
          </Link>
          <p className="text-zinc-500 text-xs mt-2 font-medium">
            Next-gen cinematic discovery engine.
          </p>
          <Link href="/discover" prefetch={false} className="mt-2 text-xs text-zinc-400 hover:text-red-400 transition-colors">
            Browse Movies &amp; TV Shows
          </Link>
        </div>

        <div className="text-zinc-600 text-[11px] font-medium tracking-widest uppercase text-center md:text-right">
          <p>© 2026 MovieKart. All rights reserved.</p>
          <p className="mt-1">
            Made with <span className="text-red-500">♥</span> by{" "}
            <span className="text-zinc-400">Aryan Sinha</span>
          </p>
          {lastUpdated && (
            <p className="mt-2 text-zinc-500 text-[10px] lowercase normal-case tracking-normal">
              Last updated: {lastUpdated}
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}

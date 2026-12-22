"use client";

import Image from "next/image";

/** Preserve the entire image, including portrait posters inside wide cards. */
export default function CollectionArtwork({ src, alt, sizes, priority = false, onError }) {
  if (!src) return null;
  return (
    <div className="absolute inset-0 overflow-hidden bg-zinc-950">
      <Image
        src={src}
        alt=""
        aria-hidden="true"
        fill
        sizes={sizes}
        className="object-cover scale-110 blur-xl opacity-35 pointer-events-none"
      />
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className="object-contain object-center"
        onError={onError}
      />
    </div>
  );
}

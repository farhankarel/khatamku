import Image from "next/image";

/**
 * Oversized cropped brand supergraphic (خاتم) under the landing hero.
 * Positioned like the approved landing reference: the artwork is ~1.93x the column width and
 * shifted left by ~35% of the column, so letter tails bleed off the edges. Everything is in
 * percentages of the column width, so it scales with the (fixed-width) mobile column.
 * Decorative only: hidden from assistive tech.
 */
export function Motif({ className = "" }: { className?: string }) {
  return (
    // Container height = 4.5 x column width (artwork 3.6x + the empty breathing space before the footer).
    <div aria-hidden="true" className={`relative w-full overflow-hidden ${className}`} style={{ aspectRatio: "1 / 4.5" }}>
      <Image
        src="/brand/supergraphic.webp"
        alt=""
        width={1075}
        height={2000}
        sizes="(min-width: 480px) 926px, 193vw"
        priority={false}
        className="pointer-events-none absolute max-w-none select-none"
        style={{ left: "-35%", top: "2%", width: "193%", height: "auto" }}
      />
    </div>
  );
}

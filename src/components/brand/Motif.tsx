/** Decorative oversized cropped Arabic motif (خاتم). Purely visual, hidden from assistive tech.
 *  Rendered in a rounded Arabic display face because the supplied logo raster is too small to scale. */
export function Motif({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`relative overflow-hidden ${className}`}>
      <div className="motif-glyph absolute -left-[4%] top-[-2%]" style={{ fontSize: "min(88vw, 26rem)" }}>
        خ
      </div>
      <div className="motif-glyph absolute -right-[6%] top-[31%]" style={{ fontSize: "min(88vw, 26rem)" }}>
        ت
      </div>
      <div className="motif-glyph absolute -left-[6%] top-[62%]" style={{ fontSize: "min(88vw, 26rem)" }}>
        م
      </div>
    </div>
  );
}

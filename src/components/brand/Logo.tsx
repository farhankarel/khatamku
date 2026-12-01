import Image from "next/image";
import Link from "next/link";

export function Logo({ width = 112, className = "", home = false }: { width?: number; className?: string; home?: boolean }) {
  const img = (
    <Image src="/brand/logo.png" alt={home ? "" : "Khatamku"} width={width} height={Math.round((width * 150) / 192)} priority className={className} />
  );
  if (!home) return img;
  // Clickable logo: always a way back to the homepage.
  return (
    <Link href="/" aria-label="Khatamku, ke beranda" className="press inline-block rounded-xl p-1.5 hover:bg-white/5 active:bg-white/10">
      {img}
    </Link>
  );
}

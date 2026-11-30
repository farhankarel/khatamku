import Image from "next/image";

export function Logo({ width = 112, className = "" }: { width?: number; className?: string }) {
  return (
    <Image
      src="/brand/logo.png"
      alt="Khatamku"
      width={width}
      height={Math.round((width * 150) / 192)}
      priority
      className={className}
    />
  );
}

import Image from "next/image";

/**
 * Decorative full-cover background as an <img> instead of a CSS background:
 * off-screen ones load lazily and every one gets a size that fits the screen.
 * The wrapper keeps its class, so its overlay (::after), filter and motion stay.
 */
export function CoverBg({
  className,
  src,
  sizes = "100vw",
  priority = false,
}: {
  className: string;
  src: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <div className={className}>
      <Image src={src} alt="" fill sizes={sizes} priority={priority} />
    </div>
  );
}

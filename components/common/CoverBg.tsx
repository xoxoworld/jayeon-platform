import Image from "next/image";
import { AfterLoad } from "@/components/common/AfterLoad";

/**
 * Decorative full-cover background as an <img> instead of a CSS background:
 * off-screen ones load lazily and every one gets a size that fits the screen.
 * The wrapper keeps its class, so its overlay (::after), filter and motion stay.
 * `defer` adds the image only after the page has loaded (not-yet-visible slides, lower sections).
 */
export function CoverBg({
  className,
  src,
  sizes = "100vw",
  priority = false,
  defer = false,
}: {
  className: string;
  src: string;
  sizes?: string;
  priority?: boolean;
  defer?: boolean;
}) {
  const image = <Image src={src} alt="" fill sizes={sizes} priority={priority} />;
  return <div className={className}>{defer ? <AfterLoad>{image}</AfterLoad> : image}</div>;
}

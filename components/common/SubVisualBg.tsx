import Image from "next/image";

/**
 * Sub-page hero background. An <img> (not a CSS background) so the browser
 * finds it in the HTML and can load it first — it is the page's LCP element.
 */
export function SubVisualBg({ src }: { src: string }) {
  return (
    <div className="sub-visual__bg">
      <Image src={src} alt="" fill priority sizes="100vw" />
    </div>
  );
}

import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { MotionProvider } from "@/components/motion/MotionProvider";

/** Public site chrome. The admin area (/admin) has its own layout. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <MotionProvider>
      <Header />
      {children}
      <Footer />
    </MotionProvider>
  );
}

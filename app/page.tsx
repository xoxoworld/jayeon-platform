import { SITE } from "@/lib/site";

// Placeholder until Task 6 ports the main page.
export default function Home() {
  return (
    <main id="container">
      <section className="inner" style={{ padding: "200px 40px" }}>
        <h2 data-reveal>{SITE.name}</h2>
      </section>
    </main>
  );
}

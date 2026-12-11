import { PARTNERS } from "@/lib/content/trust";
import { DemoBadge } from "./DemoBadge";

/** Made-up partner names scrolling sideways (text only, no logos). Demo data. */
export function PartnerStrip() {
  return (
    <section className="partner-strip" data-demo aria-labelledby="partner-strip-tit">
      <div className="inner">
        <h3 className="partner-strip__tit" id="partner-strip-tit">
          함께하는 협력사 <DemoBadge />
        </h3>
      </div>
      <div className="partner-strip__track">
        {[0, 1].map((copy) => (
          <ul key={copy} className="partner-strip__list" aria-hidden={copy === 1 ? true : undefined}>
            {PARTNERS.map((p) => (
              <li key={p.name}>{p.name}</li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}

import { PARTNERS } from "@/lib/content/trust";
import { DemoBadge } from "./DemoBadge";
import { PartnerMarquee } from "./PartnerMarquee";

/** Made-up partner names scrolling sideways (text only, no logos). Demo data. */
export function PartnerStrip() {
  return (
    <section className="partner-strip" data-demo aria-labelledby="partner-strip-tit">
      <div className="inner">
        <h3 className="partner-strip__tit" id="partner-strip-tit">
          함께하는 협력사 <DemoBadge />
        </h3>
      </div>
      <PartnerMarquee names={PARTNERS.map((p) => p.name)} />
    </section>
  );
}

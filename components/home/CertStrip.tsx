import { CERTIFICATIONS } from "@/lib/content/trust";
import { DemoBadge } from "./DemoBadge";

/** Licence and certification badges under the quick CTA. Demo data. */
export function CertStrip() {
  return (
    <section className="cert-strip" data-demo aria-labelledby="cert-strip-tit">
      <div className="inner cert-strip__inner">
        <h3 className="cert-strip__tit" id="cert-strip-tit">
          면허 · 인증 <DemoBadge />
        </h3>
        <ul className="cert-strip__list">
          {CERTIFICATIONS.map((c) => (
            <li key={c.number} className="cert-strip__item">
              <strong>{c.name}</strong>
              <span>{c.number}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

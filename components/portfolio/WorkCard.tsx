import Image from "next/image";
import Link from "next/link";
import type { Work } from "@/lib/data/types";
import { STATUS_LABEL, workTitle } from "@/lib/portfolio/format";

export function WorkCard({ work }: { work: Work }) {
  const year = work.completedOn?.slice(0, 4);
  const meta = [work.region?.name, year].filter(Boolean).join(" · ");
  return (
    <Link href={`/portfolio/${work.id}`} className="work__card">
      <div className="work__img">
        <Image
          src={work.images[0]?.thumbUrl ?? work.coverUrl}
          alt={`${work.categoryLabel} 시공 사진`}
          fill
          sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
        />
        {work.status === "in_progress" && <span className="work__badge">{STATUS_LABEL.in_progress}</span>}
      </div>
      <span className="work__cate">{work.categoryLabel}</span>
      <span className="work__tit">{workTitle(work)}</span>
      {meta && <span className="work__meta">{meta}</span>}
    </Link>
  );
}

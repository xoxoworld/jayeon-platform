import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkDetail } from "@/components/portfolio/WorkDetail";
import { getWorks } from "@/lib/data";
import { neighbors, workTitle } from "@/lib/portfolio/format";

const ID = /^[1-9]\d{0,9}$/;

/** Public works are prerendered; an id published later renders on demand. */
export async function generateStaticParams() {
  const works = await getWorks();
  // Cache Components rejects an empty list (e.g. the database was unreachable at build time); "0" always 404s.
  return works.length > 0 ? works.map((w) => ({ id: String(w.id) })) : [{ id: "0" }];
}

async function findWork(rawId: string) {
  if (!ID.test(rawId)) return null;
  const works = await getWorks();
  const work = works.find((w) => w.id === Number(rawId));
  return work ? { work, works } : null;
}

export async function generateMetadata({ params }: PageProps<"/portfolio/[id]">): Promise<Metadata> {
  const found = await findWork((await params).id);
  if (!found) return {};
  const { work } = found;
  const description = work.summary ?? `${work.categoryLabel} 시공 사례`;
  return {
    title: workTitle(work),
    description,
    openGraph: { title: workTitle(work), description, images: [work.coverUrl] },
  };
}

export default async function Page({ params }: PageProps<"/portfolio/[id]">) {
  const found = await findWork((await params).id);
  if (!found) notFound();
  const { prev, next } = neighbors(found.works, found.work.id);
  return (
    <main id="container">
      <WorkDetail work={found.work} prev={prev} next={next} />
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { getCategories, getRegions } from "@/lib/data";
import { getAdminWork } from "@/lib/admin/works";
import { WorkForm } from "@/components/admin/WorkForm";
import { WorkPhotos } from "@/components/admin/WorkPhotos";
import { DeleteWorkButton } from "@/components/admin/DeleteWorkButton";
import { updateWork } from "../actions";

export const maxDuration = 60; // uploads are processed one photo at a time and can take a while
export const metadata: Metadata = { title: "실적 상세" };

export default async function WorkDetailPage(props: PageProps<"/admin/works/[id]">) {
  await connection();
  const { supabase, profile } = await requireAdmin();
  const { id: rawId } = await props.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [work, categories, regions] = await Promise.all([
    getAdminWork(supabase, id),
    getCategories(),
    getRegions(),
  ]);
  if (!work) notFound();
  const photosLocked = profile.role === "demo" && !work.isDemo;

  return (
    <>
      <p className="admin-back">
        <Link href="/admin/works">← 시공실적</Link>
      </p>
      <h1 className="admin-title">{work.title ?? "(제목 없음)"}</h1>
      {profile.role === "demo" && (
        <p className="admin-note" role="note">
          데모 계정의 실적과 사진은 공개 사이트에 나가지 않고 매일 03:00(KST)에 지워집니다.
        </p>
      )}
      <WorkForm categories={categories} regions={regions} work={work} action={updateWork.bind(null, id)} />
      <section className="admin-panel" aria-labelledby="photos-title">
        <h2 id="photos-title" className="admin-panel__title">
          사진
        </h2>
        {photosLocked && (
          <p className="admin-note" role="note">
            데모 계정은 직접 만든 실적에만 사진을 올릴 수 있습니다.
          </p>
        )}
        <WorkPhotos workId={id} images={work.images} disabled={photosLocked} />
      </section>
      <DeleteWorkButton id={id} />
    </>
  );
}

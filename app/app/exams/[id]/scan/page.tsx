import Link from "next/link";
import { redirect } from "next/navigation";
import { RollPicker } from "@/components/app/roll-picker";
import { PageHead } from "@/components/ui";
import { getT, or404, requireSpace } from "@/lib/server";
import { getExam, getRegister } from "@/lib/service";
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ roll?: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const { id } = await params;
  const e = await or404(getExam(u.p, id));
  if (!e.can.edit) redirect(`/app/exams/${id}`);
  const head = <PageHead title={t("Whose paper is next?", "अगली कॉपी किसकी है?")} sub={`${e.title}, ${e.class_name}, ${t(`Set ${e.set_label}`, `सेट ${e.set_label}`)}`} back={{ href: `/app/exams/${id}`, label: e.title }} />;
  if (!e.published_version) return <>{head}<p className="mb-4">{t("Publish the marking scheme before scanning.", "स्कैन करने से पहले अंक योजना प्रकाशित करें।")}</p><Link className="btn btn-primary" href={`/app/exams/${id}/setup`}>{t("Open the scheme", "योजना खोलें")}</Link></>;
  const { roll } = await searchParams;
  const { rows } = await getRegister(u.p, id);
  return <>{head}<RollPicker key={roll ?? rows.find((r) => r.status === "unscanned")?.roll} examId={id} rows={rows} preset={roll} /></>;
}

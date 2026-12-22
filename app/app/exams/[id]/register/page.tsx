import Link from "next/link";
import { RegisterSummary, RegisterTable } from "@/components/app/register";
import { PageHead } from "@/components/ui";
import { getT, or404, requireSpace } from "@/lib/server";
import { getExam, getRegister } from "@/lib/service";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const { id } = await params;
  const [data, e] = await or404(Promise.all([getRegister(u.p, id), getExam(u.p, id)]));
  const any = data.counts.approved > 0;
  return <><PageHead title={t("Marks register", "अंक रजिस्टर")} sub={`${data.exam.title}, ${data.exam.class_name}`} back={{ href: `/app/exams/${id}`, label: data.exam.title }} />
    <RegisterSummary data={data} />
    {any ? <div className="mb-6 flex flex-wrap gap-3"><a className="btn btn-primary" href={`/api/exams/${id}/exports?format=xlsx`}>{t("Excel, approved only", "Excel, केवल स्वीकृत")}</a><a className="btn btn-line" href={`/api/exams/${id}/exports?format=csv`}>CSV</a><Link className="btn btn-line" href={`/app/exams/${id}/register/print`}>{t("Print or PDF", "प्रिंट या PDF")}</Link></div>
      : <p className="mb-6 text-soft">{t("Exports appear once a paper is approved.", "कोई कॉपी स्वीकृत होने पर फ़ाइल निकाल सकेंगे।")}</p>}
    <RegisterTable data={data} scan={e.can.edit} /></>;
}

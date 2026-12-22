import { redirect } from "next/navigation";
import { ReviewDesk } from "@/components/app/review-desk";
import { or404, requireSpace } from "@/lib/server";
import { getAttempt } from "@/lib/service";
export default async function Page({ params, searchParams }: { params: Promise<{ id: string; question: string }>; searchParams: Promise<{ by?: string }> }) {
  const u = await requireSpace();
  const { id, question } = await params;
  const across = (await searchParams).by === "question";
  const a = await or404(getAttempt(u.p, id));
  if (!a.can.mark || a.status !== "review" || !a.pages.length) redirect(`/app/scripts/${id}`);
  const q = a.scheme.questions.find((x) => x.id === decodeURIComponent(question)) ?? a.scheme.questions[0];
  return <ReviewDesk key={`${a.id}${across}`} a={a} start={q.id} across={across} />;
}

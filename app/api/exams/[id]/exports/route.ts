import { spaceRoute } from "@/lib/http";
import { fileName, table, toCsv, toXlsx } from "@/lib/export";
import { getRegister } from "@/lib/service";
export const GET = spaceRoute<{ id: string }>(async ({ req, p, params }) => {
  const xlsx = new URL(req.url).searchParams.get("format") === "xlsx";
  const r = await getRegister(p, params.id);
  const rows = table(r);
  return new Response(xlsx ? (toXlsx(rows) as BodyInit) : toCsv(rows), {
    headers: {
      "Content-Type": xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="marks.${xlsx ? "xlsx" : "csv"}"; filename*=UTF-8''${encodeURIComponent(fileName(r, xlsx ? "xlsx" : "csv"))}`,
      "Cache-Control": "no-store",
    },
  });
});

import { eventsPerPage } from "@oasis/shared";
import { prisma } from "@oasis/database";

export async function hostedPage(scope: { guildId: string; hostId: string }, published: boolean,
  requested: number, focusId?: number, db = prisma) {
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const focus = Number.isSafeInteger(focusId) ? focusId! : 0;
  // Rank before paging so a newly published or duplicated event can open on its own page.
  const rows = await db.$queryRaw<{ id: number; total: bigint; pageNo: bigint }[]>`
    WITH scoped AS (
      SELECT id, CASE WHEN published THEN publishedAt ELSE createdAt END AS listedAt
      FROM Event WHERE guildId = ${scope.guildId} AND hostId = ${scope.hostId} AND published = ${published}
    ), numbered AS (
      SELECT id, ROW_NUMBER() OVER (ORDER BY listedAt DESC, id DESC) AS pos
      FROM scoped
    ), pages AS (
      SELECT id, pos, (pos - 1) DIV ${eventsPerPage} + 1 AS pageNo FROM numbered
    ), target AS (
      SELECT COUNT(*) AS total, COALESCE(MAX(CASE WHEN id = ${focus} THEN pageNo END),
        LEAST(MAX(pageNo), ${page})) AS wanted FROM pages
    )
    SELECT id, total, pageNo FROM pages JOIN target ON pageNo = wanted ORDER BY pos
  `;
  return { page: Number(rows[0]?.pageNo ?? 1), total: Number(rows[0]?.total ?? 0), ids: rows.map(r => r.id) };
}

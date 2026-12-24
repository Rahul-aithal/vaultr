import { db } from "@/db/drizzle";
import { file } from "@/db/schema";
import { eq } from "drizzle-orm";
import { validate as isUuid } from "uuid";

/** Share URLs use the file id; older ones use the `link` value, so accept both. */
export async function findSharedFile(idOrLink: string) {
  const [record] = await db
    .select()
    .from(file)
    .where(isUuid(idOrLink) ? eq(file.id, idOrLink) : eq(file.link, idOrLink));
  return record;
}

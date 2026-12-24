import { db } from "@/db/drizzle";
import { download, file } from "@/db/schema";
import { auth } from "@/lib/auth";
import { findSharedFile } from "@/lib/files";
import { createDownloadUrl } from "@/lib/storage";
import { and, eq, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const record = await findSharedFile(id);

  if (!record) {
    return new Response("File not found", { status: 404 });
  }

  if (!record.enabled) {
    return new Response("Link is disabled", { status: 403 });
  }

  if (new Date() > record.expiresAt) {
    return new Response("Link has expired", { status: 410 });
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!record.allowUnkonwn && !session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  // The browser fetches the file straight from storage with this short-lived URL
  const url = await createDownloadUrl(record.link, record.name);

  // Check and count in one statement so simultaneous requests can't pass the limit
  const claimed = await db
    .update(file)
    .set({ downloads: sql`${file.downloads} + 1` })
    .where(and(eq(file.id, record.id), lt(file.downloads, file.maxDownloads)))
    .returning({ id: file.id });

  if (claimed.length === 0) {
    return new Response("Max downloads reached", { status: 403 });
  }

  if (!record.allowUnkonwn && session?.user) {
    await db.insert(download).values({
      fileId: record.id,
      userId: session.user.id,
      status: "success",
    });
  }

  return new Response(null, {
    status: 302,
    headers: { Location: url, "Cache-Control": "no-store" },
  });
}

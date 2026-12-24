"use server";

import { db } from "@/db/drizzle";
import { file } from "@/db/schema";
import { auth } from "@/lib/auth";
import { createUploadUrl, deleteBlob, getBlobSize } from "@/lib/storage";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/lib/upload-limits";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { validate as isUuid, v4 as uuidv4 } from "uuid";

export type CompleteUploadInput = {
  link: string;
  name: string;
  enabled: boolean;
  allowUnknown: boolean;
  maxDownloads: number;
  /** ISO timestamp, converted in the browser so it keeps the user's timezone. */
  expiresAt: string;
};

const TOO_LARGE = `File is larger than ${MAX_UPLOAD_MB} MB`;
const ALREADY_SAVED = "This upload was already saved";

async function requireUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/login");
  return session.user;
}

async function findByLink(link: string) {
  const [row] = await db.select({ id: file.id }).from(file).where(eq(file.link, link));
  return row;
}

/** Step 1: give the browser a short-lived URL to send the file straight to storage. */
export async function startUpload(
  size: number,
): Promise<{ link: string; uploadUrl: string } | { error: string }> {
  await requireUser();

  if (!(size <= MAX_UPLOAD_BYTES)) return { error: TOO_LARGE };

  const link = uuidv4();
  return { link, uploadUrl: await createUploadUrl(link) };
}

/** Step 2: check what was really uploaded, then save the file record. */
export async function completeUpload(input: CompleteUploadInput): Promise<{ error: string }> {
  const user = await requireUser();

  const { link, name } = input;
  const expiresAt = new Date(input.expiresAt);
  if (typeof link !== "string" || !isUuid(link)) return { error: "Invalid upload" };
  if (typeof name !== "string" || !name.trim()) return { error: "Missing file name" };
  if (Number.isNaN(expiresAt.getTime())) return { error: "Invalid expiry date" };
  // Already saved: stop here so the cleanup below can never delete a live file.
  if (await findByLink(link)) return { error: ALREADY_SAVED };

  // The signed URL can't enforce a size, so check the stored blob.
  const size = await getBlobSize(link);
  if (size === null) return { error: "The file didn't finish uploading" };
  if (size > MAX_UPLOAD_BYTES) {
    await deleteBlob(link);
    return { error: TOO_LARGE };
  }

  const [inserted] = await db
    .insert(file)
    .values({
      // One generated id for both, so share links and blobs match up
      id: link,
      name,
      link,
      enabled: input.enabled === true,
      allowUnkonwn: input.allowUnknown === true,
      maxDownloads: Number(input.maxDownloads) || 10,
      expiresAt,
      createdBy: user.id,
    })
    .onConflictDoNothing()
    .returning({ id: file.id });

  if (!inserted) return { error: ALREADY_SAVED };

  redirect(`/dashboard/upload/success?id=${inserted.id}`);
}

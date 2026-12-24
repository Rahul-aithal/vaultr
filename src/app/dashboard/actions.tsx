"use server";

import { db } from "@/db/drizzle";
import { file } from "@/db/schema";
import { auth } from "@/lib/auth";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

export type EditFileInput = {
  link: string;
  name: string;
  maxDownloads: number;
  expiresAt: string;
  enabled: boolean;
  allowUnkonwn: boolean;
};

export async function updateFile(link: string, data: EditFileInput) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) throw new Error("Not authenticated");

  const expiresAt = new Date(data.expiresAt);
  if (!data.name.trim() || Number.isNaN(expiresAt.getTime()) || !(data.maxDownloads >= 1)) {
    throw new Error("Invalid file settings");
  }

  const updated = await db
    .update(file)
    .set({
      name: data.name,
      maxDownloads: data.maxDownloads,
      expiresAt,
      enabled: data.enabled,
      allowUnkonwn: data.allowUnkonwn,
    })
    .where(and(eq(file.link, link), eq(file.createdBy, session.user.id)))
    .returning({ id: file.id });

  if (updated.length === 0) throw new Error("File not found");

  revalidatePath("/dashboard");
}
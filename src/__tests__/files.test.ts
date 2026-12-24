import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const { state } = vi.hoisted(() => ({
  state: { where: undefined as unknown, rows: [] as unknown[] },
}));

vi.mock("@/db/drizzle", () => {
  const where = (condition: unknown) => {
    state.where = condition;
    return Object.assign(Promise.resolve(state.rows), {
      returning: () => Promise.resolve(state.rows),
    });
  };
  return {
    db: {
      select: () => ({ from: () => ({ where }) }),
      update: () => ({ set: () => ({ where }) }),
    },
  };
});
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => ({ user: { id: "user-1" } }) } },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updateFile } from "@/app/dashboard/actions";
import { findSharedFile } from "@/lib/files";

const query = () => new PgDialect().sqlToQuery(state.where as SQL);
const id = "9e89d0fb-1767-460b-920d-94ff51c5e451";
const data = {
  link: "a-link",
  name: "a",
  maxDownloads: 1,
  expiresAt: "2030-01-01T00:00",
  enabled: true,
  allowUnkonwn: true,
};

beforeEach(() => {
  state.where = undefined;
  state.rows = [];
});

describe("findSharedFile", () => {
  it("looks up a uuid by file id", async () => {
    await findSharedFile(id);
    expect(query().sql).toContain('"file"."id" =');
    expect(query().params).toEqual([id]);
  });

  it("looks up an older name-uuid value by link", async () => {
    await findSharedFile(`report.pdf-${id}`);
    expect(query().sql).toContain('"file"."link" =');
  });
});

describe("updateFile", () => {
  it("only matches files created by the signed-in user", async () => {
    state.rows = [{ id }];
    await updateFile("a-link", data);
    expect(query().sql).toContain('"file"."created_by" =');
    expect(query().params).toEqual(["a-link", "user-1"]);
  });

  it("rejects when no owned file matches", async () => {
    await expect(updateFile("a-link", data)).rejects.toThrow("File not found");
  });
});

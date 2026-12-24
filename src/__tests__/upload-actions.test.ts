import { beforeEach, describe, expect, it, vi } from "vitest";
import { validate as isUuid } from "uuid";

const mocks = vi.hoisted(() => ({
  existing: [] as unknown[],
  inserted: [] as unknown[],
  values: vi.fn(),
  getBlobSize: vi.fn(),
  deleteBlob: vi.fn(),
}));

vi.mock("@/db/drizzle", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => mocks.existing }) }),
    insert: () => ({
      values: (row: unknown) => {
        mocks.values(row);
        return { onConflictDoNothing: () => ({ returning: async () => mocks.inserted }) };
      },
    }),
  },
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => ({ user: { id: "user-1" } }) } },
}));
vi.mock("@/lib/storage", () => ({
  createUploadUrl: async (link: string) => `https://storage.test/${link}`,
  getBlobSize: mocks.getBlobSize,
  deleteBlob: mocks.deleteBlob,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

import { completeUpload, startUpload } from "@/app/dashboard/upload/actions";

const link = "9e89d0fb-1767-460b-920d-94ff51c5e451";
const input = {
  link,
  name: "My résumé (final).pdf",
  enabled: true,
  allowUnknown: true,
  maxDownloads: 3,
  expiresAt: "2030-01-01T00:00:00.000Z",
};

beforeEach(() => {
  mocks.existing = [];
  mocks.inserted = [{ id: link }];
  mocks.values.mockReset();
  mocks.deleteBlob.mockReset();
  mocks.getBlobSize.mockReset().mockResolvedValue(10);
});

describe("upload actions", () => {
  it("stores files under a generated id", async () => {
    const result = await startUpload(10);
    expect("link" in result && isUuid(result.link)).toBe(true);
  });

  it("rejects files over the limit before issuing a URL", async () => {
    expect(await startUpload(51 * 1024 * 1024)).toHaveProperty("error");
  });

  it("keeps the user's name exactly and uses the generated id for storage", async () => {
    await expect(completeUpload(input)).rejects.toThrow(`redirect:/dashboard/upload/success?id=${link}`);
    expect(mocks.values.mock.calls[0][0]).toMatchObject({
      id: link,
      link,
      name: "My résumé (final).pdf",
      createdBy: "user-1",
    });
  });

  it("never deletes the stored file when the upload was already saved", async () => {
    mocks.existing = [{ id: link }];
    expect(await completeUpload(input)).toHaveProperty("error");
    mocks.existing = [];
    mocks.inserted = [];
    expect(await completeUpload(input)).toHaveProperty("error");
    expect(mocks.deleteBlob).not.toHaveBeenCalled();
  });

  it("deletes an oversized blob and saves nothing", async () => {
    mocks.getBlobSize.mockResolvedValue(51 * 1024 * 1024);
    expect(await completeUpload(input)).toHaveProperty("error");
    expect(mocks.deleteBlob).toHaveBeenCalledWith(link);
    expect(mocks.values).not.toHaveBeenCalled();
  });
});

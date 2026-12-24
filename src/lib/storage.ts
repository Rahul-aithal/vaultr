import {
  BlobSASPermissions,
  BlobServiceClient,
  type BlockBlobClient,
} from "@azure/storage-blob";

const MINUTE = 60 * 1000;

function getBlob(blobName: string): BlockBlobClient {
  return BlobServiceClient.fromConnectionString(
    process.env.AZURE_STORAGE_CONNECTION_STRING!,
  )
    .getContainerClient(process.env.AZURE_STORAGE_CONTAINER!)
    .getBlockBlobClient(blobName);
}

/** Create-only: the URL can add this one blob but never overwrite or read it. */
export function createUploadUrl(blobName: string) {
  return getBlob(blobName).generateSasUrl({
    permissions: BlobSASPermissions.parse("c"),
    expiresOn: new Date(Date.now() + 30 * MINUTE),
  });
}

export function createDownloadUrl(blobName: string, fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return getBlob(blobName).generateSasUrl({
    permissions: BlobSASPermissions.parse("r"),
    expiresOn: new Date(Date.now() + 5 * MINUTE),
    contentDisposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,
    contentType: "application/octet-stream",
  });
}

/** Size in bytes, or null if the blob was never uploaded. */
export async function getBlobSize(blobName: string) {
  const blob = getBlob(blobName);
  if (!(await blob.exists())) return null;
  return (await blob.getProperties()).contentLength ?? 0;
}

export async function deleteBlob(blobName: string) {
  await getBlob(blobName).deleteIfExists();
}

import { put } from "@vercel/blob";

export function uploadsEnabled() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function uploadFile(file, prefix) {
  if (!file || typeof file === "string" || !file.size) return null;
  if (!uploadsEnabled()) throw new Error("Загрузка файлов не подключена (нужно хранилище Vercel Blob).");
  if (file.size > 4 * 1024 * 1024) throw new Error("Файл больше 4 МБ. Сожмите его или вставьте ссылку на Google Диск.");
  const safe = (file.name || "file").replace(/[^\w.\-]+/g, "_").slice(-80);
  const res = await put(`${prefix}/${safe}`, file, { access: "public", addRandomSuffix: true });
  return res.url;
}

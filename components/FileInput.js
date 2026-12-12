"use client";
// Поле загрузки: фото с телефона автоматически уменьшаются перед отправкой (до ~1600px).
export default function FileInput({ name, accept = "image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx" }) {
  async function onChange(e) {
    const input = e.target;
    const f = input.files?.[0];
    if (!f || !f.type.startsWith("image/") || f.size < 900 * 1024) return;
    try {
      const bmp = await createImageBitmap(f);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
      if (!blob) return;
      const nf = new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
      const dt = new DataTransfer();
      dt.items.add(nf);
      input.files = dt.files;
    } catch {}
  }
  return <input type="file" name={name} accept={accept} onChange={onChange} />;
}

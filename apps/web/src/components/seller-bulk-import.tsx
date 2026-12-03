"use client";

import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";

type Preview = { rows: number; filenames: string[] };

export function SellerBulkImport({
  locale,
  disabled,
  onImported,
}: {
  locale: string;
  disabled: boolean;
  onImported: () => Promise<void>;
}) {
  const ar = locale === "ar";
  const [sheet, setSheet] = useState<File>();
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const uploaded = useRef(new Map<string, string>());
  const selected = new Map(files.map((file) => [file.name, file]));
  const missing =
    preview?.filenames.filter((name) => !selected.has(name)) ?? [];
  const duplicates = selected.size !== files.length;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !sheet ||
      disabled ||
      busy ||
      (preview && (missing.length || duplicates))
    )
      return;
    const form = event.currentTarget;
    const body = new FormData();
    body.set("file", sheet);
    setBusy(true);
    setMessage("");
    try {
      if (!preview) {
        body.set("preview", "1");
        setPreview(
          await api<Preview>("seller/import", { method: "POST", body }),
        );
        return;
      }
      const oversized = preview.filenames.find(
        (name) => (selected.get(name)?.size ?? 0) > 4 * 1024 * 1024,
      );
      if (oversized)
        throw new Error(
          ar
            ? `الصورة أكبر من ٤ ميغابايت: ${oversized}`
            : `Image exceeds 4 MB: ${oversized}`,
        );
      for (const [index, name] of preview.filenames.entries()) {
        if (uploaded.current.has(name)) continue;
        const file = selected.get(name)!;
        setMessage(
          ar
            ? `رفع الصورة ${index + 1} من ${preview.filenames.length}…`
            : `Uploading image ${index + 1} of ${preview.filenames.length}…`,
        );
        const image = new FormData();
        image.set("file", file);
        const { url } = await api<{ url: string }>("seller/product-images", {
          method: "POST",
          body: image,
        });
        uploaded.current.set(name, url);
      }
      if (uploaded.current.size)
        body.set(
          "imageMap",
          JSON.stringify(Object.fromEntries(uploaded.current)),
        );
      const { imported } = await api<{ imported: number }>("seller/import", {
        method: "POST",
        body,
      });
      form.reset();
      setSheet(undefined);
      setFiles([]);
      setPreview(undefined);
      uploaded.current.clear();
      setMessage(
        ar
          ? `تم استيراد ${imported} من المنتجات.`
          : `Products imported: ${imported}.`,
      );
      await onImported();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-grid" onSubmit={submit}>
      <p>
        {ar
          ? "في عمود images، اكتب أسماء الصور مثل red.jpg | side.webp، أو استخدم روابط HTTPS. اختر الصور المطابقة من جهازك."
          : "In the images column, enter filenames like red.jpg | side.webp or HTTPS links. Select the matching photos from your device."}
      </p>
      <p>
        {ar
          ? "لعرض منتجات من الكتالوج المشترك، استخدم الأعمدة catalogBarcode و price و stock."
          : "To list existing catalog products in bulk, use the columns catalogBarcode, price, and stock."}
      </p>
      <label>
        {ar ? "ملف المنتجات (CSV أو Excel)" : "Product file (CSV or Excel)"}
        <input
          type="file"
          accept=".csv,.xlsx"
          disabled={busy || disabled}
          required
          onChange={(event) => {
            setSheet(event.target.files?.[0]);
            setPreview(undefined);
            setMessage("");
          }}
        />
      </label>
      <label>
        {ar
          ? "صور المنتجات (حتى ٤ ميغابايت للصورة)"
          : "Product photos (up to 4 MB each)"}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={busy || disabled}
          onChange={(event) => {
            setFiles(Array.from(event.target.files ?? []));
            uploaded.current.clear();
          }}
        />
      </label>
      {duplicates && (
        <p role="alert">
          {ar
            ? "يجب أن تكون أسماء الصور فريدة."
            : "Use unique filenames for the selected photos."}
        </p>
      )}
      {preview && (
        <p role="status">
          {ar
            ? `المنتجات: ${preview.rows} · الصور المطابقة: ${preview.filenames.length - missing.length} من ${preview.filenames.length}`
            : `Products: ${preview.rows} · Matched photos: ${preview.filenames.length - missing.length} of ${preview.filenames.length}`}
        </p>
      )}
      {missing.length > 0 && (
        <p role="alert">
          {ar ? "صور مفقودة" : "Missing photos"}
          {" · "}
          {missing.join(", ")}
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <button
        disabled={
          disabled ||
          busy ||
          !sheet ||
          Boolean(preview && (missing.length || duplicates))
        }
      >
        {preview
          ? ar
            ? "استيراد المنتجات والصور"
            : "Import products and photos"
          : ar
            ? "معاينة الملف"
            : "Preview import"}
      </button>
    </form>
  );
}

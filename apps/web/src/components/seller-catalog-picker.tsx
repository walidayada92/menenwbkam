"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Product } from "@/lib/types";

export type CatalogChoice = Pick<
  Product,
  "id" | "modelName" | "barcode" | "images"
>;

export function SellerCatalogPicker({
  locale,
  onSelect,
}: {
  locale: string;
  onSelect: (product: CatalogChoice) => void;
}) {
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<CatalogChoice[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle",
  );
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ products: CatalogChoice[] }>(
        `seller/catalog?q=${encodeURIComponent(q)}`,
        {
          signal: controller.signal,
        },
      )
        .then(({ products }) => {
          if (controller.signal.aborted) return;
          setProducts(products);
          setStatus("done");
        })
        .catch(() => {
          if (!controller.signal.aborted) setStatus("error");
        });
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="full-width form-grid">
      <label>
        {ar ? "اختر منتجًا من الكتالوج" : "Choose a catalog product"}
        <input
          value={query}
          maxLength={100}
          autoComplete="off"
          placeholder={ar ? "اسم الموديل أو الباركود" : "Model name or barcode"}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            setProducts([]);
            setStatus(value.trim().length >= 2 ? "loading" : "idle");
          }}
        />
      </label>
      {status === "loading" && (
        <p role="status">{ar ? "جارٍ البحث…" : "Searching…"}</p>
      )}
      {status === "done" && !products.length && (
        <p role="status">
          {ar
            ? "لا توجد منتجات مطابقة متاحة للإضافة."
            : "No matching products available to add."}
        </p>
      )}
      {status === "error" && (
        <p role="alert">
          {ar ? "تعذر البحث في الكتالوج." : "Catalog search is unavailable."}
        </p>
      )}
      {products.map((product) => (
        <button
          type="button"
          className="secondary"
          key={product.id}
          onClick={() => onSelect(product)}
        >
          {product.images[0] && (
            <Image
              unoptimized
              src={product.images[0]}
              alt=""
              width={40}
              height={40}
            />
          )}
          {product.modelName}{" "}
          {product.barcode && <small>{product.barcode}</small>}
        </button>
      ))}
    </div>
  );
}

"use client";
import { CourierLoader } from "./courier-loader";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { summary, legacyPin } from "./delivery-address";
import { PinMap } from "./pin-map";

export type Destination = {
  customerPhone: string;
  location: string;
  mapPin?: string;
};
type Saved = Destination & { id: string };
const empty = { customerPhone: "", location: "", mapPin: "" };
const digits = (s: string) =>
  s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));

export function AddressPicker({
  ar,
  current,
  choose,
  close,
}: {
  ar: boolean;
  current?: Destination;
  choose: (value: Destination) => void;
  close: () => void;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const dialog = useRef<HTMLDialogElement>(null);
  const [addresses, setAddresses] = useState<Saved[]>([]);
  const [view, setView] = useState<
    "loading" | "arriving" | "list" | "edit" | "map"
  >("loading");
  const finishLoading = useCallback(
    () => setView(current || !addresses.length ? "edit" : "list"),
    [current, addresses],
  );
  const [draft, setDraft] = useState<Destination>(current ?? empty);
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const [remove, setRemove] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    let active = true;
    api<Saved[]>("egypt/addresses")
      .then((rows) => {
        if (!active) return;
        setAddresses(rows);
        setView("arriving");
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          setView("edit");
        }
      });
    return () => {
      active = false;
      node.close();
    };
  }, [current]);
  useEffect(() => {
    dialog.current?.scrollTo(0, 0);
  }, [view]);
  function edit(value: Destination) {
    setDraft({
      customerPhone: value.customerPhone,
      location: legacyPin(value.location) ? "" : value.location,
      mapPin: value.mapPin || legacyPin(value.location),
    });
    setError("");
    setRemove("");
    setSave(false);
    setView("edit");
  }
  async function forget(id: string) {
    setBusy(true);
    setError("");
    try {
      await api("egypt/addresses/" + id, { method: "DELETE" });
      setAddresses((old) => old.filter((row) => row.id !== id));
      setRemove("");
    } catch {
      setError(t("تعذر حذف العنوان.", "Could not delete this address."));
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    const customerPhone = digits(draft.customerPhone)
      .replace(/[\s()-]/g, "")
      .replace(/^(?:\+20|0020|20|0)?(1[0125]\d{8})$/, "0$1");
    if (!/^01[0125]\d{8}$/.test(customerPhone))
      return setError(
        t(
          "أدخل رقم موبايل مصري صحيح.",
          "Enter a valid Egyptian mobile number.",
        ),
      );
    const location = draft.location.trim();
    if (location.length < 3 || !summary(location))
      return setError(
        t(
          "اكتب اسم الشارع أو المنطقة أو علامة مميزة للمندوب.",
          "Enter a street, area or nearby landmark for the driver.",
        ),
      );
    const address = {
      customerPhone,
      location,
      mapPin: draft.mapPin || undefined,
    };
    if (save) {
      setBusy(true);
      try {
        await api("egypt/addresses", {
          method: "POST",
          body: JSON.stringify(address),
        });
      } catch {
        setBusy(false);
        return setError(
          t(
            "تعذر الحفظ. ألغِ خيار الحفظ لاستخدام العنوان مرة واحدة.",
            "Could not save. Uncheck Save to use this address once.",
          ),
        );
      }
    }
    choose(address);
  }
  const filtered = addresses.filter((a) =>
    [a.customerPhone, a.location]
      .join(" ")
      .toLowerCase()
      .includes(digits(query).trim().toLowerCase()),
  );
  return (
    <dialog
      ref={dialog}
      className="address-picker"
      aria-labelledby="address-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          if (view === "map") setView("edit");
          else close();
        }
      }}
    >
      <div className="cart-head">
        <h2 id="address-heading">
          {view === "map"
            ? t("حدد موقع التوصيل", "Pin the location")
            : t("عنوان التوصيل", "Delivery address")}
        </h2>
        <button
          className="close-cart"
          disabled={busy}
          aria-label={t("إغلاق", "Close")}
          onClick={close}
        >
          ×
        </button>
      </div>
      <div className="address-body">
        {(view === "loading" || view === "arriving") && (
          <CourierLoader
            ar={ar}
            loaded={view === "arriving"}
            onFinish={finishLoading}
          />
        )}
        {view === "list" && (
          <>
            <button
              className="proceed new-address"
              disabled={busy}
              onClick={() => edit(empty)}
            >
              {t("＋ إضافة عنوان جديد", "+ Add new address")}
            </button>
            <label>
              {t("العناوين المحفوظة", "Saved addresses")}
              <input
                type="search"
                value={query}
                placeholder={t(
                  "ابحث بالموبايل أو العنوان",
                  "Search by phone or address",
                )}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {!filtered.length && (
              <p>{t("لا توجد عناوين مطابقة.", "No matching addresses.")}</p>
            )}
            {filtered.map((row) => (
              <div className="address-row" key={row.id}>
                <button
                  className="pick-address"
                  disabled={busy}
                  onClick={() => edit(row)}
                >
                  <bdi dir="ltr">{row.customerPhone}</bdi>
                  <span dir="auto">
                    {summary(row.location) ||
                      t("أضف وصف العنوان", "Add address details")}
                  </span>
                  <small>
                    {row.mapPin
                      ? t("عرض العنوان والدبوس", "Review address and pin")
                      : t("اختيار العنوان", "Select address")}
                  </small>
                </button>
                {remove === row.id ? (
                  <div className="actions">
                    <button
                      disabled={busy}
                      className="remove-item"
                      onClick={() => forget(row.id)}
                    >
                      {t("تأكيد الحذف", "Confirm delete")}
                    </button>
                    <button onClick={() => setRemove("")}>
                      {t("إلغاء", "Cancel")}
                    </button>
                  </div>
                ) : (
                  <button
                    className="remove-item"
                    disabled={busy}
                    onClick={() => setRemove(row.id)}
                  >
                    {t("حذف", "Delete")}
                  </button>
                )}
              </div>
            ))}
          </>
        )}
        {view === "edit" && (
          <>
            {failed && (
              <small role="alert">
                {t(
                  "تعذر تحميل العناوين المحفوظة. يمكنك إضافة عنوان يدويًا.",
                  "Saved addresses unavailable. You can enter an address manually.",
                )}
              </small>
            )}
            {addresses.length > 0 && (
              <button
                className="cancel saved-addresses"
                disabled={busy}
                onClick={() => {
                  setView("list");
                  setQuery("");
                  setError("");
                }}
              >
                {t(
                  "اختيار من العناوين المحفوظة",
                  "Choose from saved addresses",
                )}
              </button>
            )}
            <label>
              {t("رقم الموبايل للتوصيل", "Delivery mobile number")}
              <input
                type="tel"
                dir="ltr"
                autoComplete="off"
                placeholder="01XXXXXXXXX"
                maxLength={24}
                required
                value={draft.customerPhone}
                disabled={busy}
                onChange={(e) =>
                  setDraft({ ...draft, customerPhone: e.target.value })
                }
              />
            </label>
            <label>
              {t(
                "الشارع أو المنطقة أو علامة مميزة (مطلوب)",
                "Street, area or landmark (required)",
              )}
              <textarea
                dir="auto"
                required
                rows={2}
                maxLength={500}
                disabled={busy}
                value={draft.location}
                placeholder={t(
                  "المنطقة، الشارع، رقم المبنى والشقة",
                  "Area, street, building and apartment",
                )}
                onChange={(e) =>
                  setDraft({ ...draft, location: e.target.value })
                }
              />
            </label>
            <button
              className="choose-map"
              disabled={busy}
              onClick={() => {
                setError("");
                setView("map");
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 22C8 17 4 13 4 9a8 8 0 0 1 16 0c0 4-4 8-8 13Z" />
                <circle cx="12" cy="9" r="3" />
              </svg>
              {draft.mapPin
                ? t("مراجعة الموقع على الخريطة", "Check or change map pin")
                : t("تحديد الموقع على الخريطة", "Choose location on map")}
            </button>
            {draft.mapPin && (
              <div className="actions">
                <span>{t("تم تحديد الموقع", "Map pin selected")}</span>
                <button
                  disabled={busy}
                  className="remove-item"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      location:
                        draft.location === draft.mapPin ? "" : draft.location,
                      mapPin: "",
                    })
                  }
                >
                  {t("إزالة الدبوس", "Remove pin")}
                </button>
              </div>
            )}
            <label className="toggle">
              <input
                disabled={busy}
                checked={save}
                type="checkbox"
                onChange={(e) => setSave(e.target.checked)}
              />
              {t(
                "حفظ العنوان للطلبات القادمة",
                "Save address for future orders",
              )}
            </label>
          </>
        )}
        {view === "map" && (
          <PinMap
            ar={ar}
            pin={draft.mapPin}
            cancel={() => setView("edit")}
            select={(mapPin) => {
              setDraft({
                ...draft,
                location: draft.location === draft.mapPin ? "" : draft.location,
                mapPin,
              });
              setView("edit");
            }}
          />
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      {view === "edit" && (
        <div className="cart-foot">
          <button
            className="proceed use-address"
            disabled={busy}
            onClick={apply}
          >
            {t("استخدام هذا العنوان", "Use this address")}
          </button>
        </div>
      )}
    </dialog>
  );
}

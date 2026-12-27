"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";

export function PinMap({
  ar,
  pin,
  select,
  cancel,
}: {
  ar: boolean;
  pin?: string;
  select: (value: string) => void;
  cancel: () => void;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const element = useRef<HTMLDivElement>(null);
  const instance = useRef<LeafletMap | null>(null);
  const [point, setPoint] = useState(pin || "");
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    let observer: ResizeObserver | undefined;
    import("leaflet")
      .then((L) => {
        if (!active || !element.current) return;
        const [lat, lng] = pin
          ? pin.split(",").map(Number)
          : [30.0444, 31.2357];
        const map = L.map(element.current, {
          zoomControl: true,
          scrollWheelZoom: false,
          minZoom: 3,
          maxZoom: 19,
          worldCopyJump: true,
        }).setView([lat, lng], pin ? 17 : 11);
        instance.current = map;
        map.attributionControl.setPrefix(false);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        })
          .on("tileerror", () => {
            if (active) setMapError(true);
          })
          .addTo(map);
        map.on("moveend", () => {
          const p = map.getCenter().wrap();
          setPoint(p.lat.toFixed(6) + "," + p.lng.toFixed(6));
        });
        map.on("click", (e) => map.panTo(e.latlng, { animate: false }));
        observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
        observer.observe(element.current);
        setReady(true);
      })
      .catch(() => {
        if (active) setMapError(true);
      });
    return () => {
      active = false;
      observer?.disconnect();
      instance.current?.remove();
      instance.current = null;
    };
  }, [pin]);
  function locate() {
    const map = instance.current;
    if (!navigator.geolocation || !map) {
      setGpsError(true);
      return;
    }
    setLocating(true);
    setGpsError(false);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (instance.current !== map) return;
        map.setView([coords.latitude, coords.longitude], 17, {
          animate: false,
        });
        setPoint(
          coords.latitude.toFixed(6) + "," + coords.longitude.toFixed(6),
        );
        setLocating(false);
      },
      () => {
        if (instance.current === map) {
          setGpsError(true);
          setLocating(false);
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }
  return (
    <div className="pin-editor">
      <p>
        {t(
          "حرّك الخريطة أو اضغط لتحديد مكان التوصيل تحت الدبوس.",
          "Move the map or tap to position the pin at your delivery location.",
        )}
      </p>
      <button className="gps" disabled={!ready || locating} onClick={locate}>
        {locating
          ? t("جارٍ تحديد الموقع…", "Locating…")
          : t("◎ استخدام موقع هذا الجهاز", "◎ Use this device’s location")}
      </button>
      {gpsError && (
        <small role="alert">
          {t(
            "تعذر تحديد موقعك. اسمح بالوصول للموقع أو حرّك الخريطة يدويًا.",
            "Location unavailable. Allow location access or move the map manually.",
          )}
        </small>
      )}
      <div className="map-window" dir="ltr">
        <div
          className="tile-map"
          ref={element}
          aria-label={t("خريطة التوصيل", "Delivery map")}
        />
        <svg className="pin" viewBox="0 0 36 46" aria-hidden="true">
          <path
            d="M18 44C14 36 2 26 2 17a16 16 0 0 1 32 0c0 9-12 19-16 27Z"
            fill="#c32d43"
            stroke="white"
          />
          <circle cx="18" cy="17" r="6" fill="white" stroke="none" />
        </svg>
      </div>
      {mapError && (
        <small role="alert">
          {t(
            "تعذر تحميل الخريطة بالكامل. يمكنك كتابة العنوان يدويًا.",
            "Some map tiles could not load. You can still enter an address manually.",
          )}
        </small>
      )}
      {point && <span>{t("تم تحديد الموقع", "Location selected")}</span>}
      <button
        className="proceed"
        disabled={!point || locating}
        onClick={() => select(point)}
      >
        {t("تأكيد الموقع", "Confirm pin")}
      </button>
      <button className="cancel" onClick={cancel}>
        {t("رجوع", "Back")}
      </button>
    </div>
  );
}

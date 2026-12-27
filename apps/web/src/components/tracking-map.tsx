"use client";
import { useEffect, useRef, useState } from "react";
import type { LatLngTuple, Map as LeafletMap, Marker } from "leaflet";
import styles from "./dispatch.module.css";

function position(pin: string): LatLngTuple {
  const [lat, lng] = pin.split(",").map(Number);
  return [lat, lng];
}

export function TrackingMap({
  gps,
  destination,
  ar,
}: {
  gps: string;
  destination?: string;
  ar: boolean;
}) {
  const element = useRef<HTMLDivElement>(null);
  const latest = useRef(gps);
  const [failed, setFailed] = useState(false);
  const follow = useRef(true);
  const view = useRef<{
    map: LeafletMap;
    driver: Marker;
    fit: () => void;
  } | null>(null);
  useEffect(() => {
    latest.current = gps;
    const current = view.current;
    if (!current) return;
    current.driver.setLatLng(position(gps));
    if (
      follow.current &&
      !current.map.getBounds().pad(-0.12).contains(position(gps))
    )
      current.fit();
  }, [gps]);
  useEffect(() => {
    let active = true;
    let observer: ResizeObserver | undefined;
    let map: LeafletMap | undefined;
    import("leaflet")
      .then((L) => {
        if (!active || !element.current) return;
        const canvas = L.map(element.current, {
          scrollWheelZoom: false,
          zoomControl: false,
          maxZoom: 19,
          minZoom: 3,
        });
        map = canvas;
        canvas.attributionControl.setPrefix(false);
        const tiles = L.tileLayer(
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            maxZoom: 19,
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
          },
        );
        tiles.on("tileerror", () => {
          if (active) setFailed(true);
        });
        tiles.on("tileload", () => {
          if (active) setFailed(false);
        });
        tiles.addTo(canvas);
        const marker = (point: LatLngTuple, home: boolean) => {
          const title = home
            ? ar
              ? "عنوان التوصيل"
              : "Destination"
            : ar
              ? "مندوب التوصيل"
              : "Driver";
          const path = home
            ? "M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10"
            : "M2 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0m14 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 17l4-7h6l-4 7H5m14 0-4-11h-3M3 8h5v4H3z";
          return L.marker(point, {
            title,
            alt: title,
            zIndexOffset: home ? 0 : 1000,
            icon: L.divIcon({
              className: home ? styles.homePin : styles.courierPin,
              iconSize: [38, 38],
              html:
                '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="' +
                path +
                '"/></svg>',
            }),
          })
            .addTo(canvas)
            .bindTooltip(title);
        };
        const driver = marker(position(latest.current), false);
        if (destination) marker(position(destination), true);
        const fit = () => {
          follow.current = true;
          const points = [driver.getLatLng()];
          if (destination) points.push(L.latLng(position(destination)));
          canvas.fitBounds(L.latLngBounds(points), {
            padding: [38, 42],
            maxZoom: 16,
            animate: false,
          });
        };
        fit();
        canvas.on("dragstart", () => {
          follow.current = false;
        });
        view.current = { map: canvas, driver, fit };
        observer = new ResizeObserver(() => {
          canvas.invalidateSize();
          if (follow.current) fit();
        });
        observer.observe(element.current);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      observer?.disconnect();
      map?.remove();
      view.current = null;
    };
  }, [ar, destination]);
  return (
    <div className={styles.mapFrame}>
      <div
        dir="ltr"
        className={styles.map}
        ref={element}
        aria-label={ar ? "خريطة التوصيل" : "Delivery map"}
        role="region"
      />
      <button
        className={styles.centerMap}
        onClick={() => view.current?.fit()}
        aria-label={ar ? "إعادة توسيط الخريطة" : "Recenter map"}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 0v4m0 16v4M0 12h4m16 0h4" />
        </svg>
      </button>
      {failed && (
        <small>
          {ar ? "تعذّر تحميل الخريطة بالكامل" : "Map partially unavailable"}
        </small>
      )}
    </div>
  );
}

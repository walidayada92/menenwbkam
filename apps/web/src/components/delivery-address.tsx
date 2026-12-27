// Coordinates and links belong in navigation, never in the driver's address label.
const coordinates =
  /[+-]?\p{Nd}{1,3}(?:[.٫]\p{Nd}+)?\s*[,،]\s*[+-]?\p{Nd}{1,3}(?:[.٫]\p{Nd}+)?/u;
const mapLink =
  /https:\/\/(?:maps\.app\.goo\.gl\/|(?:www\.)?google\.com\/maps\/|maps\.google\.com\/|goo\.gl\/maps\/)\S+/i;
export function summary(text = "") {
  const label = text
    .replace(/(?:https?:\/\/|www\.)\S+/gi, " ")
    .replace(
      /[-+]?\p{Nd}{1,3}[.٫]\p{Nd}+\s*[,،]\s*[-+]?\p{Nd}{1,3}[.٫]\p{Nd}+/gu,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  return /\p{L}{2}/u.test(label) ? label : "";
}
export function legacyPin(text: string) {
  const point = text.trim();
  return point.match(coordinates)?.[0] === point && /^[-+0-9.,\s]+$/.test(point)
    ? point.replace(/\s/g, "")
    : "";
}
export function DeliveryAddress({
  location: raw,
  mapPin,
  ar,
}: {
  location?: string | null;
  mapPin?: string | null;
  ar: boolean;
}) {
  const location = raw ?? "";
  const label = summary(location);
  const link = location.match(mapLink)?.[0];
  const target = mapPin || legacyPin(location) || label;
  const href =
    (!mapPin && link) ||
    (target
      ? "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(target)
      : "");
  return (
    <>
      {label ? (
        <strong dir="auto">{label}</strong>
      ) : (
        <small>
          {ar
            ? "لم يُكتب عنوان لهذا الطلب"
            : "No written address for this order"}
        </small>
      )}
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {ar ? "فتح الموقع على الخريطة" : "Open in Maps"}
        </a>
      )}
    </>
  );
}

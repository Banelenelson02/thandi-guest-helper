export const POOL_FEES = Object.freeze({ adult: 75, child: 50, coolerBox: 50 });

export const NIGHT_POOL_NOTICE = "Night bookings do not include pool access. The pool is closed at night, even if you offer to pay extra.";

export function poolAccessStatus(bookingType) {
  if (bookingType === "day" || bookingType === "full") return "daytime_only";
  if (bookingType === "night") return "closed";
  if (bookingType === "short") return "excluded";
  if (bookingType === "pool") return "outdoor_daytime_only";
  return "not_applicable";
}

export function outdoorPoolTotal({ adults = 0, children = 0, coolerBoxes = 0 } = {}) {
  return adults * POOL_FEES.adult + children * POOL_FEES.child + coolerBoxes * POOL_FEES.coolerBox;
}

export const POOL_FACT_SHEET = `- Swimming pool on the grounds — Day Booking and Full Day & Night bookings include swimming during permitted daytime hours only. Night Booking does not include pool access; the pool is closed at night, even if a guest offers to pay extra. Short Stay does not include pool access. Outdoor-only visitors can add daytime pool access: Adults R${POOL_FEES.adult}, Children R${POOL_FEES.child}, Cooler Box Fee R${POOL_FEES.coolerBox}; one adult, one child, and one cooler box total R${outdoorPoolTotal({ adults: 1, children: 1, coolerBoxes: 1 })}. Exact daytime opening and closing times are not listed; refer guests to the owner for those times only.`;

export const POOL_PROMPT_INSTRUCTIONS = `- POOL ACCESS: State explicitly that Day and Full Day & Night bookings include swimming during permitted daytime hours only, while Short Stay excludes pool access. If asked whether a Night Booking includes pool access or the guest offers to pay extra, say exactly: "${NIGHT_POOL_NOTICE}" Never imply a Night Booking includes pool access or that a fee can enable night swimming. Outdoor-only daytime pool access is R${POOL_FEES.adult} per adult, R${POOL_FEES.child} per child, and R${POOL_FEES.coolerBox} per cooler box; one adult, one child, and one cooler box total R${outdoorPoolTotal({ adults: 1, children: 1, coolerBoxes: 1 })}. Refer guests to the owner only for exact daytime opening and closing times; do not invent or estimate those times.`;
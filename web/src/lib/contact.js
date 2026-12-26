// The teacher's contact details, in one place so the footer and the about page can't drift.
// The phone is written with Latin digits inside Arabic text, so every place that shows it
// isolates it (dir="ltr" + unicode-bidi: isolate) - otherwise the groups of digits flip.
export const CONTACT = {
  phone: "01220746563",
  phoneHref: "tel:+201220746563",
  email: "aboelaninacademy@gmail.com",
  address: "ميت غمر - الدقهلية - مصر",
};

/** The style that keeps a phone number readable inside an Arabic sentence. */
export const LTR_ISOLATE = { unicodeBidi: "isolate" };

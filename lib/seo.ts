export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://terriva.vercel.app"
).replace(/\/+$/, "");

export const SITE_NAME = "Terriva";
export const SITE_TITLE = "Terriva — Privacy-First Period & Cycle Tracker";
export const SITE_DESCRIPTION =
  "Terriva by Vamzeno is a privacy-first period and menstrual cycle tracker PWA. Log periods and daily flow, view cycle predictions and fertility windows, ask questions with your AI cycle assistant, and lock your data with passkeys.";

export const SITE_KEYWORDS = [
  "Terriva",
  "Terriva period tracker",
  "period tracker",
  "menstrual cycle tracker",
  "cycle predictions",
  "fertility window tracker",
  "daily flow tracker",
  "ovulation tracker",
  "privacy-first period tracker",
  "encrypted period tracker",
  "PWA period tracker",
  "Vamzeno",
];

export const HOME_FAQS = [
  {
    question: "What is Terriva?",
    answer:
      "Terriva by Vamzeno is a privacy-first Progressive Web App (PWA) for menstrual cycle tracking. You can log period start and end dates, record daily flow intensity, view cycle predictions and fertility timelines, and ask cycle questions with Your Assistant.",
  },
  {
    question: "How does Terriva protect my health privacy?",
    answer:
      "User emails and names are encrypted at rest with AES-256-GCM, all personal cycle routes are auth-protected, and you can enable a biometric WebAuthn Passkey Lock as well as wipe all tracked cycle data at any time from your profile.",
  },
  {
    question: "How are cycle predictions and fertility windows calculated?",
    answer:
      "Terriva computes your average cycle length and period length from your logged history (falling back to your custom baseline defaults in Profile until enough cycles are recorded) and estimates ovulation and fertile days from your cycle length.",
  },
  {
    question: "Can I install Terriva as an app on my phone?",
    answer:
      "Yes. Terriva is an installable Progressive Web App (PWA) that works on iOS, Android, and desktop browsers with offline-ready app shell support and optional period reminder emails.",
  },
] as const;

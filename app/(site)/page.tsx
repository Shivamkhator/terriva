import type { Metadata } from "next";
import { getCachedServerSession } from "@/lib/auth";
import { HOME_FAQS, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/seo";
import HomeClient from "./HomeClient";

export const metadata: Metadata = {
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const session = await getCachedServerSession();

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: HOME_FAQS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <HomeClient initialSession={session} />
    </>
  );
}

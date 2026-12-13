import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HelpCircle } from "lucide-react";
import { HOME_FAQS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "FAQs",
  description:
    "Frequently asked questions about Terriva by Vamzeno, cycle predictions, passkey lock, and privacy.",
  alternates: {
    canonical: "/faq",
  },
};

export default function FaqPage() {
  return (
    <main className="min-h-screen bg-background px-4 pt-12 pb-28 md:px-8 md:py-12">
      <div className="mx-auto max-w-4xl space-y-8 rounded-3xl border border-primary/15 bg-card/85 p-6 shadow-sm md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-primary/10 pb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <HelpCircle className="h-3.5 w-3.5" />
            Help &amp; FAQs
          </span>
        </div>

        <header className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary/70">
            Privacy-First Menstrual Health
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-primary md:text-4xl">
            Built for clarity, encrypted for peace of mind
          </h1>
          <p className="text-sm leading-relaxed text-gray-primary md:text-base">
            Terriva helps you track periods and daily flow, estimate upcoming
            cycles and fertility windows, and ask cycle questions with Your
            Assistant—while keeping personal profile fields encrypted with
            AES-256-GCM and optionally protected behind a WebAuthn Passkey Lock.
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          {HOME_FAQS.map((item) => (
            <article
              key={item.question}
              className="rounded-2xl border border-primary/15 bg-background/70 p-6 shadow-xs"
            >
              <h2 className="text-lg font-bold text-primary">
                {item.question}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-primary">
                {item.answer}
              </p>
            </article>
          ))}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-primary/10 pt-6 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Terriva by Vamzeno</span>
          <div className="flex gap-4">
            <Link
              href="/privacy"
              className="font-semibold text-primary hover:underline"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="font-semibold text-primary hover:underline"
            >
              Terms &amp; Conditions
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

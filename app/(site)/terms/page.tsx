import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms and Conditions for using Terriva by Vamzeno, including medical disclaimers, acceptable use, and privacy commitments.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-background px-4 pt-12 pb-28 md:px-8 md:py-12">
      <div className="mx-auto max-w-3xl space-y-8 rounded-3xl border border-primary/15 bg-card/85 p-6 shadow-sm md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-primary/10 pb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <FileText className="h-3.5 w-3.5" />
            Terms of Service
          </span>
        </div>

        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-primary md:text-4xl">
            Terms &amp; Conditions
          </h1>
          <p className="text-sm text-muted-foreground">
            Last updated: December 13, 2026 · Operated by{" "}
            <strong className="text-primary">Vamzeno</strong>
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            1. Acceptance of Terms
          </h2>
          <p>
            By accessing or using Terriva (&ldquo;the Service&rdquo;), operated by{" "}
            <strong>Vamzeno</strong>, you agree to be bound by these Terms &amp;
            Conditions and our{" "}
            <Link href="/privacy" className="font-semibold text-primary underline">
              Privacy Policy
            </Link>
            . If you do not agree, please discontinue use of the Service.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            2. Medical Disclaimer (Important)
          </h2>
          <p>
            Terriva, including its cycle predictions, fertility window
            estimates, and AI Assistant, is provided strictly for{" "}
            <strong>personal informational and tracking purposes</strong>. It is
            not a medical device, does not provide medical advice, diagnosis, or
            treatment, and <strong>must not be used as contraception</strong> or
            for family planning decisions. Always consult a qualified healthcare
            professional for medical concerns.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            3. Eligibility &amp; Accounts
          </h2>
          <p>
            You must be at least 18 years old (or have verifiable parental/guardian
            consent as required under India&apos;s DPDP Act, 2023) to create an
            account. You are responsible for maintaining access to your email,
            Google account, and registered Passkeys.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            4. Acceptable Use
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Do not attempt to bypass rate limits, authentication, or security
              controls.
            </li>
            <li>
              Do not use automated scraping, abusive payloads, or attempt to
              access another user&apos;s data.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            5. Availability &amp; Liability
          </h2>
          <p>
            Terriva is provided on an &ldquo;as is&rdquo; and &ldquo;as
            available&rdquo; basis without warranties of any kind. To the
            maximum extent permitted by applicable law, Vamzeno shall not be
            liable for indirect, incidental, or consequential damages arising
            from use of the Service or reliance on cycle estimates.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            6. Governing Law &amp; Contact
          </h2>
          <p>
            These Terms are governed by the laws of India. Questions or notices
            may be sent to{" "}
            <a
              href="mailto:its.vamzeno@gmail.com"
              className="font-semibold text-primary underline"
            >
              its.vamzeno@gmail.com
            </a>
            .
          </p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-primary/10 pt-6 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Terriva by Vamzeno</span>
          <div className="flex gap-4">
            <Link href="/privacy" className="font-semibold text-primary hover:underline">
              Privacy Policy
            </Link>
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Login
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

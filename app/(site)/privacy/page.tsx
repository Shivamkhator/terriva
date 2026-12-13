import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Privacy Policy for Terriva by Vamzeno, including Digital Personal Data Protection (DPDP) Act, 2023 disclosures and your data rights.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPolicyPage() {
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
            <ShieldCheck className="h-3.5 w-3.5" />
            DPDP Act (India) Aligned
          </span>
        </div>

        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-primary md:text-4xl">
            Privacy Policy
          </h1>
          <p className="text-sm text-muted-foreground">
            Last updated: December 13, 2026 · Operated by{" "}
            <strong className="text-primary">Vamzeno</strong>
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            1. Data Fiduciary &amp; Scope
          </h2>
          <p>
            Terriva (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) is a
            privacy-first menstrual cycle and daily flow tracking application
            built by <strong>Vamzeno</strong>. In accordance with India&apos;s{" "}
            <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>,
            Vamzeno acts as the Data Fiduciary for the personal and health-related
            information you choose to store in Terriva.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            2. Personal Data We Collect &amp; Purpose
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Account Information:</strong> Your email address and
              display name (received via email magic link or Google OAuth) used
              solely for authentication and optional period reminder emails.
              These fields are encrypted at rest with{" "}
              <strong>AES-256-GCM</strong> and indexed using one-way hashes.
            </li>
            <li>
              <strong>Cycle &amp; Health Logs:</strong> Period start/end dates,
              daily flow intensity, cycle length defaults, and calculated cycle
              insights—used solely to display your calendar, predictions, and
              insights.
            </li>
            <li>
              <strong>AI Assistant Embeddings &amp; Prompts:</strong> When you
              log cycle data or ask questions in &ldquo;Your Assistant&rdquo;,
              summaries are embedded and relevant snippets are sent to the
              Google Gemini API solely to generate your answer.
            </li>
            <li>
              <strong>Security Credentials:</strong> WebAuthn Passkey public keys
              and device labels if you enable Passkey Lock. Biometric data never
              leaves your device.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            3. Cookies &amp; Consent
          </h2>
          <p>
            We use <strong>strictly essential cookies</strong> for login
            sessions, security lock state, and UI preferences. Optional
            analytics cookies only run if you explicitly accept them via our
            Cookie Consent banner. You can change your cookie preferences at any
            time.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            4. Third-Party Data Processors
          </h2>
          <p>
            We do not sell your personal or health data. We rely only on the
            following infrastructure processors to operate Terriva:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Database Hosting:</strong> Managed PostgreSQL (Neon) for
              encrypted storage of your account and cycle logs.
            </li>
            <li>
              <strong>Application Hosting:</strong> Vercel for serving the web
              application and scheduled reminder cron jobs.
            </li>
            <li>
              <strong>AI Processing:</strong> Google Gemini API for generating
              cycle assistant responses and embeddings.
            </li>
            <li>
              <strong>Email Delivery:</strong> SMTP (Gmail) for login magic
              links and opt-in period reminders.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            5. Your Rights Under the DPDP Act, 2023
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Right to Access &amp; Portability:</strong> You may
              request a copy of your stored personal and cycle data anytime by
              contacting us at{" "}
              <a
                href="mailto:its.vamzeno@gmail.com"
                className="font-semibold text-primary underline"
              >
                its.vamzeno@gmail.com
              </a>
              .
            </li>
            <li>
              <strong>Right to Correction &amp; Erasure:</strong> You can edit
              your logs, wipe all cycle data, or permanently{" "}
              <strong>delete your entire account</strong> (including sessions
              and passkeys) from Profile.
            </li>
            <li>
              <strong>Right to Withdraw Consent:</strong> You can disable
              reminder emails in Profile, revoke analytics cookies, or delete
              your account at any time.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-gray-primary md:text-base">
          <h2 className="text-lg font-bold text-primary">
            6. Data Retention &amp; Security
          </h2>
          <p>
            Your data is retained only as long as your account remains active or
            until you delete your cycle data or account. All traffic uses HTTPS,
            profile identifiers are encrypted with AES-256-GCM, and optional
            Passkey Lock protects your health screens locally and on the server.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-primary/15 bg-primary/5 p-5 text-sm leading-relaxed text-gray-primary">
          <h2 className="text-base font-bold text-primary">
            7. Grievance Officer &amp; Contact (DPDP Act, Sec. 13)
          </h2>
          <p>
            For any privacy questions, data access requests, or grievances,
            contact our Grievance Officer at{" "}
            <a
              href="mailto:its.vamzeno@gmail.com"
              className="font-semibold text-primary underline"
            >
              its.vamzeno@gmail.com
            </a>
            . We aim to acknowledge and resolve all grievances within 7
            business days.
          </p>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-primary/10 pt-6 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Terriva by Vamzeno</span>
          <div className="flex gap-4">
            <Link href="/terms" className="font-semibold text-primary hover:underline">
              Terms &amp; Conditions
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

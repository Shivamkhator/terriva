import type { Metadata } from "next";
import { Toaster } from "sonner";
import Providers from "@/components/Providers";
import "./globals.css";
import { Noto_Serif } from "next/font/google";
import InstallPrompt from "@/components/InstallPrompt";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

const notoSerif = Noto_Serif({
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Terriva",
  icons: "/Terriva.png",
  description: "Your insights, only yours.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Terriva",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#052b33",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getServerSession(authOptions).catch(() => null);

  return (
    <html lang="en">
      <head>
        <meta name="apple-mobile-mobile-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="translucent"
        />
        <meta name="apple-mobile-web-app-title" content="Terriva" />

        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href="/apple-touch-icon.png"
        />
      </head>
      <body className={notoSerif.className}>
        <InstallPrompt />
        <Providers initialSession={session} attribute="class" defaultTheme="light">
          {children}
        </Providers>
        <Toaster
          position="top-center"
          swipeDirections={["left", "right"]}
          offset={{ top: 72 }}
          richColors
        />
      </body>
    </html>
  );
}

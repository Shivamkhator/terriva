import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to Terriva with Google or a magic email link to access your encrypted period and cycle tracker.",
  alternates: {
    canonical: "/login",
  },
};

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <div className="antialiased">{children}</div>;
}

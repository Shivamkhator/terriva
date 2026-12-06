"use client";

import { useEffect, type ReactNode } from "react";
import type { Session } from "next-auth";
import { SessionProvider, useSession } from "next-auth/react";
import {
  clearCachedAuthState,
  setCachedAuthState,
} from "@/lib/clientCache";

interface ProvidersProps {
  children: ReactNode;
  initialSession?: Session | null;
  attribute?: "class" | "data-theme" | "data-mode";
  enableSystem?: boolean;
  defaultTheme?: string;
}

function ClientAuthCacheSync({
  initialSession,
}: {
  initialSession?: Session | null;
}) {
  const { data: session, status } = useSession();
  const activeSession = session ?? initialSession;

  useEffect(() => {
    if (activeSession?.user?.id) {
      setCachedAuthState({
        id: activeSession.user.id,
        email: activeSession.user.email,
        name: activeSession.user.name,
      });
    } else if (status === "unauthenticated" || initialSession === null) {
      clearCachedAuthState();
    }
  }, [activeSession, initialSession, status]);

  return null;
}

export default function Providers({
  children,
  initialSession,
}: ProvidersProps) {
  return (
    <SessionProvider
      session={initialSession}
      refetchOnWindowFocus={false}
      refetchInterval={10 * 60}
    >
      <ClientAuthCacheSync initialSession={initialSession} />
      {children}
    </SessionProvider>
  );
}

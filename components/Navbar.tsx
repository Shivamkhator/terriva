"use client";

import * as React from "react";
import { JSX } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { initFeedbackAudioUnlock, triggerFeedback } from "@/lib/feedback";
import { useSession, signIn } from "next-auth/react";
import { getCachedAuthState } from "@/lib/clientCache";
import { Blobatar } from "@blobatar/react";
import "blobatar/motion.css";
import { ChartAreaIcon } from "lucide-react";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import GooeyNav from "@/components/ui/gooey-nav";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";

interface NavItem {
  id: string;
  path: string;
  label: string;
  icon: JSX.Element;
  onClick?: () => void | Promise<void>;
}

const ICONS = {
  home: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
  dashboard: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
  user: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
  install: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12" />
      <path d="M8 11l4 4 4-4" />
      <path d="M5 21h14" />
    </svg>
  ),
};

const subscribeAuthStorage = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
};

const getCachedLoggedInSnapshot = (): boolean => Boolean(getCachedAuthState());
const getCachedAvatarSeedSnapshot = (): string => {
  const cached = getCachedAuthState();
  return (
    cached?.email?.trim().toLowerCase() ||
    cached?.userId ||
    ""
  );
};

export default function Navbar() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const { canInstall, install } = usePWAInstall();
  const [pendingNav, setPendingNav] = React.useState<{
    from: string;
    target: string;
  } | null>(null);
  const activePath =
    pendingNav && pathname === pendingNav.from ? pendingNav.target : pathname;

  const prevPathnameRef = React.useRef(pathname);
  React.useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      triggerFeedback("tap");
    }
  }, [pathname]);

  React.useEffect(() => {
    initFeedbackAudioUnlock();
  }, []);

  React.useEffect(() => {
    if (!pendingNav) return;
    if (pathname !== pendingNav.from) {
      setPendingNav(null);
      return;
    }
    const timer = window.setTimeout(() => setPendingNav(null), 4000);
    return () => window.clearTimeout(timer);
  }, [pendingNav, pathname]);

  const isActive = (path?: string) => activePath === path;
  const hasCachedAuth = React.useSyncExternalStore(
    subscribeAuthStorage,
    getCachedLoggedInSnapshot,
    () => false,
  );
  const cachedAvatarSeed = React.useSyncExternalStore(
    subscribeAuthStorage,
    getCachedAvatarSeedSnapshot,
    () => "",
  );
  const isLoggedIn =
    (status === "authenticated" && !!session) ||
    (status === "loading" && hasCachedAuth);
  const avatarSeed =
    session?.user?.email?.trim().toLowerCase() ||
    session?.user?.id ||
    cachedAvatarSeed ||
    "terriva-user";

  const navItems: NavItem[] = [
    { id: "home", path: "/", label: "Home", icon: ICONS.home },
    {
      id: "dashboard",
      path: "/dashboard",
      label: "Dashboard",
      icon: ICONS.dashboard,
    },
    {
      id: "insights",
      path: "/insights",
      label: "Insights",
      icon: <ChartAreaIcon />,
    },
  ];

  const guestItems: NavItem[] = [
    { id: "home", path: "/", label: "Home", icon: ICONS.home },
    {
      id: "login",
      path: "/login",
      label: "Login",
      icon: ICONS.user,
      onClick: () => signIn(),
    },
  ];

  const visibleItems = isLoggedIn ? navItems : guestItems;
  // Omit Home (logo links to /) and Login (rendered on the right side) on desktop
  const desktopItems = visibleItems.filter(
    (item) => item.id !== "home" && item.id !== "login",
  );

  const baseMobileItems: NavItem[] = isLoggedIn
    ? [
        ...visibleItems,
        {
          id: "profile",
          path: "/profile",
          label: "Profile",
          icon: (
            <span
              className="inline-flex items-center justify-center overflow-visible"
              style={{ width: 22, height: 22 }}
            >
              <Blobatar
                name={avatarSeed}
                size={36}
                style={{ width: 36, height: 36 }}
                traits={{
                  shape: [0.11, 0.35, 0.54, 0.933, 0.99],
                  "eye.rx": 0.999,
                  "eye.ratio": 0.999,
                }}
                background={false}
                animate="always"
                className="shrink-0"
              />
            </span>
          ),
        },
      ]
    : visibleItems;

  const visbleMobileItems: NavItem[] = canInstall
    ? [
        ...baseMobileItems,
        {
          id: "install",
          path: "",
          label: "Install",
          icon: ICONS.install,
          onClick: install,
        },
      ]
    : baseMobileItems;

  const mobileActiveIndex = visbleMobileItems.findIndex(
    (item) => item.path && isActive(item.path),
  );

  React.useEffect(() => {
    const routes = isLoggedIn
      ? ["/", "/dashboard", "/insights", "/profile"]
      : ["/"];
    for (const route of routes) {
      if (route !== pathname) {
        router.prefetch(route);
      }
    }
  }, [router, isLoggedIn, pathname]);

  const mobileGooeyItems = visbleMobileItems.map((item) => ({
    id: item.id,
    ariaLabel: item.label,
    href: item.onClick ? undefined : item.path || undefined,
    icon:
      item.id === "profile"
        ? item.icon
        : React.cloneElement(item.icon, {
            width: 24,
            height: 24,
            strokeWidth: isActive(item.path) ? 2.1 : 1.7,
          }),
    onClick: item.onClick
      ? () => {
          triggerFeedback("tap");
          void item.onClick?.();
        }
      : undefined,
  }));

  return (
    <>
      <div className="hidden md:block w-full fixed bg-[#2F4F4F] top-0 z-99 backdrop-blur-md border-b border-white/10 shadow-xl text-sm">
        <nav className="h-12 flex items-center mx-8 w-full justify-between">
          <div className="flex items-center">
            <Link
              href="/"
              className="mr-8"
              onClick={() => {
                if (typeof window !== "undefined") {
                  sessionStorage.setItem("terriva_home_redirect_done", "true");
                }
                setPendingNav({ from: pathname, target: "/" });
              }}
            >
              <Image src="/Terriva.png" alt="Terriva logo — Home" width={36} height={36} />
            </Link>

            {desktopItems.length > 0 && (
              <NavigationMenu>
                <NavigationMenuList className="gap-8">
                  {desktopItems.map((item) => (
                    <NavigationMenuItem key={item.id}>
                      <NavigationMenuLink asChild>
                        <Link
                          href={item.path}
                          onClick={() => {
                            triggerFeedback("tap");
                            setPendingNav({ from: pathname, target: item.path });
                          }}
                          className={`flex items-center justify-center gap-2 transition-all hover:text-white ${
                            isActive(item.path)
                              ? "text-white border-b py-1 border-white font-medium"
                              : "text-white/70 border-transparent"
                          }`}
                        >
                          {item.label}
                          {React.cloneElement(item.icon, {
                            className: "w-3 h-3",
                          })}
                        </Link>
                      </NavigationMenuLink>
                    </NavigationMenuItem>
                  ))}
                </NavigationMenuList>
              </NavigationMenu>
            )}

            {canInstall && (
              <button
                onClick={install}
                className="ml-6 flex items-center gap-2 px-4 py-2 rounded-md font-medium text-white transition-all hover:bg-white/10"
                style={{ border: "0.5px solid #2a2a2a" }}
              >
                <span>Install</span>
                {React.cloneElement(ICONS.install, {
                  width: 16,
                  height: 16,
                  strokeWidth: 2,
                })}
              </button>
            )}
          </div>

          <div className="flex items-center pr-16">
            {!isLoggedIn ? (
              <button
                onClick={() => signIn()}
                className="bg-white px-4 py-2 rounded-md text-[#2F4F4F] font-medium text-sm transition-all"
                style={{
                  border: "0.5px solid #2a2a2a",
                }}
              >
                Login
              </button>
            ) : (
              <Link
                href="/profile"
                aria-label="Profile"
                title="Profile"
                onClick={() =>
                  setPendingNav({ from: pathname, target: "/profile" })
                }
                className={`inline-flex items-center justify-center rounded-full p-0.5 transition-all hover:scale-105 ${
                  isActive("/profile")
                    ? "opacity-100"
                    : "opacity-90 hover:opacity-100"
                }`}
              >
                <Blobatar
                  name={avatarSeed}
                  size={36}
                  traits={{
    shape: [0.11, 0.35, 0.54, 0.933, 0.99],
    "eye.rx": 0.999,
    "eye.ratio": 0.999,
  }}
                  background={false}
                  animate="always"
                />
              </Link>
            )}
          </div>
        </nav>
      </div>

      <div className="md:hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-99 w-max max-w-[calc(100vw-16px)]">
        <GooeyNav
          items={mobileGooeyItems}
          activeIndex={mobileActiveIndex}
          onChange={(_, item) => {
            if (item.id === "home" && typeof window !== "undefined") {
              sessionStorage.setItem("terriva_home_redirect_done", "true");
            }
            if (item.href) {
              setPendingNav({ from: pathname, target: item.href });
            }
          }}
          theme="dark"
          size="lg"
          frame
          nowrap
          color="rgba(255, 255, 255, 0.2)"
          activeTextColor="rgba(255, 255, 255,0.9)"
          colors={["rgba(255, 255, 255,0.8)"]}
          particleCount={16}
          spread={51}
          animationTime={420}
          timeVariance={240}
          gooeyness={0.67}
          wobble={0.67}
          hoverEffect={false}
          className="[&_.gooey-nav__icon_svg]:w-[22px] [&_.gooey-nav__icon_svg]:h-[22px] [&_.gooey-nav__link]:aspect-square"
          style={{
            "--gn-frame": "rgba(47, 79, 79, 0.94)",
            "--gn-frame-edge": "rgba(0, 0, 0, 0.3)",
            "--gn-frame-highlight": "rgba(255, 255, 255, 0.08)",
            "--gn-frame-shadow":
              "0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
            "--gn-ink": "rgba(255, 255, 255, 0.5)",
            "--gn-muted": "rgba(255, 255, 255, 0.5)",
            "--gn-pad": "12px",
            "--gn-gap": "6px",
            "--gn-x": "12px",
            "--gn-y": "12px",
          }}
        />
      </div>
    </>
  );
}

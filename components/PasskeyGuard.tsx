"use client"

import { ReactNode, useSyncExternalStore } from "react"
import { getLockState } from "@/lib/passkeyLock"
import { UnlockScreen } from "@/components/UnlockScreen"

type PasskeyGuardProps = {
    children: ReactNode
    initialUnlocked?: boolean
}

const subscribe = (callback: () => void) => {
    if (typeof window === "undefined") return () => {}
    window.addEventListener("storage", callback)
    window.addEventListener("terriva-lock-change", callback)
    return () => {
        window.removeEventListener("storage", callback)
        window.removeEventListener("terriva-lock-change", callback)
    }
}

export function PasskeyGuard({ children, initialUnlocked = false }: PasskeyGuardProps) {
    const isDev = process.env.NODE_ENV === "development"

    const clientUnlocked = useSyncExternalStore(
        subscribe,
        () => {
            if (isDev || initialUnlocked) return true
            return Boolean(getLockState()?.isUnlocked)
        },
        () => isDev || initialUnlocked
    )

    if (!clientUnlocked) {
        return (
            <UnlockScreen
                onUnlock={() => {
                    if (typeof window !== "undefined") {
                        window.dispatchEvent(new Event("terriva-lock-change"))
                    }
                }}
            />
        )
    }

    return <>{children}</>
}

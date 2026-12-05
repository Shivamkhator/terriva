import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { verifyRegistrationResponse } from "@simplewebauthn/server"
import { rpID, origin } from "@/lib/webauthn"
import { prisma } from "@/lib/prisma"
import { setPasskeyUnlockCookie } from "@/lib/passkeyCookie"
import { revalidateUserData } from "@/lib/userData"

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()

    const challengeRecord = await prisma.passkeyChallenge.findUnique({
      where: { userId: session.user.id },
    })

    if (!challengeRecord) {
      return NextResponse.json({ error: "Challenge not found" }, { status: 400 })
    }

    const verification = await verifyRegistrationResponse({
      response: body,
      expectedChallenge: challengeRecord.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true
    })

    if (verification.verified && verification.registrationInfo) {
      const { credential } = verification.registrationInfo
      await prisma.passkey.create({
        data: { 
          userId: session.user.id,
          credentialId: credential.id,
          publicKey: Buffer.from(credential.publicKey).toString("base64url"),
          counter: credential.counter,
          transports: credential.transports ? JSON.stringify(credential.transports) : null,
          deviceName: body.deviceName || "Unknown Device"
        }
      })

      await prisma.passkeyChallenge.delete({
        where: { userId: session.user.id }
      })

      revalidateUserData(session.user.id)

      const res = NextResponse.json({ success: true })
      setPasskeyUnlockCookie(res, session.user.id)
      return res
    }

    return NextResponse.json({ error: "Verification failed" }, { status: 400 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to verify registration"
    console.error("Passkey Verification Error:", message)
    return NextResponse.json(
      { error: message },
      { status: 500 }
    )
  }
}
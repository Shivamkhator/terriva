import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { hashEmail } from "@/lib/crypto";
import { revalidateUserData } from "@/lib/userData";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { enabled } = await req.json();

  const updated = await prisma.user.update({
    where: session.user.id
      ? { id: session.user.id }
      : { emailHash: hashEmail(session.user.email) },
    data: { emailNotifications: enabled },
    select: { id: true },
  });

  revalidateUserData(updated.id);

  return NextResponse.json({ success: true });
}

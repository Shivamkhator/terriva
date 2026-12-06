import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import HomeClient from "./HomeClient";

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  return <HomeClient initialSession={session} />;
}

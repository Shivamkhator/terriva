import { redirect } from "next/navigation";

export default function ClarityRedirectPage() {
  redirect("/insights?tab=clarity");
}

"use server";

import { redirect } from "next/navigation";
import { acceptAccountantInvitation } from "@/lib/business-accounting/accountant-access";
import { errorMessage } from "@/lib/business-accounting/action-utils";

export async function acceptInvitationAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password !== confirm) {
    redirect(`/accountant/invite/${encodeURIComponent(token)}?error=${encodeURIComponent("The passwords do not match.")}`);
  }
  try {
    await acceptAccountantInvitation(token, password);
  } catch (e) {
    redirect(`/accountant/invite/${encodeURIComponent(token)}?error=${encodeURIComponent(errorMessage(e))}`);
  }
  redirect("/accountant/login?invited=1");
}

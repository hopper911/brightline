import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasAdminAccess } from "@/lib/admin-auth";
import { getAccountantPortalContext, type AccountantPortalContext } from "@/lib/accountant/auth";

export async function requireOwner(): Promise<void> {
  if (!(await hasAdminAccess())) {
    redirect("/admin/login?next=%2Fadmin%2Faccounting");
  }
}

export async function requirePortal(): Promise<AccountantPortalContext> {
  const ctx = await getAccountantPortalContext();
  if (!ctx) redirect("/accountant/login");
  return ctx;
}

export function formObject(formData: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue;
    if (typeof value === "string") {
      if (key in out) {
        const prev = out[key];
        out[key] = Array.isArray(prev) ? [...prev, value] : [prev, value];
      } else {
        out[key] = value;
      }
    }
  }
  return out;
}

export function safeReturnPath(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (!(value.startsWith("/admin/accounting") || value.startsWith("/accountant"))) return fallback;
  return value;
}

export function withMessage(path: string, kind: "ok" | "error", message: string): string {
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.delete("ok");
  params.delete("error");
  params.set(kind, message.slice(0, 300));
  return `${base}?${params.toString()}`;
}

export function finish(path: string, kind: "ok" | "error", message: string): never {
  revalidatePath("/admin/accounting", "layout");
  revalidatePath("/accountant", "layout");
  redirect(withMessage(path, kind, message));
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message && !/prisma|invocation/i.test(e.message)) return e.message;
  return "The change could not be saved.";
}

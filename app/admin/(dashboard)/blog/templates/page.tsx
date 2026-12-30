import { redirect } from "next/navigation";
import { hasAdminAccess } from "@/lib/admin-auth";
import { ensureBlogArticleTemplates } from "@/lib/blog-article-templates-store";
import BlogTemplatesClient from "./templates-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Article Templates · Admin · BRIGHTLINE Photography",
  robots: { index: false, follow: false },
};

export default async function AdminBlogTemplatesPage() {
  const isAdmin = await hasAdminAccess();
  if (!isAdmin) redirect("/admin/login");

  const store = await ensureBlogArticleTemplates();
  return <BlogTemplatesClient initialStore={store} />;
}

import { adminLoginCookie } from "./lib/admin-login-cookie";

async function main() {
  const cookie = await adminLoginCookie("https://brightlinephotography.com");
  const res = await fetch("https://brightlinephotography.com/api/admin/r2/tools", {
    method: "POST",
    headers: {
      Cookie: cookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op: "mirotech-reorg-manifest" }),
  });
  const data = await res.json().catch(() => ({}));
  console.log(JSON.stringify({ status: res.status, ...data }, null, 2).slice(0, 4000));
}

main();

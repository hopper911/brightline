import type { AuthzActor } from "@/lib/shared/authz/roles";

/** Map authenticated admin session to Studio OS authz actor (Day 4). */
export function adminCrmActor(subjectId = "admin"): AuthzActor {
  return { role: "administrator", subjectId };
}

import type { AuthRole } from "@/services/api";

export function homeForRole(role: AuthRole) {
  if (role === "admin") return "/admin" as const;
  if (role === "driver") return "/driver" as const;
  return "/" as const;
}

export function canRoleAccessPath(role: AuthRole, pathname: string) {
  if (role === "driver") return pathname === "/driver";
  if (role === "admin") {
    return ["/admin", "/map", "/notifications", "/more"].includes(pathname);
  }
  return ["/", "/explore", "/routes", "/map", "/notifications", "/more"].includes(pathname);
}

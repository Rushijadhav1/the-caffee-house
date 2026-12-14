export type DisplayStaffRole = "OWNER" | "WAITER" | "KITCHEN"

export function displayStaffRole(role: DisplayStaffRole) {
  return role === "OWNER" ? "ADMIN" : role
}

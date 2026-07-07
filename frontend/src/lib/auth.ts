// Auth state — token + username + role/permission, kept in localStorage.
const TOKEN_KEY = "bi-platform.auth.token";
const USER_KEY = "bi-platform.auth.user";
const ROLE_KEY = "bi-platform.auth.role";
const PERM_KEY = "bi-platform.auth.perm";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function getUsername(): string | null {
  return localStorage.getItem(USER_KEY);
}
export function getRole(): string {
  return localStorage.getItem(ROLE_KEY) ?? "user";
}
export function getPermission(): string {
  return localStorage.getItem(PERM_KEY) ?? "view";
}
export function isAdmin(): boolean {
  return getRole() === "admin";
}
export function canEdit(): boolean {
  return isAdmin() || getPermission() === "edit";
}
export function setAuth(token: string, username: string, role: string, permission: string) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, username);
  localStorage.setItem(ROLE_KEY, role);
  localStorage.setItem(PERM_KEY, permission);
}
export function clearAuth() {
  [TOKEN_KEY, USER_KEY, ROLE_KEY, PERM_KEY].forEach((k) => localStorage.removeItem(k));
}
export function isLoggedIn(): boolean {
  return !!getToken();
}

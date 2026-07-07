// Which database the user chose to work on (after login, before building dashboards).
const KEY = "bi-platform.selectedDb";

export function getSelectedDb(): string | null {
  return localStorage.getItem(KEY);
}
export function setSelectedDb(db: string) {
  localStorage.setItem(KEY, db);
}
export function clearSelectedDb() {
  localStorage.removeItem(KEY);
}

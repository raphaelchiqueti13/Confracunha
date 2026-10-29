const API = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
export function getToken() { return localStorage.getItem("viva_token"); }
export function setSession(token, user) {
  localStorage.setItem("viva_token", token);
  localStorage.setItem("viva_user", JSON.stringify(user));
}
export function clearSession() {
  localStorage.removeItem("viva_token");
  localStorage.removeItem("viva_user");
}
export function getSavedUser() {
  try { return JSON.parse(localStorage.getItem("viva_user") || "null"); } catch { return null; }
}
export async function api(path, options = {}) {
  const headers = { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) };
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let response;
  try { response = await fetch(`${API}${path}`, { ...options, headers }); }
  catch { throw new Error("Não foi possível conectar ao VIVA+. Verifique se o servidor está em execução."); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir a solicitação.");
  return data;
}

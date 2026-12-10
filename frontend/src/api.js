const BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

function getOwnerId() {
  let id = localStorage.getItem("ownerId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("ownerId", id);
  }
  return id;
}

export function apiFetch(path, options = {}) {
  return fetch(BASE + path, {
    ...options,
    headers: { ...(options.headers || {}), "x-owner-id": getOwnerId() },
  });
}
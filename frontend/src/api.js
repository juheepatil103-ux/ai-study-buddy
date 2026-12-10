function getOwnerId() {
  let id = localStorage.getItem("ownerId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("ownerId", id);
  }
  return id;
}

export function apiFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), "x-owner-id": getOwnerId() },
  });
}
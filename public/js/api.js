const BASE = "/api";

async function post(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err);
  }
  return res.json();
}

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export const api = {
  analyze: (data) => post("/analyze", data),
  compare: (data) => post("/compare", data),
  bestMove: (data) => post("/best-move", data),
  opponent: (data) => post("/opponent", data),

  coaching: {
    create: (data) => post("/coaching/create", data),
    state: (id) => get(`/coaching/${id}/state`),
    move: (id, data) => post(`/coaching/${id}/move`, data),
    hint: (id, data) => post(`/coaching/${id}/hint`, data),
    explain: (id, data) => post(`/coaching/${id}/explain`, data),
  },
};

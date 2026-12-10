import { getStore } from "@netlify/blobs";

// Shared sign-up list for the Classroom 2 clinic sheet.
// GET    /api/bookings            -> { bookings: [...] }  (edit tokens removed)
// POST   /api/bookings            -> body { date, slot, name, mode } -> { booking, token }
// DELETE /api/bookings?id=...     -> header x-edit-token (the booker's) or x-admin-key (ADMIN_KEY env var)

const MAX_PER_DAY = 2;
const SLOTS = 4; // 10-11, 11-12, 1-2, 2-3
const CLASSES = {
  class2: ["2027-01-19", "2027-01-20", "2027-01-21", "2027-01-22",
           "2027-01-25", "2027-01-26", "2027-01-27", "2027-01-28", "2027-01-29"],
  class4: ["2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05",
           "2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12"],
};
// Wednesdays are the coordinator's work-from-home day: remote only.
const isWednesday = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 3; };
const MODES = ["Remote", "In person"];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const pub = (list) => list.map(({ token, ...b }) => b);

async function read(store, KEY) {
  const r = await store.getWithMetadata(KEY, { type: "json" });
  return r ? { list: r.data?.bookings || [], etag: r.etag } : { list: [], etag: null };
}

// Read-modify-write with an ETag check so simultaneous sign-ups can't overbook a day.
async function update(store, KEY, change) {
  for (let i = 0; i < 6; i++) {
    const { list, etag } = await read(store, KEY);
    const out = change(list);
    if (out.error) return out;
    const opts = etag ? { onlyIfMatch: etag } : { onlyIfNew: true };
    const res = await store.setJSON(KEY, { bookings: out.list }, opts);
    if (res.modified) return out;
    await new Promise((r) => setTimeout(r, 80 + Math.random() * 120));
  }
  return { error: "The sheet is busy. Please try again.", status: 503 };
}

export default async (req) => {
  const store = getStore({ name: "clinic-signup-class2", consistency: "strong" });
  const url = new URL(req.url);
  const cls = url.searchParams.get("class");
  if (!CLASSES[cls]) return json({ error: "Unknown classroom." }, 400);
  const KEY = `bookings-${cls}`;
  const DATES = CLASSES[cls];

  if (req.method === "GET") {
    const { list } = await read(store, KEY);
    return json({ bookings: pub(list) });
  }

  if (req.method === "POST") {
    let b;
    try { b = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
    const name = String(b.name || "").trim().replace(/\s+/g, " ").slice(0, 40);
    const date = String(b.date || "");
    const slot = Number(b.slot);
    const mode = String(b.mode || "");
    if (!name) return json({ error: "Please enter your name." }, 400);
    if (!DATES.includes(date)) return json({ error: "That date is not open for sign-up." }, 400);
    if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS) return json({ error: "Please choose a time." }, 400);
    if (!MODES.includes(mode)) return json({ error: "Please choose remote or in person." }, 400);
    if (isWednesday(date) && mode !== "Remote") return json({ error: "Wednesday clinics are remote only." }, 400);

    const booking = {
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      date, slot, name, mode,
      at: new Date().toISOString(),
    };
    const out = await update(store, KEY, (list) => {
      const day = list.filter((x) => x.date === date);
      if (day.length >= MAX_PER_DAY) return { error: "This day already has 2 clinics. Please pick another day.", status: 409 };
      if (day.some((x) => x.slot === slot)) return { error: "That time was just taken. Please choose another.", status: 409 };
      return { list: [...list, booking] };
    });
    if (out.error) return json({ error: out.error, bookings: pub((await read(store, KEY)).list) }, out.status || 400);
    const { token, ...shown } = booking;
    return json({ booking: shown, token, bookings: pub(out.list) }, 201);
  }

  if (req.method === "DELETE") {
    const id = url.searchParams.get("id");
    const token = req.headers.get("x-edit-token");
    const admin = req.headers.get("x-admin-key");
    const isAdmin = !!process.env.ADMIN_KEY && admin === process.env.ADMIN_KEY;
    const out = await update(store, KEY, (list) => {
      const hit = list.find((x) => x.id === id);
      if (!hit) return { error: "That sign-up was already removed.", status: 404 };
      if (!isAdmin && hit.token !== token) return { error: "Only the person who signed up (or the classroom) can remove this.", status: 403 };
      return { list: list.filter((x) => x.id !== id) };
    });
    if (out.error) return json({ error: out.error, bookings: pub((await read(store, KEY)).list) }, out.status || 400);
    return json({ bookings: pub(out.list) });
  }

  return json({ error: "Method not allowed." }, 405);
};

export const config = { path: "/api/bookings" };

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ToastProvider } from "./context/ToastContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { OfflineProvider } from "./context/OfflineContext.jsx";
import App from "./App.jsx";
import { activeLocalKey, cache, meta, outbox, resetDbForTests } from "./lib/idb.js";

const USER = { id: 1, name: "Demo User", email: "demo@timelog.test", avatar_url: null, created_at: "2026-01-01" };
const CATS = [{ id: 3, name: "Study", color: "#f6d94c", session_count: 0, total_seconds: 0 }];
const SUMMARY = { range: { start: "2026-12-20", end: "2026-12-20" }, total_seconds: 0, previous_total_seconds: 0, session_count: 0, by_category: [] };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

let offline = false;
let calls = [];
let serverActive = null;
const setOnline = (v) => {
  offline = !v;
  Object.defineProperty(navigator, "onLine", { value: v, configurable: true });
  window.dispatchEvent(new Event(v ? "online" : "offline"));
};

beforeEach(async () => {
  await resetDbForTests();
  localStorage.setItem("ontrack_token", "tok");
  location.hash = "#/dashboard";
  offline = false;
  calls = [];
  serverActive = null;
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const method = init.method || "GET";
    const path = String(url).replace(/^\/api/, "").split("?")[0];
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, body });
    if (offline) throw new TypeError("Failed to fetch");
    if (method === "GET" && path === "/auth/me") return json({ user: USER });
    if (method === "GET" && path === "/categories") return json({ data: CATS });
    if (method === "GET" && path === "/sessions/active") return json({ data: serverActive });
    if (method === "DELETE" && /^\/sessions\/\d+$/.test(path)) { serverActive = null; return new Response(null, { status: 204 }); }
    if (method === "GET" && path === "/sessions") return json({ data: [], meta: { page: 1, per_page: 10, total: 0, total_pages: 1 } });
    if (method === "GET" && path === "/summary") return json(SUMMARY);
    if (method === "POST" && path === "/sessions") return json({ data: { id: 99 } }, 201);
    return json({ error: { message: "tak terduga " + method + " " + path } }, 500);
  });
});
afterEach(() => cleanup());

const renderApp = () =>
  render(
    <ToastProvider>
      <AuthProvider>
        <OfflineProvider>
          <App />
        </OfflineProvider>
      </AuthProvider>
    </ToastProvider>,
  );

describe("Dashboard offline end-to-end", () => {
  it("Start offline -> Stop offline -> isi deskripsi -> online -> tersinkron dengan 1 POST idempoten", async () => {
    renderApp();
    await screen.findByText(/Halo, Demo/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Start" }).disabled).toBe(false));

    // --- putus koneksi, lalu Start
    setOnline(false);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByText(/Sesi berjalan \(offline/);
    const local = await meta.get(activeLocalKey(USER.id));
    expect(local.category_id).toBe(3);
    expect(calls.some((c) => c.method === "POST" && c.path === "/sessions/start")).toBe(false);

    // --- Stop offline: dialog deskripsi muncul, sesi masuk antrean (ditahan)
    await new Promise((r) => setTimeout(r, 1100)); // pastikan durasi > 0
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    const dialog = await screen.findByRole("dialog");
    const queued = await outbox.all(USER.id);
    expect(queued).toHaveLength(1);
    expect(queued[0].hold).toBe(true);
    expect(await meta.get(activeLocalKey(USER.id))).toBeNull();
    expect(screen.getByText(/1 sesi tersimpan di perangkat/)).toBeTruthy(); // banner offline

    // --- isi deskripsi lalu simpan
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "belajar Matdis" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan sesi" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const afterSave = (await outbox.all(USER.id))[0];
    expect(afterSave.hold).toBe(false);
    expect(afterSave.payload.description).toBe("belajar Matdis");
    expect(calls.filter((c) => c.method === "POST" && c.path === "/sessions")).toHaveLength(0); // masih offline

    // --- kembali online: tersinkron otomatis
    setOnline(true);
    await waitFor(async () => expect(await outbox.all(USER.id)).toHaveLength(0), { timeout: 4000 });
    const posts = calls.filter((c) => c.method === "POST" && c.path === "/sessions");
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toMatchObject({ category_id: 3, description: "belajar Matdis", client_uuid: queued[0].uuid });
    expect(Date.parse(posts[0].body.ended_at)).toBeGreaterThan(Date.parse(posts[0].body.started_at));
  });

  it("refresh saat offline: timer lokal yang berjalan dipulihkan dan app tetap terbuka (profil dari cache)", async () => {
    renderApp();
    await screen.findByText(/Halo, Demo/);
    await waitFor(() => expect(screen.getByRole("button", { name: "Start" }).disabled).toBe(false));
    setOnline(false);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByText(/Sesi berjalan \(offline/);
    cleanup();

    // "reload" tab saat masih offline
    renderApp();
    await screen.findByText(/Halo, Demo/); // /auth/me dilayani dari cache
    await screen.findByText(/Sesi berjalan \(offline/);
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
  });

  it("tombol Kategori baru dinonaktifkan saat offline", async () => {
    renderApp();
    await screen.findByText(/Halo, Demo/);
    setOnline(false);
    await waitFor(() => expect(screen.getByRole("button", { name: "Kategori baru" }).disabled).toBe(true));
  });
});

const yesterday = () => {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

describe("skenario offline lainnya", () => {
  it("timer milik server dihentikan saat offline -> replace_active, lalu sinkron: POST lalu DELETE sesi aktif", async () => {
    serverActive = {
      id: 7, category_id: 3, category_name: "Study", category_color: "#f6d94c", description: null,
      started_at: new Date(Date.now() - 3600_000).toISOString(), ended_at: null, duration_seconds: null, is_active: true,
    };
    renderApp();
    await screen.findByText(/Halo, Demo/);
    await screen.findByRole("button", { name: "Stop" });

    setOnline(false);
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    const dialog = await screen.findByRole("dialog");
    const [queued] = await outbox.all(USER.id);
    expect(queued).toMatchObject({ kind: "replace_active", serverId: 7, hold: true });
    expect(calls.some((c) => c.method === "POST" && c.path === "/sessions/stop")).toBe(false);

    fireEvent.click(within(dialog).getByRole("button", { name: "Lewati" })); // tanpa deskripsi
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(async () => expect((await outbox.get(queued.uuid))?.hold ?? false).toBe(false));

    calls.length = 0;
    setOnline(true);
    await waitFor(async () => expect(await outbox.all(USER.id)).toHaveLength(0), { timeout: 4000 });
    const seq = calls.filter((c) => c.path.startsWith("/sessions") && !(c.method === "GET" && c.path === "/sessions")).map((c) => `${c.method} ${c.path}`);
    // cek aktif -> kirim sesi lengkap -> hapus sesi aktif lama -> segarkan cache sesi aktif
    expect(seq.slice(-4)).toEqual(["GET /sessions/active", "POST /sessions", "DELETE /sessions/7", "GET /sessions/active"]);
    expect(seq.filter((x) => x === "POST /sessions")).toHaveLength(1);
    expect(seq.filter((x) => x === "DELETE /sessions/7")).toHaveLength(1);
    // cache "sesi aktif" tidak boleh tertinggal berisi sesi lama
    await waitFor(async () => expect((await cache.get("/api/sessions/active")).data.data).toBeNull());
  });

  it("riwayat menampilkan sesi yang ditolak server dan bisa dibuang", async () => {
    await outbox.add({
      uuid: "11111111-1111-4111-8111-111111111111", userId: USER.id, kind: "create",
      payload: { category_id: 3, description: "kemarin", started_at: new Date(Date.now() - 7200_000).toISOString(), ended_at: new Date(Date.now() - 3600_000).toISOString(), client_uuid: "11111111-1111-4111-8111-111111111111" },
      label: { category_name: "Study", category_color: "#f6d94c" }, error: "Kategori tidak ditemukan.",
    });
    location.hash = "#/riwayat";
    renderApp();
    await screen.findByText(/Ditolak server: Kategori tidak ditemukan\./);
    expect(screen.getByText(/1 sesi gagal disinkronkan/)).toBeTruthy(); // banner

    fireEvent.click(screen.getByRole("button", { name: /Buang sesi Study/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Buang sesi" }));
    await waitFor(() => expect(screen.queryByText(/Ditolak server/)).toBeNull());
    expect(await outbox.all(USER.id)).toHaveLength(0);
  });

  it("tambah sesi manual saat offline disimpan ke antrean dan terkirim setelah online", async () => {
    location.hash = "#/riwayat";
    renderApp();
    await screen.findByRole("heading", { name: "Riwayat sesi" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Tambah sesi manual" }).disabled).toBe(false));

    setOnline(false);
    fireEvent.click(screen.getByRole("button", { name: "Tambah sesi manual" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Tanggal"), { target: { value: yesterday() } });
    fireEvent.change(within(dialog).getByLabelText("Mulai"), { target: { value: "08:00" } });
    fireEvent.change(within(dialog).getByLabelText("Selesai"), { target: { value: "09:30" } });
    fireEvent.change(within(dialog).getByLabelText(/Deskripsi/), { target: { value: "kerja kelompok" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan sesi" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await screen.findByText("Menunggu sinkron");
    const [queued] = await outbox.all(USER.id);
    expect(queued.payload).toMatchObject({ category_id: 3, description: "kerja kelompok" });
    expect((Date.parse(queued.payload.ended_at) - Date.parse(queued.payload.started_at)) / 60000).toBe(90);

    calls.length = 0; // percobaan POST saat offline ikut tercatat oleh mock; hitung hanya setelah online
    setOnline(true);
    await waitFor(async () => expect(await outbox.all(USER.id)).toHaveLength(0), { timeout: 4000 });
    expect(calls.filter((c) => c.method === "POST" && c.path === "/sessions")).toHaveLength(1);
  });

  it("manual offline dengan jam selesai sebelum mulai ditolak di perangkat (tidak masuk antrean)", async () => {
    location.hash = "#/riwayat";
    renderApp();
    await screen.findByRole("heading", { name: "Riwayat sesi" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Tambah sesi manual" }).disabled).toBe(false));
    setOnline(false);
    fireEvent.click(screen.getByRole("button", { name: "Tambah sesi manual" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Tanggal"), { target: { value: yesterday() } });
    fireEvent.change(within(dialog).getByLabelText("Mulai"), { target: { value: "10:00" } });
    fireEvent.change(within(dialog).getByLabelText("Selesai"), { target: { value: "09:00" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan sesi" }));
    await within(dialog).findByText(/Waktu selesai harus setelah waktu mulai/);
    expect(await outbox.all(USER.id)).toHaveLength(0);
  });
});

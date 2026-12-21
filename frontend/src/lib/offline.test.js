import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, primeCache } from "./api.js";
import { activeLocalKey, cache, clearUserData, meta, outbox, resetDbForTests } from "./idb.js";
import { syncOutbox } from "./sync.js";

const USER = 1;

/** Respons JSON bergaya backend. */
const json = (data, status = 200) => new Response(status === 204 ? null : JSON.stringify(data), { status });
const apiError = (status, message, fields) => json({ error: { message, fields } }, status);
const networkDown = () => {
  throw new TypeError("Failed to fetch");
};

/** Pasang fetch palsu; handler menerima (method, path, body). */
function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const method = init.method || "GET";
    const path = String(url).replace(/^\/api/, "");
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, body });
    return handler(method, path, body);
  });
  return calls;
}

const item = (uuid, extra = {}) => ({
  uuid,
  userId: USER,
  kind: "create",
  payload: {
    category_id: 3,
    description: null,
    started_at: "2026-12-20T03:00:00.000Z",
    ended_at: "2026-12-20T04:00:00.000Z",
    client_uuid: uuid,
  },
  label: { category_name: "Study", category_color: "#f6d94c" },
  createdAt: `2026-12-20T05:00:0${uuid.slice(-1)}.000Z`,
  ...extra,
});

beforeEach(async () => {
  await resetDbForTests();
});

describe("outbox (IndexedDB)", () => {
  it("menyimpan item dan hanya mengembalikan milik pengguna yang sama, urut waktu", async () => {
    await outbox.add(item("b2"));
    await outbox.add(item("a1"));
    await outbox.add(item("c3", { userId: 99 }));

    const mine = await outbox.all(USER);
    expect(mine.map((i) => i.uuid)).toEqual(["a1", "b2"]);
  });

  it("update menggabungkan field dan mengembalikan false jika item tidak ada", async () => {
    await outbox.add(item("a1"));
    expect(await outbox.update("a1", { hold: true })).toBe(true);
    expect((await outbox.get("a1")).hold).toBe(true);
    expect((await outbox.get("a1")).payload.category_id).toBe(3);
    expect(await outbox.update("tidak-ada", { hold: false })).toBe(false);
  });

  it("releaseHolds melepas semua item yang ditahan", async () => {
    await outbox.add(item("a1", { hold: true }));
    await outbox.add(item("b2", { hold: true }));
    await outbox.releaseHolds(USER);
    const all = await outbox.all(USER);
    expect(all.every((i) => i.hold === false)).toBe(true);
  });

  it("clearUserData menghapus cache tetapi mempertahankan antrean dan timer lokal", async () => {
    await cache.put("/api/categories", { data: [] });
    await meta.set(activeLocalKey(USER), { client_uuid: "x" });
    await meta.set("lainnya", 1);
    await outbox.add(item("a1"));

    await clearUserData();

    expect(await cache.get("/api/categories")).toBeNull();
    expect(await meta.get("lainnya")).toBeNull();
    expect(await meta.get(activeLocalKey(USER))).toEqual({ client_uuid: "x" });
    expect(await outbox.all(USER)).toHaveLength(1);
  });
});

describe("api: cache GET saat offline", () => {
  it("menyimpan respons GET dan memakainya ketika jaringan putus", async () => {
    mockFetch(() => json({ data: [{ id: 1, name: "Study" }] }));
    await api.get("/categories");
    await vi.waitFor(async () => expect(await cache.get("/api/categories")).not.toBeNull());

    mockFetch(networkDown);
    const offline = await api.get("/categories");
    expect(offline.data[0].name).toBe("Study");
  });

  it("membedakan query yang berbeda (tiap halaman punya cache sendiri)", async () => {
    mockFetch((m, path) => json({ page: path }));
    await api.get("/sessions", { page: 1 });
    await api.get("/sessions", { page: 2 });
    await vi.waitFor(async () => expect(await cache.get("/api/sessions?page=2")).not.toBeNull());

    mockFetch(networkDown);
    expect((await api.get("/sessions", { page: 1 })).page).toBe("/sessions?page=1");
    expect((await api.get("/sessions", { page: 2 })).page).toBe("/sessions?page=2");
  });

  it("GET tanpa salinan tersimpan gagal dengan ApiError status 0", async () => {
    mockFetch(networkDown);
    await expect(api.get("/summary")).rejects.toMatchObject({ name: "Error", status: 0 });
  });

  it("opsi fresh melewati cache sehingga sinkronisasi tidak tertipu data lama", async () => {
    await primeCache("/sessions/active", { data: { id: 5 } });
    mockFetch(networkDown);
    await expect(api.get("/sessions/active", undefined, { fresh: true })).rejects.toBeInstanceOf(ApiError);
    expect((await api.get("/sessions/active")).data.id).toBe(5);
  });

  it("perubahan data (POST) tidak dipalsukan saat offline", async () => {
    mockFetch(networkDown);
    const err = await api.post("/categories", { name: "x" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });

  it("error server (mis. 422) tidak diganti dengan data cache", async () => {
    await primeCache("/sessions/active", { data: null });
    mockFetch(() => apiError(500, "Server error"));
    await expect(api.get("/sessions/active")).rejects.toMatchObject({ status: 500 });
  });
});

describe("sinkronisasi outbox", () => {
  it("mengirim sesi offline dengan client_uuid lalu mengosongkan antrean", async () => {
    await outbox.add(item("a1"));
    const calls = mockFetch(() => json({ data: { id: 10 } }, 201));

    const result = await syncOutbox(USER);

    expect(result).toEqual({ synced: 1, failed: 0, stopped: false });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/sessions" });
    expect(calls[0].body.client_uuid).toBe("a1");
    expect(await outbox.all(USER)).toHaveLength(0);
  });

  it("kirim ulang yang sudah ada di server (idempoten) tetap dianggap berhasil", async () => {
    await outbox.add(item("a1"));
    mockFetch(() => json({ data: { id: 10 } }, 200));
    expect((await syncOutbox(USER)).synced).toBe(1);
    expect(await outbox.all(USER)).toHaveLength(0);
  });

  it("berhenti dan mempertahankan antrean saat koneksi masih putus", async () => {
    await outbox.add(item("a1"));
    await outbox.add(item("b2"));
    mockFetch(networkDown);

    const result = await syncOutbox(USER);

    expect(result.stopped).toBe(true);
    expect(result.synced).toBe(0);
    expect(await outbox.all(USER)).toHaveLength(2);
  });

  it("berhenti pada error 5xx dan mencoba lagi nanti (item tidak ditandai gagal)", async () => {
    await outbox.add(item("a1"));
    mockFetch(() => apiError(500, "Server error"));
    expect((await syncOutbox(USER)).stopped).toBe(true);
    expect((await outbox.get("a1")).error).toBeUndefined();
  });

  it("menandai item yang ditolak server (422) dan melanjutkan ke item berikutnya", async () => {
    await outbox.add(item("a1"));
    await outbox.add(item("b2"));
    mockFetch((m, p, body) =>
      body.client_uuid === "a1"
        ? apiError(422, "Data tidak valid", { category_id: "Kategori tidak ditemukan." })
        : json({ data: { id: 11 } }, 201),
    );

    const result = await syncOutbox(USER);

    expect(result).toEqual({ synced: 1, failed: 1, stopped: false });
    const left = await outbox.all(USER);
    expect(left.map((i) => i.uuid)).toEqual(["a1"]);
    expect(left[0].error).toBe("Kategori tidak ditemukan.");
  });

  it("tidak mengirim item yang ditahan maupun yang sudah ditandai gagal", async () => {
    await outbox.add(item("a1", { hold: true }));
    await outbox.add(item("b2", { error: "ditolak" }));
    const calls = mockFetch(() => json({ data: {} }, 201));

    const result = await syncOutbox(USER);

    expect(calls).toHaveLength(0);
    expect(result.synced).toBe(0);
    expect(await outbox.all(USER)).toHaveLength(2);
  });

  it("tidak pernah mengirim antrean milik akun lain", async () => {
    await outbox.add(item("a1", { userId: 99 }));
    const calls = mockFetch(() => json({ data: {} }, 201));
    await syncOutbox(USER);
    expect(calls).toHaveLength(0);
    expect(await outbox.all(99)).toHaveLength(1);
  });

  it("replace_active: kirim sesi lengkap lalu hapus sesi aktif di server", async () => {
    await outbox.add(item("a1", { kind: "replace_active", serverId: 7 }));
    const calls = mockFetch((method, path) => {
      if (method === "GET" && path === "/sessions/active") return json({ data: { id: 7 } });
      if (method === "POST") return json({ data: { id: 12 } }, 201);
      return json(null, 204);
    });

    const result = await syncOutbox(USER);

    expect(result.synced).toBe(1);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /sessions/active", "POST /sessions", "DELETE /sessions/7"]);
    expect(await outbox.all(USER)).toHaveLength(0);
  });

  it("replace_active: jika sesi sudah diselesaikan di perangkat lain, tidak menggandakan atau menghapus", async () => {
    await outbox.add(item("a1", { kind: "replace_active", serverId: 7 }));
    const calls = mockFetch(() => json({ data: null })); // tidak ada sesi aktif lagi

    const result = await syncOutbox(USER);

    expect(result.synced).toBe(0);
    expect(calls.map((c) => c.method)).toEqual(["GET"]);
    expect(await outbox.all(USER)).toHaveLength(0);
  });
});

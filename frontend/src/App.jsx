import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "./context/AuthContext.jsx";
import { CategoryProvider } from "./context/CategoryContext.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import History from "./pages/History.jsx";
import Categories from "./pages/Categories.jsx";
import Profile from "./pages/Profile.jsx";
import OfflineBanner from "./components/OfflineBanner.jsx";

const VIEWS = [
  { id: "dashboard", label: "Dashboard", Component: Dashboard },
  { id: "riwayat", label: "Riwayat sesi", Component: History },
  { id: "kategori", label: "Kategori", Component: Categories },
  { id: "profil", label: "Profil", Component: Profile },
];

function readView() {
  const id = window.location.hash.replace(/^#\/?/, "");
  return VIEWS.some((v) => v.id === id) ? id : "dashboard";
}

export default function App() {
  const { user, booting, logout } = useAuth();
  const [view, setView] = useState(readView);
  const mainRef = useRef(null);

  useEffect(() => {
    const onHash = () => setView(readView());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = useCallback((id) => {
    window.location.hash = `/${id}`;
    // Pindahkan fokus ke konten agar pengguna keyboard/pembaca layar tahu halaman berganti.
    requestAnimationFrame(() => mainRef.current?.focus());
  }, []);

  if (booting) {
    return (
      <div className="grid min-h-screen place-items-center" role="status">
        <p className="text-lg font-medium">Memuat OnTrack…</p>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  const current = VIEWS.find((v) => v.id === view) ?? VIEWS[0];
  const Page = current.Component;

  return (
    <CategoryProvider>
      <a
        href="#konten"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        Lewati ke konten
      </a>
      <div className="p-2 min-[821px]:p-7">
        <div className="mx-auto grid min-h-[calc(100dvh-56px)] max-w-[1320px] grid-cols-[200px_minmax(0,1fr)] gap-[22px] rounded-[34px] border-2 border-ink p-[14px] max-[820px]:min-h-[calc(100dvh-16px)] max-[820px]:grid-cols-1 max-[820px]:grid-rows-[auto_1fr] max-[820px]:gap-3 max-[820px]:rounded-[24px] max-[820px]:p-2">
          <aside className="flex flex-col gap-1 rounded-3xl bg-ink px-[14px] py-6 text-[#ddd] max-[820px]:grid max-[820px]:grid-cols-[1fr_auto] max-[820px]:items-center max-[820px]:gap-x-2 max-[820px]:gap-y-2.5 max-[820px]:rounded-[20px] max-[820px]:p-3">
            <div className="mb-[26px] px-2.5 text-[27px] font-bold tracking-[-0.03em] text-white max-[820px]:col-start-1 max-[820px]:row-start-1 max-[820px]:mb-0 max-[820px]:px-1 max-[820px]:text-2xl">
              OnTrack
            </div>
            <nav
              aria-label="Menu utama"
              className="contents max-[820px]:col-span-2 max-[820px]:row-start-2 max-[820px]:flex max-[820px]:gap-1 max-[820px]:overflow-x-auto max-[820px]:[scrollbar-width:none]"
            >
              <span className="mb-1 px-2.5 text-sm text-[#a8a8a8] max-[820px]:hidden">Menu</span>
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="nav on-dark max-[820px]:w-auto max-[820px]:flex-1 max-[820px]:justify-center max-[820px]:px-2 max-[820px]:py-2 max-[820px]:text-[13px] max-[820px]:whitespace-nowrap"
                  aria-current={v.id === current.id ? "page" : undefined}
                  onClick={() => go(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </nav>
            <button
              type="button"
              className="nav on-dark mt-auto max-[820px]:col-start-2 max-[820px]:row-start-1 max-[820px]:mt-0 max-[820px]:w-auto max-[820px]:rounded-full max-[820px]:border max-[820px]:border-[#444] max-[820px]:px-3.5 max-[820px]:py-1.5 max-[820px]:text-[13px]"
              onClick={logout}
            >
              Logout
            </button>
          </aside>

          <main id="konten" ref={mainRef} tabIndex={-1} className="min-w-0 py-2 pr-2 outline-none max-[820px]:px-1 max-[820px]:pt-1 max-[820px]:pb-2">
            <OfflineBanner />
            <Page key={current.id} />
          </main>
        </div>
      </div>
    </CategoryProvider>
  );
}

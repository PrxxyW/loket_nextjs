"use client";

import { useEffect, useRef, useState } from "react";

type Counter = {
  id: number;
  name: string;
};

type RoleSwitcherProps = {
  role: "ADMIN" | "LAYANAN_PUBLIK" | "PERMINTAAN_DATA" | null;
  counterId?: number | null;
  isAdmin?: boolean;
  isSubstitute?: boolean;
  labelOverride?: string;
  gradientOverride?: string;
  icon?: string;
};

const ROLE_GRADIENT: Record<string, string> = {
  null: "from-zinc-500 to-zinc-700",
  ADMIN: "from-blue-500 to-indigo-600",
  LAYANAN_PUBLIK: "from-amber-500 to-orange-600",
  PERMINTAAN_DATA: "from-emerald-500 to-teal-600",
};

const ROLE_LABEL: Record<string, string> = {
  null: "Tanpa Penugasan",
  ADMIN: "Administrator",
  LAYANAN_PUBLIK: "Layanan Publik",
  PERMINTAAN_DATA: "Permintaan Data",
};

export default function RoleSwitcher({
  role,
  counterId = null,
  isAdmin = false,
  isSubstitute = false,
  labelOverride,
  gradientOverride,
  icon,
}: RoleSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [counters, setCounters] = useState<Counter[]>([]);
  const [loadingCounters, setLoadingCounters] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const gradient =
    gradientOverride ??
    ROLE_GRADIENT[String(role)] ??
    "from-zinc-500 to-zinc-700";
  const baseLabel =
    labelOverride ?? ROLE_LABEL[String(role)] ?? role ?? "Tanpa Penugasan";
  const displayLabel = `${baseLabel}${isSubstitute ? " · Pengganti" : ""}`;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || counters.length > 0) return;
    let active = true;
    const loadCounters = async () => {
      setLoadingCounters(true);
      try {
        const res = await fetch("/api/counters", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { counters?: Counter[] };
        if (active) {
          setCounters(data.counters ?? []);
        }
      } finally {
        if (active) {
          setLoadingCounters(false);
        }
      }
    };
    void loadCounters();
    return () => {
      active = false;
    };
  }, [open, counters.length]);

  const handleSwitch = async (
    targetRole: "ADMIN" | "LAYANAN_PUBLIK" | "PERMINTAAN_DATA" | "DEFAULT",
    targetCounterId?: number,
  ) => {
    if (switching) return;
    setError(null);
    setSwitching(true);
    try {
      const res = await fetch("/api/auth/switch-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: targetRole,
          ...(targetCounterId !== undefined
            ? { counterId: targetCounterId }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Gagal mengganti role.");
        setSwitching(false);
        return;
      }
      window.location.href = data.redirect ?? "/";
    } catch {
      setError("Gagal mengganti role.");
      setSwitching(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen((prev) => !prev);
        }}
        disabled={switching}
        className={`flex items-center gap-1.5 rounded-xl bg-gradient-to-r ${gradient} px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-70`}
        title="Pilih mode petugas / pengganti"
      >
        {icon ? <span className="text-sm">{icon}</span> : null}
        <span>{switching ? "Mengalihkan..." : displayLabel}</span>
        <svg
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={2.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19.5 8.25l-7.5 7.5-7.5-7.5"
          />
        </svg>
      </button>

      {open ? (
        <div className="absolute left-0 top-full z-50 mt-2 w-64 rounded-2xl border border-zinc-200 bg-white p-2 shadow-xl">
          {isAdmin ? (
            <>
              <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                Mode Admin
              </p>

              <button
                type="button"
                disabled={switching}
                onClick={() => void handleSwitch("ADMIN")}
                className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                  role === "ADMIN"
                    ? "bg-blue-50 text-blue-700"
                    : "text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-blue-500" />
                  Administrator
                </span>
                {role === "ADMIN" ? (
                  <span className="text-[10px] font-bold text-blue-600">
                    Aktif
                  </span>
                ) : null}
              </button>

              <div className="my-2 border-t border-zinc-100" />
            </>
          ) : isSubstitute ? (
            <>
              <button
                type="button"
                disabled={switching}
                onClick={() => void handleSwitch("DEFAULT")}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
              >
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-zinc-400" />
                  Kembali ke Tugas Asli
                </span>
              </button>

              <div className="my-2 border-t border-zinc-100" />
            </>
          ) : null}

          <p className="px-2.5 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
            Petugas / Pengganti
          </p>

          <div>
            {loadingCounters ? (
              <p className="px-2.5 py-1.5 text-[11px] text-zinc-400">
                Memuat daftar loket...
              </p>
            ) : counters.length > 0 ? (
              <div className="flex flex-col gap-0.5">
                {counters.map((counter) => {
                  const isActiveCounter =
                    role === "LAYANAN_PUBLIK" &&
                    isSubstitute &&
                    counterId === counter.id;
                  return (
                    <button
                      key={counter.id}
                      type="button"
                      disabled={switching}
                      onClick={() =>
                        void handleSwitch("LAYANAN_PUBLIK", counter.id)
                      }
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                        isActiveCounter
                          ? "bg-amber-50 text-amber-800"
                          : "text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-amber-500" />
                        {counter.name}
                      </span>
                      {isActiveCounter ? (
                        <span className="text-[10px] font-bold text-amber-700">
                          Aktif
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-400">
                          Pengganti
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="px-2.5 py-1.5 text-[11px] text-zinc-400">
                Belum ada loket tersedia.
              </p>
            )}
          </div>

          {error ? (
            <p className="mt-2 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

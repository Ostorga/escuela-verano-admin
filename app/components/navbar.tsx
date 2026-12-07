"use client";

import { useState } from "react";
import { GraduationCap, LoaderCircle, LogOut, Menu } from "lucide-react";
import { useAuth } from "./auth-provider";

type NavbarProps = {
  onToggleMenu: () => void;
};

export default function Navbar({ onToggleMenu }: NavbarProps) {
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOut();
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
      setSignOutError("No se pudo cerrar sesión. Inténtalo de nuevo.");
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] text-[var(--secondary)]">
      <div className="mx-auto flex h-[76px] max-w-[1600px] items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <button onClick={onToggleMenu} className="rounded-lg p-2 hover:bg-[var(--page)] xl:hidden" aria-label="Abrir menú"><Menu size={21} aria-hidden="true" /></button>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--page)] text-[var(--primary)]"><GraduationCap size={23} aria-hidden="true" /></div>
          <div>
            <p className="text-[18px] font-bold tracking-tight">Verano<span className="font-normal">Admin</span></p>
            <p className="text-[13px] text-[var(--secondary)]">Panel de administración</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-full bg-[var(--page)] px-3 py-2 text-xs text-[var(--secondary)] sm:flex">
            <span className="h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden="true" /> Ciclo de verano 2026
          </div>
          <div className="hidden h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--secondary)] text-xs font-semibold text-[var(--surface)] sm:flex" aria-hidden="true">EBV</div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--page)] px-2.5 text-xs font-semibold text-[var(--secondary)] transition hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
            aria-label="Cerrar sesión"
          >
            {signingOut ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <LogOut size={15} aria-hidden="true" />}
            <span className="hidden sm:inline">{signingOut ? "Saliendo..." : "Cerrar sesión"}</span>
          </button>
        </div>
      </div>
      {signOutError && (
        <p className="absolute right-4 top-full mt-2 rounded-lg border border-[var(--danger)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--danger)] shadow-md" role="alert">
          {signOutError}
        </p>
      )}
    </header>
  );
}

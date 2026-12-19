"use client";
import { usePathname } from "next/navigation";

export default function MenuExtra() {
  const p = usePathname() || "";
  if (!p.startsWith("/app")) return null;
  const s = { background: "var(--accent)", color: "var(--bg)", borderRadius: 99, padding: "6px 12px", fontSize: 12, fontWeight: 700, textDecoration: "none", boxShadow: "0 2px 8px rgba(0,0,0,.4)" };
  return (
    <div style={{ position: "fixed", right: 12, bottom: 12, display: "flex", gap: 6, zIndex: 50 }}>
      <a href="/app/painel" style={s}>Painel</a>
      <a href="/app/equipamentos" style={s}>Equipamentos</a>
    </div>
  );
}

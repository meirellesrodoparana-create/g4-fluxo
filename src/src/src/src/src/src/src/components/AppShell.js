"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

const TEMAS = [
  { id: "claro", label: "Claro" },
  { id: "escuro", label: "Escuro" },
  { id: "azul", label: "Azul" },
];

function SeletorTema() {
  const [tema, setTema] = useState("escuro");

  useEffect(() => {
    const salvo = window.localStorage.getItem("g4_tema") || "escuro";
    setTema(salvo);
    document.documentElement.setAttribute("data-theme", salvo);
  }, []);

  function escolher(id) {
    setTema(id);
    document.documentElement.setAttribute("data-theme", id);
    window.localStorage.setItem("g4_tema", id);
  }

  return (
    <div className="flex gap-1 p-1 rounded-lg" style={{ background: "var(--bg)" }}>
      {TEMAS.map((t) => (
        <button
          key={t.id}
          onClick={() => escolher(t.id)}
          className="flex-1 py-1 rounded-md text-[10px] font-semibold"
          style={{
            background: tema === t.id ? "var(--accent)" : "transparent",
            color: tema === t.id ? "var(--bg)" : "var(--muted)",
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

const ITENS = [
  { href: "/app", label: "Projetos", icone: "⌗" },
  { href: "/app/painel", label: "Painel", icone: "📊" },
  { href: "/app/propostas", label: "Propostas", icone: "📝" },
  { href: "/app/chat", label: "Chat", icone: "💬" },
  { href: "/app/cliente", label: "Clientes", icone: "👤" },
  { href: "/app/fatura", label: "Fatura", icone: "🧾" },
  { href: "/app/equipamentos", label: "Equipamentos", icone: "🔧" },
  { href: "/app/calculadoras/residencial", label: "Calc. Solar", icone: "☀" },
  { href: "/app/calculadoras/off-grid", label: "Calc. Off-grid", icone: "🔋" },
  { href: "/app/calculadoras/bombeamento", label: "Calc. Bombeamento", icone: "💧" },
];

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [perfil, setPerfil] = useState(null);
  const [empresa, setEmpresa] = useState(null);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data: perfilRow } = await supabase
        .from("usuarios")
        .select("id, nome, tipo, empresa_id")
        .eq("id", session.user.id)
        .single();
      if (!ativo) return;
      setPerfil(perfilRow || null);
      if (perfilRow?.empresa_id) {
        const { data: empresaRow } = await supabase
          .from("empresas")
          .select("nome_fantasia, logo_url, cor_primaria")
          .eq("id", perfilRow.empresa_id)
          .single();
        if (ativo) setEmpresa(empresaRow || null);
      }
    }
    carregar();
    return () => {
      ativo = false;
    };
  }, []);

  async function sair() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  const corAccent = empresa?.cor_primaria || null;
  const nomeExibido = empresa?.nome_fantasia || "G4 Fluxo";
  let itens = ITENS;
  if (perfil?.tipo === "admin") itens = [...ITENS, { href: "/app/gestao", label: "Gestao", icone: "🛠" }];
  if (perfil?.tipo === "empresa") itens = [...ITENS, { href: "/app/integrador", label: "Portal Integrador", icone: "📱" }];

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: "var(--bg)",
        ...(corAccent ? { "--accent": corAccent } : {}),
      }}
    >
      <aside
        className="flex flex-col"
        style={{
          width: 220,
          flexShrink: 0,
          borderRight: "1px solid var(--border)",
          padding: 16,
          gap: 16,
        }}
      >
        <div className="flex items-center gap-2 mb-2" style={{ minHeight: 32 }}>
          {empresa?.logo_url ? (
            <img
              src={empresa.logo_url}
              alt={nomeExibido}
              style={{ height: 28, maxWidth: 180, objectFit: "contain" }}
            />
          ) : (
            <span className="font-bold text-lg" style={{ color: "var(--text)" }}>
              {nomeExibido}
            </span>
          )}
        </div>

        <nav className="flex flex-col gap-1" style={{ flex: 1, overflowY: "auto" }}>
          {itens.map((item) => {
            const ativo2 =
              pathname === item.href ||
              (item.href !== "/app" && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm"
                style={{
                  background: ativo2 ? "var(--accent)" : "transparent",
                  color: ativo2 ? "var(--bg)" : "var(--text)",
                  fontWeight: ativo2 ? 600 : 400,
                }}
              >
                <span>{item.icone}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <Link
          href="/app/configuracoes"
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm"
          style={{ color: "var(--muted)" }}
        >
          <span>{"⚙"}</span>
          <span>Configuracoes</span>
        </Link>

        <SeletorTema />

        <button
          onClick={sair}
          className="text-xs py-2 rounded-lg font-semibold"
          style={{ border: "1px solid var(--border)", color: "var(--muted)" }}
        >
          Sair
        </button>
      </aside>

      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

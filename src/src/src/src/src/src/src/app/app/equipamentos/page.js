"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

const inp = { background: "var(--bg)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "4px 6px", fontSize: 12 };

export default function Equipamentos() {
  const [lista, setLista] = useState([]);
  const [tipo, setTipo] = useState("");
  const [q, setQ] = useState("");
  const [n, setN] = useState({ tipo: "inversor", fabricante: "", modelo: "", potencia: "", datasheet_url: "" });
  const [erro, setErro] = useState("");

  async function carregar() {
    const { data, error } = await supabase.from("equipamentos").select("*").order("fabricante");
    if (error) setErro(error.message);
    setLista(data || []);
  }
  useEffect(() => { carregar(); }, []);

  async function add(e) {
    e.preventDefault();
    if (!n.fabricante.trim() || !n.modelo.trim()) return;
    const { error } = await supabase.from("equipamentos").insert({ ...n, potencia: n.potencia === "" ? null : Number(n.potencia) });
    if (error) return setErro(error.message);
    setN({ ...n, fabricante: "", modelo: "", potencia: "", datasheet_url: "" });
    carregar();
  }
  const vis = lista.filter((x) => (!tipo || x.tipo === tipo) && `${x.fabricante} ${x.modelo}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div style={{ background: "var(--bg)", color: "var(--text)", minHeight: "100vh", padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>Banco de equipamentos</h1>
        <a href="/app" style={{ color: "var(--accent)", fontSize: 13 }}>← Projetos</a>
      </div>
      {erro && <div style={{ color: "#ef4444", fontSize: 12 }}>{erro}</div>}
      <form onSubmit={add} style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        <select style={inp} value={n.tipo} onChange={(e) => setN({ ...n, tipo: e.target.value })}><option value="inversor">Inversor</option><option value="modulo">Módulo</option></select>
        <input style={inp} placeholder="Fabricante" value={n.fabricante} onChange={(e) => setN({ ...n, fabricante: e.target.value })} />
        <input style={inp} placeholder="Modelo" value={n.modelo} onChange={(e) => setN({ ...n, modelo: e.target.value })} />
        <input style={{ ...inp, width: 90 }} type="number" step="any" placeholder={n.tipo === "inversor" ? "kW" : "W"} value={n.potencia} onChange={(e) => setN({ ...n, potencia: e.target.value })} />
        <input style={inp} placeholder="Link do datasheet" value={n.datasheet_url} onChange={(e) => setN({ ...n, datasheet_url: e.target.value })} />
        <button style={{ ...inp, cursor: "pointer", background: "var(--accent)", color: "var(--bg)", fontWeight: 700 }}>Adicionar</button>
      </form>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <input style={inp} placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={inp} value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos</option><option value="inversor">Inversores</option><option value="modulo">Módulos</option></select>
        <span style={{ fontSize: 12, color: "var(--muted)" }}>{vis.length} itens</span>
      </div>
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10 }}>
        {vis.map((x) => (
          <div key={x.id} style={{ display: "flex", gap: 12, padding: 8, borderTop: "1px solid var(--border)", fontSize: 12 }}>
            <span style={{ width: 70, color: "var(--muted)" }}>{x.tipo === "inversor" ? "Inversor" : "Módulo"}</span>
            <span style={{ flex: 1 }}>{x.fabricante} — {x.modelo}</span>
            <span>{x.potencia ?? ""}</span>
            {x.datasheet_url && <a href={x.datasheet_url} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>datasheet</a>}
          </div>
        ))}
        {!vis.length && <div style={{ padding: 12, color: "var(--muted)", fontSize: 12 }}>Nenhum equipamento cadastrado.</div>}
      </div>
    </div>
  );
}

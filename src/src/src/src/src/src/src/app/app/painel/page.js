"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

const DIA = 86400000;
const hoje = () => new Date(new Date().toDateString());
const iso = (d) => d.toISOString().slice(0, 10);
const box = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10 };
const inp = { background: "var(--bg)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "4px 6px", fontSize: 12 };

function PainelInner() {
  const [etapas, setEtapas] = useState([]);
  const [projetos, setProjetos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [tarefas, setTarefas] = useState([]);
  const [erro, setErro] = useState("");
  const [f, setF] = useState({ q: "", etapa: "", resp: "", dist: "", emp: "", tag: "", atraso: false, semTrt: false });
  const [tf, setTf] = useState("abertas");
  const [nova, setNova] = useState({ projeto_id: "", titulo: "", responsavel: "", data: "", pendencia_cliente: false });

  async function carregar() {
    const [e, p, u, t] = await Promise.all([
      supabase.from("etapas").select("*").order("ordem"),
      supabase.from("projetos").select("*").eq("arquivado", false),
      supabase.from("usuarios").select("id,nome"),
      supabase.from("tarefas").select("*").order("data", { ascending: true, nullsFirst: false }),
    ]);
    const err = e.error || p.error || t.error;
    if (err) setErro(err.message);
    setEtapas(e.data || []); setProjetos(p.data || []); setUsuarios(u.data || []); setTarefas(t.data || []);
  }
  useEffect(() => { carregar(); }, []);

  const et = useMemo(() => Object.fromEntries(etapas.map((x) => [x.id, x])), [etapas]);
  const us = useMemo(() => Object.fromEntries(usuarios.map((x) => [x.id, x.nome])), [usuarios]);

  const linhas = useMemo(() => projetos.map((p) => {
    const dias = p.entrou_etapa_em ? Math.max(0, Math.floor((Date.now() - new Date(p.entrou_etapa_em).getTime()) / DIA)) : 0;
    const prazo = p.prazo_custom_dias ?? et[p.status_id]?.prazo_dias ?? null;
    const atraso = prazo != null && dias > prazo;
    const parecerVenc = p.previsao_parecer && new Date(p.previsao_parecer + "T00:00:00") < hoje();
    return { ...p, dias, prazo, atraso, parecerVenc, dist: p.dados_projeto?.concessionaria || "" };
  }), [projetos, et]);

  const dists = [...new Set(linhas.map((l) => l.dist).filter(Boolean))].sort();
  const tags = [...new Set(linhas.flatMap((l) => l.etiquetas || []))].sort();
  const emps = [...new Set(linhas.map((l) => l.empresa_id).filter(Boolean))];

  const vis = linhas.filter((l) =>
    (!f.q || `${l.nome} ${l.cliente_nome} ${l.codigo}`.toLowerCase().includes(f.q.toLowerCase())) &&
    (!f.etapa || l.status_id === f.etapa) && (!f.resp || l.responsavel_id === f.resp) &&
    (!f.dist || l.dist === f.dist) && (!f.emp || l.empresa_id === f.emp) &&
    (!f.tag || (l.etiquetas || []).includes(f.tag)) && (!f.atraso || l.atraso) &&
    (!f.semTrt || !(l.condicoes && l.condicoes.trt_numero))
  ).sort((a, b) => Number(b.atraso) - Number(a.atraso) || b.dias - a.dias);

  async function salvar(id, campos) {
    const { error } = await supabase.from("projetos").update(campos).eq("id", id);
    if (error) return setErro(error.message);
    setProjetos((ps) => ps.map((p) => (p.id === id ? { ...p, ...campos } : p)));
  }
  async function addTarefa(ev) {
    ev.preventDefault();
    if (!nova.titulo.trim()) return;
    const row = { ...nova, projeto_id: nova.projeto_id || null, data: nova.data || null };
    const { error } = await supabase.from("tarefas").insert(row);
    if (error) return setErro(error.message);
    setNova({ projeto_id: "", titulo: "", responsavel: "", data: "", pendencia_cliente: false });
    carregar();
  }
  async function toggle(t) {
    await supabase.from("tarefas").update({ feito: !t.feito }).eq("id", t.id);
    setTarefas((ts) => ts.map((x) => (x.id === t.id ? { ...x, feito: !x.feito } : x)));
  }

  const h = iso(hoje()), am = iso(new Date(hoje().getTime() + DIA));
  const cont = {
    exec: tarefas.filter((t) => t.feito).length,
    abertas: tarefas.filter((t) => !t.feito).length,
    atrasadas: tarefas.filter((t) => !t.feito && t.data && t.data < h).length,
    cliente: tarefas.filter((t) => !t.feito && t.pendencia_cliente).length,
  };
  const tvis = tarefas.filter((t) =>
    tf === "abertas" ? !t.feito : tf === "hoje" ? !t.feito && t.data === h : tf === "amanha" ? !t.feito && t.data === am :
    tf === "atrasadas" ? !t.feito && t.data && t.data < h : tf === "cliente" ? !t.feito && t.pendencia_cliente : true);
  const nomeProj = (id) => { const p = projetos.find((x) => x.id === id); return p ? `#${p.codigo} ${p.nome}` : "—"; };

  const Card = ({ n, l, warn }) => (
    <div style={{ ...box, padding: "10px 14px", minWidth: 120, borderColor: warn && n ? "#ef4444" : "var(--border)" }}>
      <div style={{ fontSize: 22, fontWeight: 700, color: warn && n ? "#ef4444" : "var(--text)" }}>{n}</div>
      <div style={{ fontSize: 11, color: "var(--muted)" }}>{l}</div>
    </div>
  );
  const sel = (k, opts, ph) => (
    <select style={inp} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
      <option value="">{ph}</option>
      {opts.map((o) => <option key={o[0]} value={o[0]}>{o[1]}</option>)}
    </select>
  );

  return (
    <div style={{ background: "var(--bg)", color: "var(--text)", minHeight: "100vh", padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>Painel de prazos e tarefas</h1>
        <a href="/app" style={{ color: "var(--accent)", fontSize: 13 }}>← Projetos</a>
      </div>
      {erro && <div style={{ color: "#ef4444", fontSize: 12, marginBottom: 8 }}>{erro}</div>}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <Card n={linhas.length} l="Projetos ativos" />
        <Card n={linhas.filter((l) => l.atraso).length} l="Em atraso" warn />
        <Card n={linhas.filter((l) => l.parecerVenc).length} l="Parecer vencido" warn />
        <Card n={cont.abertas} l="Tarefas abertas" />
        <Card n={cont.cliente} l="Pendências do cliente" />
      </div>

      <div style={{ ...box, padding: 10, display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        <input style={{ ...inp, minWidth: 160 }} placeholder="Buscar nome, cliente, código" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        {sel("etapa", etapas.map((x) => [x.id, x.nome]), "Etapa")}
        {sel("resp", usuarios.map((x) => [x.id, x.nome]), "Responsável")}
        {sel("dist", dists.map((x) => [x, x]), "Distribuidora")}
        {sel("emp", emps.map((x) => [x, x.slice(0, 8)]), "Empresa")}
        {sel("tag", tags.map((x) => [x, x]), "Etiqueta")}
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={f.atraso} onChange={(e) => setF({ ...f, atraso: e.target.checked })} /> Só atrasados</label>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={f.semTrt} onChange={(e) => setF({ ...f, semTrt: e.target.checked })} /> Sem TRT</label>
        <span style={{ fontSize: 12, color: "var(--muted)", marginLeft: "auto" }}>{vis.length} projetos</span>
      </div>

      <div style={{ ...box, overflowX: "auto", marginBottom: 20 }}>
        <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
          <thead><tr style={{ color: "var(--muted)", textAlign: "left" }}>
            {["Projeto", "Etapa", "Tempo / prazo", "Prazo próprio (dias)", "Previsão do parecer", "Resp.", "Anotações"].map((c) => <th key={c} style={{ padding: 8 }}>{c}</th>)}
          </tr></thead>
          <tbody>
            {vis.map((l) => (
              <tr key={l.id} style={{ borderTop: "1px solid var(--border)", verticalAlign: "top" }}>
                <td style={{ padding: 8 }}><a href={`/app/projeto/${l.id}`} style={{ color: "var(--accent)" }}>#{l.codigo} {l.nome}</a><div style={{ color: "var(--muted)" }}>{l.dist}</div></td>
                <td style={{ padding: 8 }}>{et[l.status_id]?.nome}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>
                  <span style={{ padding: "2px 8px", borderRadius: 99, fontWeight: 600, background: l.atraso ? "#ef4444" : "transparent", color: l.atraso ? "#fff" : "var(--text)", border: l.atraso ? "none" : "1px solid var(--border)" }}>
                    {l.atraso ? "Em atraso · " : ""}{l.dias}d{l.prazo != null ? ` / ${l.prazo}d` : ""}
                  </span>
                </td>
                <td style={{ padding: 8 }}><input type="number" min="0" style={{ ...inp, width: 64 }} defaultValue={l.prazo_custom_dias ?? ""} onBlur={(e) => salvar(l.id, { prazo_custom_dias: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                <td style={{ padding: 8 }}><input type="date" style={{ ...inp, borderColor: l.parecerVenc ? "#ef4444" : "var(--border)" }} defaultValue={l.previsao_parecer || ""} onBlur={(e) => salvar(l.id, { previsao_parecer: e.target.value || null })} /></td>
                <td style={{ padding: 8 }}>{us[l.responsavel_id] || "—"}</td>
                <td style={{ padding: 8, minWidth: 220 }}><textarea rows={2} style={{ ...inp, width: "100%" }} defaultValue={l.anotacoes || ""} placeholder="Anotação interna" onBlur={(e) => e.target.value !== (l.anotacoes || "") && salvar(l.id, { anotacoes: e.target.value })} /></td>
              </tr>
            ))}
            {!vis.length && <tr><td colSpan={7} style={{ padding: 16, color: "var(--muted)" }}>Nenhum projeto.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Tarefas</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <Card n={cont.exec} l="Executadas" /><Card n={cont.abertas} l="Para executar" />
        <Card n={cont.atrasadas} l="Em atraso" warn /><Card n={cont.cliente} l="Pendências cliente" />
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
        {[["abertas", "Abertas"], ["hoje", "Hoje"], ["amanha", "Amanhã"], ["atrasadas", "Atrasadas"], ["cliente", "Pendência cliente"], ["todas", "Todas"]].map(([k, l]) => (
          <button key={k} onClick={() => setTf(k)} style={{ ...inp, cursor: "pointer", background: tf === k ? "var(--accent)" : "var(--bg)", color: tf === k ? "var(--bg)" : "var(--text)" }}>{l}</button>
        ))}
      </div>
      <form onSubmit={addTarefa} style={{ ...box, padding: 10, display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        <input style={{ ...inp, flex: 1, minWidth: 180 }} placeholder="Nova tarefa" value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })} />
        <select style={inp} value={nova.projeto_id} onChange={(e) => setNova({ ...nova, projeto_id: e.target.value })}>
          <option value="">Sem projeto</option>{projetos.map((p) => <option key={p.id} value={p.id}>#{p.codigo} {p.nome}</option>)}
        </select>
        <select style={inp} value={nova.responsavel} onChange={(e) => setNova({ ...nova, responsavel: e.target.value })}>
          <option value="">Responsável</option>{usuarios.map((u) => <option key={u.id} value={u.nome}>{u.nome}</option>)}
        </select>
        <input type="date" style={inp} value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} />
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={nova.pendencia_cliente} onChange={(e) => setNova({ ...nova, pendencia_cliente: e.target.checked })} /> Pendência do cliente</label>
        <button style={{ ...inp, cursor: "pointer", background: "var(--accent)", color: "var(--bg)", fontWeight: 700 }}>Adicionar</button>
      </form>
      <div style={{ ...box }}>
        {tvis.map((t) => (
          <div key={t.id} style={{ display: "flex", gap: 10, padding: 8, borderTop: "1px solid var(--border)", fontSize: 12, alignItems: "center", opacity: t.feito ? 0.5 : 1 }}>
            <input type="checkbox" checked={!!t.feito} onChange={() => toggle(t)} />
            <span style={{ flex: 1, textDecoration: t.feito ? "line-through" : "none" }}>{t.titulo}{t.pendencia_cliente ? " · (cliente)" : ""}</span>
            <span style={{ color: "var(--muted)" }}>{nomeProj(t.projeto_id)}</span>
            <span style={{ color: "var(--muted)" }}>{t.responsavel || ""}</span>
            <span style={{ color: !t.feito && t.data && t.data < h ? "#ef4444" : "var(--muted)" }}>{t.data ? t.data.split("-").reverse().join("/") : ""}</span>
          </div>
        ))}
        {!tvis.length && <div style={{ padding: 12, color: "var(--muted)", fontSize: 12 }}>Nenhuma tarefa.</div>}
      </div>
    </div>
  );
}

export default function Painel() {
  const [ok, setOk] = useState(false);
  useEffect(() => { setOk(true); }, []);
  return ok ? <PainelInner /> : null;
}

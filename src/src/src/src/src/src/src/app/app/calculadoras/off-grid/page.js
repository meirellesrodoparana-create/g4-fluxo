"use client";
import { useState } from "react";
import AppShell from "@/components/AppShell";

// Referencias: B_out = E_crit*Ta/Vsdc ; B_rated = B_out/(DOD*Ct,rd) (Penn State AE868 -
// stand-alone system sizing); faixas de DoD por quimica de bateria e correcao por
// temperatura (literatura geral de dimensionamento off-grid, NBR 15254 para baterias
// estacionarias); margem de 25% para inversor (Gomes et al., SWC2025); corrente do
// controlador de carga = E_crit/(eta_batt*Vsdc*HSP).

const DOD_PRESET = {
  chumbo_acido: 0.5,
  agm_gel: 0.6,
  litio: 0.85,
};

const CT_RD_PRESET = {
  "25": 1.0,
  "20": 1.04,
  "10": 1.11,
  "0": 1.19,
};

function calcularOffGrid(p, cargas) {
  const consumoDiarioWh = cargas.reduce(
    (acc, c) => acc + (Number(c.potencia) || 0) * (Number(c.horas) || 0) * (Number(c.qtd) || 1),
    0
  );
  const picoSimultaneoW = cargas.reduce((acc, c) => acc + (Number(c.potencia) || 0) * (Number(c.qtd) || 1), 0);

  const ta = Number(p.autonomiaDias) || 1;
  const vSistema = Number(p.tensaoSistema) || 48;
  const dod = Number(p.dod) || 0.6;
  const ctrd = Number(p.ctrd) || 1.0;
  const hsp = Number(p.hsp) || 4.5;
  const etaBatt = Number(p.etaBatt) || 0.9;
  const etaCarregamento = Number(p.etaCarregamento) || 0.85; // inversor de carga + cabos
  const margemInversor = Number(p.margemInversor) || 1.25;

  const bOut = (consumoDiarioWh * ta) / vSistema; // Ah
  const bRated = bOut / (dod * ctrd); // Ah
  const bancoKwh = (bRated * vSistema) / 1000;

  const correnteControlador = consumoDiarioWh / (etaBatt * vSistema * hsp); // A
  const kwpNecessario = consumoDiarioWh / (hsp * etaCarregamento * 1000);
  const potenciaInversorW = picoSimultaneoW * margemInversor;

  return {
    consumoDiarioWh: Math.round(consumoDiarioWh),
    picoSimultaneoW: Math.round(picoSimultaneoW),
    bOut: Math.round(bOut),
    bRated: Math.round(bRated),
    bancoKwh: Math.round(bancoKwh * 10) / 10,
    correnteControlador: Math.round(correnteControlador * 10) / 10,
    kwpNecessario: Math.round(kwpNecessario * 100) / 100,
    potenciaInversorW: Math.round(potenciaInversorW),
  };
}

const campoCls = "w-full p-2.5 rounded-lg border text-sm";
const campoStyle = { borderColor: "var(--border)", background: "var(--bg)" };

function Campo({ label, ...props }) {
  return (
    <label className="block text-xs mb-1" style={{ color: "var(--muted)" }}>
      {label}
      <input className={campoCls} style={{ ...campoStyle, marginTop: 4 }} {...props} />
    </label>
  );
}

export default function OffGrid() {
  const [cargas, setCargas] = useState([
    { nome: "Iluminacao", potencia: "100", horas: "5", qtd: "1" },
    { nome: "Geladeira", potencia: "150", horas: "8", qtd: "1" },
  ]);
  const [p, setP] = useState({
    autonomiaDias: "2",
    tensaoSistema: "48",
    quimica: "litio",
    dod: "0.85",
    temperatura: "25",
    ctrd: "1.0",
    hsp: "4.5",
    etaBatt: "0.9",
    etaCarregamento: "0.85",
    margemInversor: "1.25",
  });
  const [mostrarMemoria, setMostrarMemoria] = useState(false);

  const r = calcularOffGrid(p, cargas);

  function addCarga() {
    setCargas((c) => [...c, { nome: "", potencia: "", horas: "", qtd: "1" }]);
  }
  function setCarga(i, campo, valor) {
    setCargas((c) => c.map((item, idx) => (idx === i ? { ...item, [campo]: valor } : item)));
  }
  function removerCarga(i) {
    setCargas((c) => c.filter((_, idx) => idx !== i));
  }
  function setQuimica(q) {
    setP((f) => ({ ...f, quimica: q, dod: String(DOD_PRESET[q]) }));
  }
  function setTemperatura(t) {
    setP((f) => ({ ...f, temperatura: t, ctrd: String(CT_RD_PRESET[t] || 1.0) }));
  }

  return (
    <AppShell>
    <main className="px-6 md:px-16 py-10 max-w-3xl mx-auto">
      <h1 className="display text-3xl font-bold mt-4 mb-2">Off-grid e banco de baterias</h1>
      <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
        Dimensiona o banco de baterias, a corrente do controlador de carga, o
        gerador FV e o inversor a partir da curva de carga real do sistema.
      </p>

      <div className="card p-6 space-y-3">
        <h2 className="font-semibold text-sm">1. Cargas do sistema</h2>
        {cargas.map((c, i) => (
          <div key={i} className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
            <Campo label="Carga" placeholder="Ex: Geladeira" value={c.nome} onChange={(e) => setCarga(i, "nome", e.target.value)} />
            <Campo label="Potencia (W)" type="number" value={c.potencia} onChange={(e) => setCarga(i, "potencia", e.target.value)} />
            <Campo label="Horas/dia" type="number" value={c.horas} onChange={(e) => setCarga(i, "horas", e.target.value)} />
            <Campo label="Quantidade" type="number" value={c.qtd} onChange={(e) => setCarga(i, "qtd", e.target.value)} />
            <button type="button" onClick={() => removerCarga(i)} className="text-xs py-2" style={{ color: "var(--muted)" }}>
              remover
            </button>
          </div>
        ))}
        <button type="button" onClick={addCarga} className="text-xs underline" style={{ color: "var(--accent)" }}>
          + adicionar carga
        </button>

        <h2 className="font-semibold text-sm pt-4">2. Autonomia e banco de baterias</h2>
        <div className="grid md:grid-cols-3 gap-3">
          <Campo label="Dias de autonomia" type="number" value={p.autonomiaDias} onChange={(e) => setP((f) => ({ ...f, autonomiaDias: e.target.value }))} />
          <label className="block text-xs mb-1" style={{ color: "var(--muted)" }}>
            Tensao do sistema (V)
            <select
              className={campoCls}
              style={{ ...campoStyle, marginTop: 4 }}
              value={p.tensaoSistema}
              onChange={(e) => setP((f) => ({ ...f, tensaoSistema: e.target.value }))}
            >
              <option value="12">12 V</option>
              <option value="24">24 V</option>
              <option value="48">48 V</option>
              <option value="120">120 V</option>
            </select>
          </label>
          <label className="block text-xs mb-1" style={{ color: "var(--muted)" }}>
            Quimica da bateria
            <select
              className={campoCls}
              style={{ ...campoStyle, marginTop: 4 }}
              value={p.quimica}
              onChange={(e) => setQuimica(e.target.value)}
            >
              <option value="chumbo_acido">Chumbo-acido estacionaria (DoD 50%)</option>
              <option value="agm_gel">AGM/GEL (DoD 60%)</option>
              <option value="litio">Litio LiFePO4 (DoD 85%)</option>
            </select>
          </label>
          <Campo label="DoD admissivel (0-1)" type="number" step="0.01" value={p.dod} onChange={(e) => setP((f) => ({ ...f, dod: e.target.value }))} />
          <label className="block text-xs mb-1" style={{ color: "var(--muted)" }}>
            Temperatura media do local (C)
            <select
              className={campoCls}
              style={{ ...campoStyle, marginTop: 4 }}
              value={p.temperatura}
              onChange={(e) => setTemperatura(e.target.value)}
            >
              <option value="25">25 C (referencia)</option>
              <option value="20">20 C</option>
              <option value="10">10 C</option>
              <option value="0">0 C</option>
            </select>
          </label>
          <Campo label="Fator de correcao (Ct,rd)" type="number" step="0.01" value={p.ctrd} onChange={(e) => setP((f) => ({ ...f, ctrd: e.target.value }))} />
        </div>

        <h2 className="font-semibold text-sm pt-4">3. Geracao e inversor</h2>
        <div className="grid md:grid-cols-3 gap-3">
          <Campo label="HSP do mes critico (h/dia)" type="number" step="0.1" value={p.hsp} onChange={(e) => setP((f) => ({ ...f, hsp: e.target.value }))} />
          <Campo label="Eficiencia da bateria (0-1)" type="number" step="0.01" value={p.etaBatt} onChange={(e) => setP((f) => ({ ...f, etaBatt: e.target.value }))} />
          <Campo label="Eficiencia de carregamento (0-1)" type="number" step="0.01" value={p.etaCarregamento} onChange={(e) => setP((f) => ({ ...f, etaCarregamento: e.target.value }))} />
          <Campo label="Margem do inversor (ex: 1.25 = 25%)" type="number" step="0.05" value={p.margemInversor} onChange={(e) => setP((f) => ({ ...f, margemInversor: e.target.value }))} />
        </div>
      </div>

      <div className="card p-6 mt-5">
        <h2 className="font-semibold mb-4">Resultado</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.bRated} Ah</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>banco de baterias ({r.bancoKwh} kWh)</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.correnteControlador} A</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>controlador de carga</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.kwpNecessario} kWp</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>gerador FV</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.potenciaInversorW} W</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>inversor (com margem)</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.consumoDiarioWh} Wh/dia</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>consumo diario critico</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.picoSimultaneoW} W</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>pico simultaneo de cargas</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMostrarMemoria((v) => !v)}
          className="text-xs mt-5 underline"
          style={{ color: "var(--muted)" }}
        >
          {mostrarMemoria ? "Ocultar" : "Ver"} memoria de calculo
        </button>
        {mostrarMemoria && (
          <div className="text-xs mt-3 space-y-1" style={{ color: "var(--muted)" }}>
            <p>B_out = (E_crit x Ta) / V = {r.bOut} Ah</p>
            <p>B_rated = B_out / (DoD x Ct,rd) = {r.bRated} Ah</p>
            <p>I_controlador = E_crit / (eta_bateria x V x HSP) = {r.correnteControlador} A</p>
            <p>kWp = E_crit / (HSP x eta_carregamento) = {r.kwpNecessario} kWp</p>
            <p>P_inversor = pico simultaneo x margem = {r.potenciaInversorW} W</p>
          </div>
        )}
      </div>

      <p className="text-xs mt-6" style={{ color: "var(--muted)" }}>
        Metodologia adaptada de PennState AE868 (dimensionamento de sistemas
        autonomos), NBR 15254 (baterias estacionarias) e pratica usual de
        margem de 25% em inversores off-grid. Considere perda de capacidade
        por temperatura e ciclo de vida especificos do fabricante escolhido
        antes da compra final.
      </p>
    </main>
    </AppShell>
  );
}

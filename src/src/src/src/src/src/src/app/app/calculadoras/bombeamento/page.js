"use client";
import { useState } from "react";
import AppShell from "@/components/AppShell";

// Referencias: UFPE/UnB/UTFPR/USP (teses de dimensionamento de bombeamento FV),
// Grundfos Academy (TDH = nivel estatico + nivel dinamico + perdas de carga),
// equacao de Hazen-Williams para perda de carga em tubulacao, e 2a lei de
// afinidade de bombas centrifugas (Q~N, H~N^2, P~N^3).

const RHO_G = 9.81 * 1000; // kg/m3 * m/s2 - peso especifico da agua

function perdaCargaHazenWilliams({ vazaoM3h, comprimentoM, diametroMm, cHW }) {
  const Q = vazaoM3h / 3600; // m3/s
  const D = diametroMm / 1000; // m
  if (!Q || !D || !comprimentoM) return 0;
  // hf = 10.65 * L * (Q/C)^1.85 / D^4.87 (SI, Hazen-Williams)
  const hf = 10.65 * comprimentoM * Math.pow(Q / cHW, 1.85) / Math.pow(D, 4.87);
  return hf;
}

function calcularBombeamento(p) {
  const vazaoDiaria = Number(p.vazaoDiaria) || 0; // m3/dia
  const horasOperacao = Number(p.horasOperacao) || 1; // h/dia (bomba liga durante o HSP)
  const vazaoM3h = vazaoDiaria / horasOperacao;

  const nivelEstatico = Number(p.nivelEstatico) || 0;
  const rebaixamento = Number(p.rebaixamento) || 0;
  const pressaoDescarga = Number(p.pressaoDescarga) || 0; // m.c.a.
  const hf = perdaCargaHazenWilliams({
    vazaoM3h,
    comprimentoM: Number(p.comprimentoTubulacao) || 0,
    diametroMm: Number(p.diametroTubulacao) || 50,
    cHW: Number(p.coefHW) || 140, // 140 ~ PVC/PEAD novo
  });
  const tdh = nivelEstatico + rebaixamento + pressaoDescarga + hf;

  const hsp = Number(p.hsp) || 4.5; // h/dia, mes critico do local
  const etaBomba = Number(p.etaBomba) || 0.55; // eficiencia tipica motobomba solar 45-65%
  const etaSistema = Number(p.etaSistema) || 0.8; // inversor + cabos + sujidade + temperatura

  // Energia hidraulica diaria (Wh) = rho*g*Q[m3]*TDH[m] / 3600
  const energiaHidraulicaWh = (RHO_G * vazaoDiaria * tdh) / 3600;
  const potenciaHidraulicaW = energiaHidraulicaWh / hsp;
  const potenciaBombaW = potenciaHidraulicaW / etaBomba;
  const kwpNecessario = potenciaBombaW / etaSistema / 1000;

  return {
    vazaoM3h: Math.round(vazaoM3h * 100) / 100,
    tdh: Math.round(tdh * 10) / 10,
    hf: Math.round(hf * 100) / 100,
    energiaHidraulicaWh: Math.round(energiaHidraulicaWh),
    potenciaBombaW: Math.round(potenciaBombaW),
    kwpNecessario: Math.round(kwpNecessario * 100) / 100,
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

export default function Bombeamento() {
  const [form, setForm] = useState({
    vazaoDiaria: "20",
    horasOperacao: "6",
    nivelEstatico: "15",
    rebaixamento: "5",
    pressaoDescarga: "0",
    comprimentoTubulacao: "50",
    diametroTubulacao: "50",
    coefHW: "140",
    hsp: "4.5",
    etaBomba: "0.55",
    etaSistema: "0.8",
  });
  const [mostrarMemoria, setMostrarMemoria] = useState(false);

  const r = calcularBombeamento(form);

  function set(campo) {
    return (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));
  }

  return (
    <AppShell>
    <main className="px-6 md:px-16 py-10 max-w-3xl mx-auto">
      <h1 className="display text-3xl font-bold mt-4 mb-2">Bombeamento solar fotovoltaico</h1>
      <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
        Calcula a altura manometrica total (TDH), a energia hidraulica diaria e
        a potencia de gerador FV necessaria. A selecao final da motobomba deve
        confirmar o ponto de operacao na curva Q x H x Wp do fabricante - use a
        secao de leis de afinidade abaixo para verificar esse ponto.
      </p>

      <div className="card p-6 space-y-5">
        <h2 className="font-semibold text-sm">1. Demanda de agua e sistema hidraulico</h2>
        <div className="grid md:grid-cols-2 gap-3">
          <Campo label="Vazao diaria necessaria (m3/dia)" type="number" value={form.vazaoDiaria} onChange={set("vazaoDiaria")} />
          <Campo label="Horas de operacao/dia (= HSP do local)" type="number" value={form.horasOperacao} onChange={set("horasOperacao")} />
          <Campo label="Nivel estatico - poco/reservatorio (m)" type="number" value={form.nivelEstatico} onChange={set("nivelEstatico")} />
          <Campo label="Rebaixamento dinamico (m)" type="number" value={form.rebaixamento} onChange={set("rebaixamento")} />
          <Campo label="Pressao de descarga requerida (m.c.a.)" type="number" value={form.pressaoDescarga} onChange={set("pressaoDescarga")} />
          <Campo label="Comprimento da tubulacao de recalque (m)" type="number" value={form.comprimentoTubulacao} onChange={set("comprimentoTubulacao")} />
          <Campo label="Diametro interno da tubulacao (mm)" type="number" value={form.diametroTubulacao} onChange={set("diametroTubulacao")} />
          <Campo label="Coeficiente Hazen-Williams (C)" type="number" value={form.coefHW} onChange={set("coefHW")} />
        </div>

        <h2 className="font-semibold text-sm pt-2">2. Recurso solar e eficiencias</h2>
        <div className="grid md:grid-cols-3 gap-3">
          <Campo label="HSP do mes critico (h/dia)" type="number" step="0.1" value={form.hsp} onChange={set("hsp")} />
          <Campo label="Eficiencia da motobomba (0-1)" type="number" step="0.01" value={form.etaBomba} onChange={set("etaBomba")} />
          <Campo label="Eficiencia do sistema FV (0-1)" type="number" step="0.01" value={form.etaSistema} onChange={set("etaSistema")} />
        </div>
      </div>

      <div className="card p-6 mt-5">
        <h2 className="font-semibold mb-4">Resultado</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.tdh} m</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>TDH</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.vazaoM3h} m3/h</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>vazao de projeto</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.potenciaBombaW} W</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>potencia da bomba</p>
          </div>
          <div>
            <p className="text-xl font-bold" style={{ color: "var(--accent)" }}>{r.kwpNecessario} kWp</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>gerador FV</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMostrarMemoria((v) => !v)}
          className="text-xs mt-5 underline"
        >
          {mostrarMemoria ? "Ocultar" : "Ver"} memoria de calculo
        </button>
        {mostrarMemoria && (
          <div className="text-xs mt-3 space-y-1" style={{ color: "var(--muted)" }}>
            <p>hf (Hazen-Williams) = 10,65 x L x (Q/C)^1,85 / D^4,87 = {r.hf} m</p>
            <p>TDH = nivel estatico + rebaixamento + pressao de descarga + hf = {r.tdh} m</p>
            <p>Energia hidraulica diaria = rho.g.Q.TDH / 3600 = {r.energiaHidraulicaWh} Wh/dia</p>
            <p>Potencia da bomba = (Energia hidraulica / HSP) / eta_bomba</p>
            <p>kWp = Potencia da bomba / eta_sistema</p>
          </div>
        )}
      </div>

      <p className="text-xs mt-6" style={{ color: "var(--muted)" }}>
        Metodologia baseada em TDH (Grundfos Academy), perda de carga por
        Hazen-Williams, e literatura academica de dimensionamento de
        bombeamento fotovoltaico (UnB, UFPE, UTFPR, USP). O HSP deve refletir o
        mes mais critico de irradiacao no local (consulte CRESESB/INPE). A
        confirmacao final do modelo de motobomba deve usar a curva Q x H x Wp
        do fabricante.
      </p>
    </main>
    </AppShell>
  );
}

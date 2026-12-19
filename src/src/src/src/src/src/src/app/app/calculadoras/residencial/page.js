"use client";
import { useState } from "react";
import AppShell from "@/components/AppShell";

// Estimativa simplificada - o dimensionamento final e feito pela engenharia da G4.
const HSP_MEDIO = 4.5; // horas de sol pleno medias (Brasil)
const PERFORMANCE_SISTEMA = 0.8; // perdas tipicas do sistema
const GERACAO_POR_KWP_MES = HSP_MEDIO * 30 * PERFORMANCE_SISTEMA; // ~108 kWh/kWp/mes
const TARIFA_MEDIA = 0.85; // R$/kWh, estimativa nacional

function calcular({ modo, valorConta, consumoKwh }) {
  const consumo =
    modo === "consumo" ? Number(consumoKwh) || 0 : (Number(valorConta) || 0) / TARIFA_MEDIA;
  const kwp = Math.max(Math.round((consumo / GERACAO_POR_KWP_MES) * 10) / 10, 0);
  const economiaMensal = Math.round(consumo * TARIFA_MEDIA * 0.85);
  return { consumo: Math.round(consumo), kwp, economiaMensal };
}

export default function CalculadoraSolar() {
  const [modo, setModo] = useState("conta");
  const [valorConta, setValorConta] = useState("");
  const [consumoKwh, setConsumoKwh] = useState("");
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState("");

  function calcularAgora(e) {
    e.preventDefault();
    setErro("");
    const r = calcular({ modo, valorConta, consumoKwh });
    if (!r.consumo) {
      setErro("Informe o valor da conta ou o consumo em kWh.");
      return;
    }
    setResultado(r);
  }

  return (
    <AppShell>
    <main style={{ background: "var(--bg)", color: "var(--text)", minHeight: "100vh", padding: 16 }}>
      <h1 className="text-3xl font-bold mt-4 mb-2">Calculadora Solar</h1>
      <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
        Estimativa rapida de potencia (kWp) e economia a partir da conta de luz
        ou do consumo do cliente. O dimensionamento final segue a engenharia.
      </p>

      <form onSubmit={calcularAgora} className="card p-6 space-y-4 max-w-xl">
        <div className="flex gap-2 text-sm">
          <button
            type="button"
            onClick={() => setModo("conta")}
            className="flex-1 py-2 rounded-lg font-semibold"
            style={{
              background: modo === "conta" ? "var(--accent)" : "var(--bg)",
              color: modo === "conta" ? "var(--bg)" : "var(--muted)",
              border: "1px solid var(--border)",
            }}
          >
            Valor da conta (R$)
          </button>
          <button
            type="button"
            onClick={() => setModo("consumo")}
            className="flex-1 py-2 rounded-lg font-semibold"
            style={{
              background: modo === "consumo" ? "var(--accent)" : "var(--bg)",
              color: modo === "consumo" ? "var(--bg)" : "var(--muted)",
              border: "1px solid var(--border)",
            }}
          >
            Consumo (kWh/mes)
          </button>
        </div>

        {modo === "conta" ? (
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Ex: 450"
            value={valorConta}
            onChange={(e) => setValorConta(e.target.value)}
            className="w-full p-3 rounded-lg border"
            style={{ borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)" }}
          />
        ) : (
          <input
            type="number"
            min="0"
            step="1"
            placeholder="Ex: 350"
            value={consumoKwh}
            onChange={(e) => setConsumoKwh(e.target.value)}
            className="w-full p-3 rounded-lg border"
            style={{ borderColor: "var(--border)", background: "var(--bg)", color: "var(--text)" }}
          />
        )}

        {erro && <p className="text-sm" style={{ color: "#f87171" }}>{erro}</p>}

        <button type="submit" className="w-full py-3 rounded-lg font-semibold" style={{ background: "var(--accent)", color: "var(--bg)" }}>
          Calcular
        </button>
      </form>

      {resultado && (
        <div className="card p-6 mt-6 max-w-xl">
          <h2 className="font-semibold mb-4">Resultado</h2>
          <div className="grid grid-cols-2 gap-4 text-center mb-2">
            <div>
              <p className="text-2xl font-bold" style={{ color: "var(--accent)" }}>
                {resultado.kwp} kWp
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold" style={{ color: "var(--accent)" }}>
                R$ {resultado.economiaMensal}
              </p>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                economia estimada/mes
              </p>
            </div>
          </div>
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Estimativa inicial, sujeita a confirmacao pela engenharia.
          </p>
        </div>
      )}
    </main>
    </AppShell>
  );
}

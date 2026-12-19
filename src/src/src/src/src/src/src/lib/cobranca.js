// Calculo do valor de cobranca automatica por potencia, a partir do plano da empresa.
// plano: { tipo: 'kwp'|'kw'|'fixo_mais_kw', valor_kwp, valor_kw, valor_fixo, etapa_gatilho }
export function calcularValorCobranca(plano, kwp) {
  if (!plano || !plano.tipo || !kwp) return null;
  const kwpNum = Number(kwp);
  if (!kwpNum || kwpNum <= 0) return null;
  if (plano.tipo === "kwp") {
    const v = Number(plano.valor_kwp || 0) * kwpNum;
    return v > 0 ? v : null;
  }
  if (plano.tipo === "kw") {
    const v = Number(plano.valor_kw || 0) * kwpNum;
    return v > 0 ? v : null;
  }
  if (plano.tipo === "fixo_mais_kw") {
    const v = Number(plano.valor_fixo || 0) + Number(plano.valor_kw || 0) * kwpNum;
    return v > 0 ? v : null;
  }
  return null;
}

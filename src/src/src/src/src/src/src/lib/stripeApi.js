// Checkout de cobranca via API REST do Stripe (sem SDK, so fetch).
// Requer STRIPE_SECRET_KEY no Vercel. Mesma logica ja usada pela Clara no Kapso.
export async function criarCheckoutStripe({ valorCentavos, descricao, metadata }) {
  const chave = process.env.STRIPE_SECRET_KEY;
  if (!chave) return { ok: false, configurado: false, erro: "STRIPE_SECRET_KEY nao configurada" };
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://g4-fluxo-tarick2.vercel.app";
  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("success_url", `${appUrl}/app/integrador?pago=1`);
  params.set("cancel_url", `${appUrl}/app/integrador?cancelado=1`);
  params.set("line_items[0][quantity]", "1");
  params.set("line_items[0][price_data][currency]", "brl");
  params.set("line_items[0][price_data][unit_amount]", String(Math.round(valorCentavos)));
  params.set("line_items[0][price_data][product_data][name]", descricao);
  Object.entries(metadata || {}).forEach(([k, v]) => params.set(`metadata[${k}]`, String(v)));
  try {
    const resp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${chave}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    const corpo = await resp.json().catch(() => ({}));
    if (!resp.ok) return { ok: false, configurado: true, erro: corpo?.error?.message || `stripe_${resp.status}` };
    return { ok: true, configurado: true, url: corpo.url, sessionId: corpo.id };
  } catch (e) {
    return { ok: false, configurado: true, erro: String(e?.message || e) };
  }
}

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { enviarWhatsappTemplate } from "@/lib/whatsapp";
import { calcularValorCobranca } from "@/lib/cobranca";
import { criarCheckoutStripe } from "@/lib/stripeApi";

// Recebe o Database Webhook do Supabase (tabela projetos, evento UPDATE).
// Configurar em Supabase > Database > Webhooks, com o header X-Webhook-Secret.
export async function POST(req) {
  const segredoEsperado = process.env.WEBHOOK_SECRET;
  if (segredoEsperado && req.headers.get("x-webhook-secret") !== segredoEsperado) {
    return NextResponse.json({ erro: "nao autorizado" }, { status: 401 });
  }

  const payload = await req.json().catch(() => null);
  if (!payload || payload.table !== "projetos" || payload.type !== "UPDATE") {
    return NextResponse.json({ ok: true, ignorado: true });
  }
  const atual = payload.record;
  const anterior = payload.old_record;
  if (!atual || !anterior || atual.status_id === anterior.status_id) {
    return NextResponse.json({ ok: true, sem_mudanca_de_etapa: true });
  }

  const projetoId = atual.id;

  const [{ data: etapa }, { data: empresa }] = await Promise.all([
    supabaseAdmin.from("etapas").select("nome, notificar_whatsapp").eq("id", atual.status_id).single(),
    supabaseAdmin
      .from("empresas")
      .select("whatsapp_contato, whatsapp_notificacoes_ativo, plano_cobranca")
      .eq("id", atual.empresa_id)
      .single(),
  ]);

  const resultados = { notificacao: null, cobranca: null };

  // 1) Notificacao WhatsApp automatica ao integrador
  if (etapa?.notificar_whatsapp && empresa?.whatsapp_notificacoes_ativo && empresa?.whatsapp_contato) {
    const envio = await enviarWhatsappTemplate({
      destino: empresa.whatsapp_contato,
      template: "status_projeto",
      parametros: [String(atual.codigo), etapa.nome],
    });
    await supabaseAdmin.from("notificacoes").insert({
      projeto_id: projetoId,
      canal: "whatsapp",
      destino: empresa.whatsapp_contato,
      mensagem: `status_projeto: #${atual.codigo} -> ${etapa.nome}`,
      status: envio.ok ? "enviado" : envio.configurado ? "erro" : "nao_configurado",
      resposta: envio.corpo || { erro: envio.erro },
    });
    resultados.notificacao = envio.ok ? "enviado" : "falhou";
  }

  // 2) Cobranca automatica por potencia, se esta etapa for o gatilho configurado pela empresa
  const plano = empresa?.plano_cobranca || {};
  if (plano?.etapa_gatilho && plano.etapa_gatilho === atual.status_id) {
    const { data: jaExiste } = await supabaseAdmin
      .from("cobrancas")
      .select("id")
      .eq("projeto_id", projetoId)
      .eq("etapa_gatilho", atual.status_id)
      .maybeSingle();
    if (!jaExiste) {
      const { data: proposta } = await supabaseAdmin
        .from("propostas")
        .select("kwp")
        .eq("projeto_id", projetoId)
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      const kwp = proposta?.kwp || atual.dados_projeto?.kwp || null;
      const valor = calcularValorCobranca(plano, kwp);
      if (valor) {
        const stripe = await criarCheckoutStripe({
          valorCentavos: Math.round(valor * 100),
          descricao: `Projeto #${atual.codigo} (${kwp} kWp)`,
          metadata: { projeto_id: projetoId, codigo: atual.codigo },
        });
        await supabaseAdmin.from("cobrancas").insert({
          projeto_id: projetoId,
          empresa_id: atual.empresa_id,
          tipo_cobranca: plano.tipo,
          kwp,
          valor,
          status: stripe.ok ? "pendente" : "erro",
          stripe_checkout_url: stripe.url || null,
          stripe_session_id: stripe.sessionId || null,
          etapa_gatilho: atual.status_id,
        });
        resultados.cobranca = stripe.ok ? "criada" : "erro_stripe";
      }
    }
  }

  return NextResponse.json({ ok: true, ...resultados });
}

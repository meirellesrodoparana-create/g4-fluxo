import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { enviarWhatsappTemplate } from "@/lib/whatsapp";
import { calcularValorCobranca } from "@/lib/cobranca";
import { criarCheckoutStripe } from "@/lib/stripeApi";
import { enviarEmailNotificacao } from "@/lib/email";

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

  const [{ data: etapa }, { data: etapaAnterior }, { data: empresa }, { data: usuariosEmpresa }] = await Promise.all([
    supabaseAdmin.from("etapas").select("nome, notificar_whatsapp").eq("id", atual.status_id).single(),
    supabaseAdmin.from("etapas").select("nome").eq("id", anterior.status_id).single(),
    supabaseAdmin
      .from("empresas")
      .select("whatsapp_contato, whatsapp_notificacoes_ativo, plano_cobranca")
      .eq("id", atual.empresa_id)
      .single(),
    supabaseAdmin
      .from("usuarios")
      .select("email")
      .eq("empresa_id", atual.empresa_id)
      .eq("tipo", "empresa")
      .eq("ativo", true),
  ]);

  const resultados = { notificacao: null, cobranca: null, chat: null, email: null };

  // 0) Sinalizacao no chat do projeto (pop-up/registro visivel para o integrador)
  const { error: erroChat } = await supabaseAdmin.from("timeline_eventos").insert({
    projeto_id: projetoId,
    tipo: "mudanca_etapa",
    autor: "Sistema",
    autor_tipo: "interno",
    de_etapa: etapaAnterior?.nome || anterior.status_id,
    para_etapa: etapa?.nome || atual.status_id,
    texto: `Projeto avançou de "${etapaAnterior?.nome || anterior.status_id}" para "${etapa?.nome || atual.status_id}".`,
    lida: false,
  });
  resultados.chat = erroChat ? "erro" : "registrado";

  // 0b) Sinalizacao por e-mail ao(s) usuario(s) da empresa integradora
  const destinatarios = (usuariosEmpresa || []).map((u) => u.email);
  const envioEmail = await enviarEmailNotificacao({
    destinatarios,
    assunto: `Projeto #${atual.codigo} avançou de etapa`,
    html: `<p>O projeto <b>#${atual.codigo}</b> passou de "${etapaAnterior?.nome || anterior.status_id}" para "<b>${etapa?.nome || atual.status_id}</b>".</p><p>Acesse o G4 Fluxo para mais detalhes.</p>`,
  });
  await supabaseAdmin.from("notificacoes").insert({
    projeto_id: projetoId,
    canal: "email",
    destino: destinatarios.join(", ") || null,
    mensagem: `mudanca_etapa: #${atual.codigo} -> ${etapa?.nome || atual.status_id}`,
    status: envioEmail.ok ? "enviado" : envioEmail.configurado ? "erro" : "nao_configurado",
    resposta: { erro: envioEmail.erro || null },
  });
  resultados.email = envioEmail.ok ? "enviado" : envioEmail.configurado ? "erro" : "nao_configurado";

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

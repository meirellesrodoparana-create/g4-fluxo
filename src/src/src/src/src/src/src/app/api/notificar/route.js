import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { enviarWhatsappTemplate } from "@/lib/whatsapp";

export async function POST(req) {
  const { projeto_id } = await req.json().catch(() => ({}));
  if (!projeto_id) return NextResponse.json({ erro: "projeto_id obrigatorio" }, { status: 400 });

  const { data: projeto, error: erroProjeto } = await supabaseAdmin
    .from("projetos")
    .select("id, codigo, empresa_id, status_id, etapas:status_id (nome)")
    .eq("id", projeto_id)
    .single();
  if (erroProjeto || !projeto) return NextResponse.json({ erro: "projeto nao encontrado" }, { status: 404 });

  const { data: empresa } = await supabaseAdmin
    .from("empresas")
    .select("whatsapp_contato, whatsapp_notificacoes_ativo")
    .eq("id", projeto.empresa_id)
    .single();

  const destino = empresa?.whatsapp_contato;
  const etapaNome = projeto.etapas?.nome || projeto.status_id;

  if (!empresa?.whatsapp_notificacoes_ativo) {
    return NextResponse.json({ ok: false, aviso: "notificacoes desativadas nas configuracoes da empresa" });
  }
  if (!destino) {
    return NextResponse.json({ ok: false, aviso: "empresa sem whatsapp de contato cadastrado (Configuracoes)" });
  }

  const resultado = await enviarWhatsappTemplate({
    destino,
    template: "status_projeto",
    parametros: [String(projeto.codigo), etapaNome],
  });

  await supabaseAdmin.from("notificacoes").insert({
    projeto_id,
    canal: "whatsapp",
    destino,
    mensagem: `status_projeto: #${projeto.codigo} -> ${etapaNome}`,
    status: resultado.ok ? "enviado" : resultado.configurado ? "erro" : "nao_configurado",
    resposta: resultado.corpo || { erro: resultado.erro },
  });

  if (!resultado.ok) {
    return NextResponse.json({ ok: false, aviso: resultado.configurado ? resultado.erro : "WHATSAPP_TOKEN/WHATSAPP_PHONE_ID nao configurados no Vercel" });
  }
  return NextResponse.json({ ok: true });
}

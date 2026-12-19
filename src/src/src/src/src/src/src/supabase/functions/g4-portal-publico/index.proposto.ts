// PROPOSTO — ainda NÃO implantado no Supabase (aguardando aprovação do Tarick).
// Única mudança em relação ao index.ts (versão ao vivo): após criar o projeto e subir os
// anexos, chama /api/gerar-documento no Vercel para gerar automaticamente o rascunho da
// procuração (outorgante = cliente, outorgado = RT fixo da G4) e anexá-la + avisar no chat
// do projeto. Não bloqueia a resposta ao cliente se essa chamada falhar.
// Para aplicar: supabase functions deploy g4-portal-publico (ou via MCP deploy_edge_function)
// usando este arquivo como index.ts.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

function base64ToBytes(base64: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  try {
    const body = await req.json();
    if (body.acao !== "enviar_projeto") return json({ error: "ação desconhecida" }, 400);

    const {
      cliente_nome,
      cliente_cpf,
      cliente_telefone,
      cliente_email,
      potencia_kwp,
      distribuidora,
      integrador_nome,
      integrador_cnpj,
      integrador_contato,
      arquivos,
    } = body;

    if (!cliente_nome || !cliente_cpf) {
      return json({ error: "nome e CPF do cliente são obrigatórios" }, 400);
    }
    if (!integrador_nome) {
      return json({ error: "dados do integrador são obrigatórios" }, 400);
    }
    if (!potencia_kwp || !distribuidora) {
      return json({ error: "potência e distribuidora são obrigatórias" }, 400);
    }

    const obrigatorios = ["anexo_fatura", "anexo_documento", "anexo_padrao", "anexo_lista_materiais"];
    const enviados = new Set((arquivos || []).map((a: any) => a.tipo));
    const faltando = obrigatorios.filter((o) => !enviados.has(o));
    if (faltando.length) {
      return json({ error: "faltam anexos obrigatórios: " + faltando.join(", ") }, 400);
    }

    const { data: etapaInicial } = await supabaseAdmin
      .from("etapas")
      .select("id")
      .order("ordem", { ascending: true })
      .limit(1)
      .single();

    const { data: projeto, error: errProjeto } = await supabaseAdmin
      .from("projetos")
      .insert({
        nome: `${cliente_nome} — microgeração FV`,
        cliente_nome,
        cliente_cpf,
        cliente_telefone: cliente_telefone || null,
        cliente_email: cliente_email || null,
        status_id: etapaInicial?.id || "novo",
        dados_projeto: {
          potencia_kwp: potencia_kwp ? Number(potencia_kwp) : null,
          concessionaria: distribuidora || null,
          integrador: {
            nome: integrador_nome || null,
            cnpj: integrador_cnpj || null,
            contato: integrador_contato || null,
          },
          origem: "portal_publico_avulso",
        },
      })
      .select("id, codigo")
      .single();

    if (errProjeto) return json({ error: errProjeto.message }, 400);

    const falhasUpload: string[] = [];
    for (const arq of arquivos || []) {
      try {
        const bytes = base64ToBytes(arq.base64);
        const path = `publico/${projeto.id}/${arq.tipo}_${arq.nome}`;
        const { error: errUpload } = await supabaseAdmin.storage
          .from("anexos-projetos")
          .upload(path, bytes, { contentType: arq.contentType || "application/octet-stream", upsert: true });
        if (errUpload) {
          falhasUpload.push(`${arq.nome}: ${errUpload.message}`);
          continue;
        }
        const { error: errAnexo } = await supabaseAdmin.from("anexos").insert({
          projeto_id: projeto.id,
          nome: arq.nome,
          tamanho: bytes.length,
          storage_path: path,
          enviado_por: "cliente",
        });
        if (errAnexo) falhasUpload.push(`${arq.nome}: ${errAnexo.message}`);
      } catch (e) {
        falhasUpload.push(`${arq.nome}: ${String(e)}`);
      }
    }

    await supabaseAdmin.from("timeline_eventos").insert({
      projeto_id: projeto.id,
      tipo: "mensagem",
      autor: integrador_nome || cliente_nome,
      autor_tipo: "cliente",
      texto: "Projeto enviado pelo portal público (avulso).",
    });

    // Automação: gera o rascunho da procuração (outorgante = cliente, outorgado = RT fixo da G4)
    // e já anexa + avisa no chat do projeto. Não bloqueia a resposta ao cliente se falhar
    // (ex.: ANTHROPIC_API_KEY ainda não configurada no Vercel) — fica pendente para gerar manualmente.
    try {
      const appUrl = Deno.env.get("APP_URL") || "https://g4-fluxo-tarick2.vercel.app";
      const respDoc = await fetch(`${appUrl}/api/gerar-documento`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projeto_id: projeto.id, tipo: "procuracao" }),
      });
      if (!respDoc.ok) {
        const corpo = await respDoc.json().catch(() => ({}));
        falhasUpload.push(`procuracao_automatica: ${corpo?.erro || respDoc.status}`);
      }
    } catch (e) {
      falhasUpload.push(`procuracao_automatica: ${String(e)}`);
    }

    return json({ ok: true, codigo: projeto.codigo, cpf: cliente_cpf, falhas_upload: falhasUpload });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

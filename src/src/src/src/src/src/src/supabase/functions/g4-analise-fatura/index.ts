import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });
}

function arrayBufferToBase64(buf: ArrayBuffer) {
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabaseAdmin.auth.getUser(token);
    if (!userData?.user) return json({ error: "não autenticado" }, 401);

    const { fatura_id } = await req.json();
    if (!fatura_id) return json({ error: "fatura_id é obrigatório" }, 400);

    const { data: fatura, error: errFatura } = await supabaseAdmin.from("faturas").select("*").eq("id", fatura_id).single();
    if (errFatura || !fatura) return json({ error: "fatura não encontrada" }, 404);

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) {
      await supabaseAdmin.from("faturas").update({ status_analise: "erro", erro_mensagem: "OPENAI_API_KEY não configurada nos secrets da função" }).eq("id", fatura_id);
      return json({ error: "OPENAI_API_KEY não configurada" }, 500);
    }

    const { data: arquivo, error: errDownload } = await supabaseAdmin.storage.from("faturas").download(fatura.arquivo_path);
    if (errDownload || !arquivo) {
      await supabaseAdmin.from("faturas").update({ status_analise: "erro", erro_mensagem: "não foi possível baixar o arquivo: " + String(errDownload) }).eq("id", fatura_id);
      return json({ error: "não foi possível baixar o arquivo" }, 500);
    }

    const buf = await arquivo.arrayBuffer();
    const base64 = arrayBufferToBase64(buf);
    const mime = arquivo.type || "image/jpeg";
    const dataUrl = `data:${mime};base64,${base64}`;

    const prompt = `Você é um assistente que extrai dados de faturas de energia elétrica brasileiras (sistema de compensação de energia / microgeração solar). Analise a imagem da fatura e retorne APENAS um JSON válido (sem markdown, sem texto adicional) com os campos:
{
  "mes_referencia": "MM/AAAA ou null",
  "consumo_kwh": numero ou null (energia consumida da rede no mês),
  "geracao_kwh": numero ou null (energia injetada/gerada no mês, se houver),
  "creditos_recebidos_kwh": numero ou null (créditos de energia gerados neste mês),
  "creditos_utilizados_kwh": numero ou null (créditos compensados/utilizados neste mês),
  "saldo_creditos_kwh": numero ou null (saldo acumulado de créditos),
  "valor_fatura": numero ou null (valor total a pagar em reais, só o número)
}
Se algum campo não aparecer na fatura, use null. Não invente valores.`;

    const aiResp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
        max_tokens: 500,
      }),
    });

    if (!aiResp.ok) {
      const errTxt = await aiResp.text();
      await supabaseAdmin.from("faturas").update({ status_analise: "erro", erro_mensagem: "erro da IA: " + errTxt.slice(0, 300) }).eq("id", fatura_id);
      return json({ error: "erro ao chamar IA: " + errTxt.slice(0, 300) }, 500);
    }

    const aiJson = await aiResp.json();
    const texto = aiJson.choices?.[0]?.message?.content || "";
    let extraido: Record<string, unknown> = {};
    try {
      const limpo = texto.replace(/```json|```/g, "").trim();
      extraido = JSON.parse(limpo);
    } catch (_e) {
      await supabaseAdmin.from("faturas").update({ status_analise: "erro", erro_mensagem: "não foi possível interpretar a resposta da IA", dados_extraidos: { bruto: texto } }).eq("id", fatura_id);
      return json({ error: "não foi possível interpretar a resposta da IA" }, 500);
    }

    await supabaseAdmin
      .from("faturas")
      .update({
        status_analise: "processado",
        mes_referencia: extraido.mes_referencia ?? null,
        consumo_kwh: extraido.consumo_kwh ?? null,
        geracao_kwh: extraido.geracao_kwh ?? null,
        creditos_recebidos_kwh: extraido.creditos_recebidos_kwh ?? null,
        creditos_utilizados_kwh: extraido.creditos_utilizados_kwh ?? null,
        saldo_creditos_kwh: extraido.saldo_creditos_kwh ?? null,
        valor_fatura: extraido.valor_fatura ?? null,
        dados_extraidos: extraido,
        erro_mensagem: null,
      })
      .eq("id", fatura_id);

    return json({ ok: true, dados: extraido });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

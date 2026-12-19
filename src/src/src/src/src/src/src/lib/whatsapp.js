// Envio de WhatsApp via API oficial da Meta (Cloud API), mesmo numero ja aprovado da G4.
// Requer as variaveis de ambiente WHATSAPP_TOKEN e WHATSAPP_PHONE_ID no Vercel.
// Usa mensagem de template aprovado (funciona a qualquer hora, fora da janela de 24h).
export async function enviarWhatsappTemplate({ destino, template, parametros }) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) {
    return { ok: false, configurado: false, erro: "WHATSAPP_TOKEN/WHATSAPP_PHONE_ID nao configurados" };
  }
  if (!destino) {
    return { ok: false, configurado: true, erro: "numero de destino vazio" };
  }
  try {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: destino.replace(/\D/g, ""),
        type: "template",
        template: {
          name: template,
          language: { code: "pt_BR" },
          components: [
            {
              type: "body",
              parameters: parametros.map((texto) => ({ type: "text", text: String(texto) })),
            },
          ],
        },
      }),
    });
    const corpo = await resp.json().catch(() => ({}));
    return { ok: resp.ok, configurado: true, status: resp.status, corpo };
  } catch (e) {
    return { ok: false, configurado: true, erro: String(e?.message || e) };
  }
}

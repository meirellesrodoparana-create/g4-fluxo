// E-mail via Gmail SMTP (mesma credencial usada pela função g4-notificacoes no Supabase).
// Requer GMAIL_USER e GMAIL_APP_PASSWORD no Vercel. Sem eles, retorna configurado:false
// e o chamador registra "nao_configurado" — mesmo padrão de lib/stripeApi.js e lib/whatsapp.js.
import nodemailer from "nodemailer";

export async function enviarEmailNotificacao({ destinatarios, assunto, html }) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return { ok: false, configurado: false, erro: "GMAIL_USER/GMAIL_APP_PASSWORD nao configurados no Vercel" };
  const lista = (destinatarios || []).filter(Boolean);
  if (!lista.length) return { ok: false, configurado: true, erro: "sem destinatarios com e-mail cadastrado" };
  try {
    const transporter = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
    await transporter.sendMail({ from: `"G4 Fluxo" <${user}>`, to: lista.join(","), subject: assunto, html });
    return { ok: true };
  } catch (e) {
    return { ok: false, configurado: true, erro: String(e?.message || e) };
  }
}

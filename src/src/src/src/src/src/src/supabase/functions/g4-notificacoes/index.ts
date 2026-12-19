import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.14";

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
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

function gerarSenha() {
  return Math.random().toString(36).slice(-6) + Math.random().toString(36).slice(-4).toUpperCase();
}

async function enviarEmail(destinatario: string, assunto: string, html: string) {
  const user = Deno.env.get("GMAIL_USER");
  const pass = Deno.env.get("GMAIL_APP_PASSWORD");
  if (!user || !pass) throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD não configurados nos secrets da função");
  const transporter = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  await transporter.sendMail({ from: `"G4 Fluxo" <${user}>`, to: destinatario, subject: assunto, html });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabaseAdmin.auth.getUser(token);
    const user = userData?.user;
    if (!user) return json({ error: "não autenticado" }, 401);

    const { data: perfil } = await supabaseAdmin.from("usuarios").select("tipo").eq("id", user.id).single();

    const body = await req.json();

    if (body.acao === "criar_usuario") {
      if (!perfil || perfil.tipo !== "admin") return json({ error: "apenas administradores podem criar acessos" }, 403);
      const { email, nome, tipo, empresa_id, projeto_id, funcao, permissoes, appUrl } = body;
      if (!email || !nome || !tipo) return json({ error: "email, nome e tipo são obrigatórios" }, 400);
      const senha = gerarSenha();
      const { data: novo, error } = await supabaseAdmin.auth.admin.createUser({
        email, password: senha, email_confirm: true,
      });
      if (error) return json({ error: error.message }, 400);
      const { error: errPerfil } = await supabaseAdmin.from("usuarios").insert({
        id: novo.user.id, nome, email, tipo,
        empresa_id: empresa_id || null, projeto_id: projeto_id || null, funcao: funcao || null,
        permissoes: permissoes || {}, ativo: true,
      });
      if (errPerfil) return json({ error: errPerfil.message }, 400);
      try {
        await enviarEmail(email, "Seu acesso ao G4 Fluxo", `
          <p>Olá, ${nome}!</p>
          <p>Seu acesso ao sistema de gestão de projetos da G4 Engenharia foi criado.</p>
          <p><b>Link de acesso:</b> ${appUrl || "(peça o link ao administrador)"}<br>
          <b>E-mail:</b> ${email}<br>
          <b>Senha provisória:</b> ${senha}</p>
          <p>Recomendamos trocar a senha após o primeiro acesso.</p>`);
      } catch (e) {
        return json({ ok: true, aviso: "usuário criado, mas o e-mail não pôde ser enviado: " + String(e) });
      }
      return json({ ok: true });
    }

    if (body.acao === "notificar_evento") {
      const { destinatario, projetoNome, projetoCodigo, tipo, deEtapa, paraEtapa, mensagem } = body;
      if (!destinatario) return json({ error: "destinatario é obrigatório" }, 400);
      let assunto: string, html: string;
      if (tipo === "mudanca_etapa") {
        assunto = `Projeto #${projetoCodigo} avançou de etapa`;
        html = `<p>O projeto <b>${projetoNome}</b> (#${projetoCodigo}) passou de "${deEtapa}" para "<b>${paraEtapa}</b>".</p>`;
      } else {
        assunto = `Pendência no projeto #${projetoCodigo}`;
        html = `<p>O projeto <b>${projetoNome}</b> (#${projetoCodigo}) tem uma pendência:</p><p>${mensagem || ""}</p>`;
      }
      await enviarEmail(destinatario, assunto, html);
      return json({ ok: true });
    }

    return json({ error: "ação desconhecida" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

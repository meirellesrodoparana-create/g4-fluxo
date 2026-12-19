"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

const BENEFICIOS = [
  { icone: "⚡", titulo: "Projetos em um só lugar", texto: "Acompanhe cada etapa do seu projeto fotovoltaico, do cadastro à homologação." },
  { icone: "📋", titulo: "Protocolo e vistoria sem dor de cabeça", texto: "Memorial, procuração e TRT gerados e organizados automaticamente pela equipe G4." },
  { icone: "💬", titulo: "Atendimento direto com a engenharia", texto: "Fale com o time técnico e tire dúvidas sem sair da plataforma." },
];

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setErro("");
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setLoading(false);
    if (error) {
      setErro(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message);
      return;
    }
    router.push("/app");
  }

  return (
    <main className="min-h-screen flex">
      {/* Coluna da marca */}
      <section
        className="hidden lg:flex w-1/2 flex-col justify-between p-12"
        style={{ background: "var(--bg)" }}
      >
        <div className="flex items-center gap-2">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-bold"
            style={{ background: "var(--accent)", color: "var(--bg)" }}
          >
            G4
          </div>
          <div className="leading-tight">
            <div className="display font-bold">G4 Fluxo</div>
            <div className="text-[10px] tracking-widest" style={{ color: "var(--muted)" }}>G4 ENGENHARIA</div>
          </div>
        </div>

        <div className="max-w-md">
          <h1 className="display text-3xl font-bold mb-3">
            Gestão de projetos fotovoltaicos, do início à homologação.
          </h1>
          <p className="text-sm mb-10" style={{ color: "var(--muted)" }}>
            A plataforma que conecta clientes e engenharia da G4 em um único fluxo.
          </p>

          <div className="space-y-6">
            {BENEFICIOS.map((b) => (
              <div key={b.titulo} className="flex gap-3">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: "var(--bg2)", border: "1px solid var(--border)" }}
                >
                  {b.icone}
                </div>
                <div>
                  <div className="font-semibold text-sm mb-0.5">{b.titulo}</div>
                  <div className="text-xs" style={{ color: "var(--muted)" }}>{b.texto}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs" style={{ color: "var(--muted)" }}>
          © 2026 G4 Engenharia. Todos os direitos reservados.
        </p>
      </section>

      {/* Coluna do formulário */}
      <section
        className="flex-1 flex items-center justify-center px-6 py-12"
        style={{ background: "var(--bg2)" }}
      >
        <form onSubmit={entrar} className="w-full max-w-sm">
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm"
              style={{ background: "var(--accent)", color: "var(--bg)" }}
            >
              G4
            </div>
            <div className="display font-bold">G4 Fluxo</div>
          </div>

          <h2 className="display text-2xl font-bold mb-1">Entrar</h2>
          <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
            Use seu e-mail e senha cadastrados pela G4.
          </p>

          <label className="block text-sm mb-1">E-mail</label>
          <input
            type="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full mb-4 px-3 py-2.5 rounded-lg bg-transparent border outline-none"
            style={{ borderColor: "var(--border)" }}
          />

          <label className="block text-sm mb-1">Senha</label>
          <input
            type="password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="w-full mb-4 px-3 py-2.5 rounded-lg bg-transparent border outline-none"
            style={{ borderColor: "var(--border)" }}
          />

          {erro && <p className="text-sm mb-4" style={{ color: "#ff6b6b" }}>{erro}</p>}

          <button disabled={loading} className="btn-accent w-full py-2.5 rounded-lg font-semibold">
            {loading ? "Entrando..." : "Entrar"}
          </button>

          <p className="text-xs mt-6 text-center" style={{ color: "var(--muted)" }}>
            Ainda não tem acesso? Fale com a equipe G4 Engenharia.
          </p>
        </form>
      </section>
    </main>
  );
}

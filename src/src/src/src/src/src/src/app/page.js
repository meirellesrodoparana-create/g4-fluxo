import Link from "next/link";

async function getNoticiasEnergia() {
  try {
    const res = await fetch("https://eixos.com.br/feed/", {
      next: { revalidate: 3600 },
      headers: { "User-Agent": "G4FluxoBot/1.0" },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const blocos = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 3);
    return blocos
      .map(([, bloco]) => {
        const tituloBruto =
          (bloco.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/) || [])[1] || "";
        const link = (bloco.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "";
        const pubDate = (bloco.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "";
        const data = pubDate ? new Date(pubDate) : null;
        return {
          titulo: tituloBruto.trim(),
          link: link.trim(),
          dataFormatada:
            data && !Number.isNaN(data.getTime())
              ? data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
              : "",
        };
      })
      .filter((n) => n.titulo && n.link);
  } catch {
    return [];
  }
}

const AREAS = [
  {
    numero: "01",
    titulo: "Solar fotovoltaico",
    texto:
      "Micro e minigeracao conforme a Lei 14.300 e a REN ANEEL n 1.000/2021: diagrama unifilar, memorial descritivo, formularios de acesso e acompanhamento do protocolo ate a vistoria.",
  },
  {
    numero: "02",
    titulo: "Subestacoes e media tensao",
    texto:
      "Projeto de subestacao abrigada, aerea ou em cabine, estudo de seletividade e protecao, parametrizacao de reles (IEC 61850) e planejamento de desligamento programado.",
  },
  {
    numero: "03",
    titulo: "Instalacoes de baixa tensao",
    texto:
      "Projeto eletrico predial, comercial e industrial conforme a NBR 5410, SPDA conforme a NBR 5419, laudos tecnicos, PIE (NR-10) e aumento de carga junto a distribuidora.",
  },
];

const BRAND_FONTS = `
  @import url('https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,700;0,800;1,800&family=Inter:wght@400;500;600&display=swap');
  .g4-display { font-family: 'Montserrat', sans-serif; font-weight: 800; letter-spacing: -0.01em; }
  .g4-display-i { font-family: 'Montserrat', sans-serif; font-weight: 800; font-style: italic; letter-spacing: -0.01em; }
  .g4-body { font-family: 'Inter', sans-serif; }
`;

const C = {
  azul: "#263783",
  noite: "#141C4A",
  amarelo: "#F5B400",
  nevoa: "#E8ECF7",
  grafite: "#2B2F38",
};

export default async function Landing() {
  const noticias = await getNoticiasEnergia();

  return (
    <main className="g4-body" style={{ background: "#FFFFFF", color: C.grafite }}>
      <style dangerouslySetInnerHTML={{ __html: BRAND_FONTS }} />

      {/* Faixa diagonal de assinatura */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          width: "14px",
          height: "100vh",
          background: `linear-gradient(180deg, ${C.amarelo} 0%, ${C.azul} 33%, ${C.azul} 66%, #FFFFFF 66%)`,
          zIndex: 50,
        }}
      />

      <nav className="flex items-center justify-between px-6 md:px-16 py-6 border-b" style={{ borderColor: C.nevoa }}>
        <span className="g4-display text-xl" style={{ color: C.azul }}>
          G4<span style={{ color: C.amarelo }}>FLUXO</span>
        </span>
        <Link
          href="/login"
          className="g4-body px-5 py-2 rounded text-sm font-semibold"
          style={{ background: C.noite, color: "#FFFFFF" }}
        >
          Entrar
        </Link>
      </nav>

      {/* Hero */}
      <section className="px-6 md:px-16 pt-20 pb-16 md:pb-24" style={{ background: C.noite }}>
        <div className="max-w-3xl">
          <p className="g4-body text-xs font-semibold tracking-widest uppercase mb-5" style={{ color: C.amarelo }}>
            G4 Engenharia - projetos eletricos e fotovoltaicos
          </p>
          <h1 className="g4-display-i text-4xl md:text-6xl leading-[1.05] mb-7" style={{ color: "#FFFFFF" }}>
            Do primeiro contato ao protocolo na distribuidora.
          </h1>
          <p className="g4-body text-base md:text-lg max-w-xl" style={{ color: "#C7D0F0" }}>
            A G4 Fluxo organiza cada projeto fotovoltaico da G4 Engenharia em um
            unico pipeline - atendimento, documentacao tecnica, protocolo e
            entrega - com visibilidade real para a equipe e para o cliente.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link
              href="/login"
              className="g4-body px-7 py-3 rounded font-semibold"
              style={{ background: C.amarelo, color: C.noite }}
            >
              Acessar o sistema
            </Link>
            <Link
              href="/portal"
              className="g4-body px-7 py-3 rounded font-semibold border"
              style={{ borderColor: "rgba(255,255,255,0.3)", color: "#FFFFFF" }}
            >
              Sou cliente - enviar projeto
            </Link>
          </div>
        </div>
      </section>

      {/* Areas de atuacao */}
      <section className="px-6 md:px-16 py-20">
        <h2 className="g4-display text-2xl md:text-3xl mb-12" style={{ color: C.azul }}>
          Areas de atuacao
        </h2>
        <div className="grid gap-10 md:grid-cols-3">
          {AREAS.map((a) => (
            <div key={a.titulo} className="pl-5 border-l-2" style={{ borderColor: C.amarelo }}>
              <span className="g4-display text-sm block mb-3" style={{ color: C.amarelo }}>
                {a.numero}
              </span>
              <h3 className="g4-display text-lg mb-3" style={{ color: C.grafite }}>
                {a.titulo}
              </h3>
              <p className="g4-body text-sm leading-relaxed" style={{ color: "#5B6B8C" }}>
                {a.texto}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Calculadora */}
      <section className="px-6 md:px-16 py-20" style={{ background: C.nevoa }}>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="max-w-xl">
            <h2 className="g4-display text-2xl md:text-3xl mb-3" style={{ color: C.azul }}>
              Quanto voce pode economizar com energia solar?
            </h2>
            <p className="g4-body text-sm" style={{ color: "#5B6B8C" }}>
              Informe o valor da sua conta de luz e receba uma estimativa inicial
              do sistema ideal. O dimensionamento final - com base na sua fatura,
              no telhado e nas condicoes do local - e sempre feito pela nossa
              engenharia.
            </p>
          </div>
          <Link
            href="/login"
            className="g4-body px-7 py-3 rounded font-semibold whitespace-nowrap"
            style={{ background: C.azul, color: "#FFFFFF" }}
          >
            Acessar o sistema
          </Link>
        </div>
      </section>

      {/* Noticias */}
      {noticias.length > 0 && (
        <section className="px-6 md:px-16 py-20">
          <h2 className="g4-display text-2xl md:text-3xl mb-10" style={{ color: C.azul }}>
            Noticias do setor energetico
          </h2>
          <div className="grid gap-px md:grid-cols-3" style={{ background: C.nevoa }}>
            {noticias.map((n) => (
              <a
                key={n.link}
                href={n.link}
                target="_blank"
                rel="noopener noreferrer"
                className="g4-body p-6 block hover:opacity-80 transition-opacity"
                style={{ background: "#FFFFFF" }}
              >
                {n.dataFormatada && (
                  <span className="text-xs font-semibold uppercase" style={{ color: C.amarelo }}>
                    {n.dataFormatada}
                  </span>
                )}
                <p className="mt-2 text-sm font-medium leading-snug" style={{ color: C.grafite }}>
                  {n.titulo}
                </p>
              </a>
            ))}
          </div>
          <p className="g4-body text-xs mt-5" style={{ color: "#9AA6C0" }}>
            Fonte: Eixos - noticias de energia e mercado.
          </p>
        </section>
      )}

      <footer
        className="g4-body px-6 md:px-16 py-10 text-xs flex flex-col md:flex-row gap-2 md:items-center md:justify-between"
        style={{ background: C.noite, color: "#9AA6C0" }}
      >
        <span>G4 Engenharia - projetos fotovoltaicos, subestacoes e instalacoes eletricas.</span>
        <span>(c) 2026 G4 Fluxo</span>
      </footer>
    </main>
  );
}

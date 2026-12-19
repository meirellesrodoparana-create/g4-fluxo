import "./globals.css";

export const metadata = {
  title: "G4 Fluxo — G4 Engenharia",
  description: "Plataforma de gestão de projetos fotovoltaicos da G4 Engenharia",
};

const selectFix = `
select { color-scheme: dark; }
:root[data-theme="claro"] select { color-scheme: light; }
select option, select optgroup { background-color: var(--bg2, #082B59); color: var(--text, #FFFFFF); }
`;

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <head>
        <style dangerouslySetInnerHTML={{ __html: selectFix }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

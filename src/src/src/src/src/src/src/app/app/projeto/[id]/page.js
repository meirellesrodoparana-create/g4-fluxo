export const instant = false;

import ProjetoClient from "./ProjetoClient";

export default async function Page({ params }) {
  const { id } = await params;
  return <ProjetoClient id={id} />;
}

export const instant = false;

import IntegradorDetalheClient from "./IntegradorDetalheClient";

export default async function Page({ params }) {
  const { id } = await params;
  return <IntegradorDetalheClient id={id} />;
}

import {
  ChamadaFinal,
  ComoFunciona,
  Cabecalho,
  Hero,
  PorDentro,
  Recursos,
  Rodape,
} from "@/components/landing/landing";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-page text-text">
      <Cabecalho />
      <main className="flex-1">
        <Hero />
        <ComoFunciona />
        <Recursos />
        <PorDentro />
        <ChamadaFinal />
      </main>
      <Rodape />
    </div>
  );
}

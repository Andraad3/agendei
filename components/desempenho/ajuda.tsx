/**
 * Texto de ajuda: o que cada número quer dizer e a privacidade. Curto de propósito.
 * `dias` é o período escolhido: a previsão olha os próximos N dias a partir de agora.
 */
export function AjudaDasMetricas({ dias }: { dias: number }) {
  return (
    <details className="rounded-md border border-border bg-surface px-4 sm:py-3 text-sm text-muted">
      <summary className="min-h-11 cursor-pointer content-center font-medium text-text sm:min-h-0">Como lemos estes números</summary>
      <div className="mt-2 space-y-2 pb-3 sm:pb-0">
        <p>
          <span className="font-medium text-text">Visitantes</span> são pessoas diferentes por dia. O identificador muda todo dia,
          então a mesma pessoa conta uma vez em cada dia do período.
        </p>
        <p>
          <span className="font-medium text-text">Reservas</span> são as criadas no período. A <span className="font-medium text-text">conversão</span> é
          reservas ÷ visitantes.
        </p>
        <p>
          A <span className="font-medium text-text">receita</span> usa a data do atendimento e o preço gravado na reserva. Realizada: atendimentos
          já feitos no período. Prevista: confirmadas que começam nos próximos {dias} dias, a partir de agora (não depende do período
          comparado, então esse cartão não tem variação). Perdida: cancelamentos e faltas no período. O{" "}
          <span className="font-medium text-text">ticket médio</span> é a receita realizada dividida pelos atendimentos realizados.
        </p>
        <p>
          Os períodos são dias inteiros no fuso do seu negócio, incluindo hoje, e são comparados com o período anterior de mesmo tamanho.
        </p>
        <p>
          Não usamos cookies de rastreio nem guardamos endereço IP, navegador ou dados de quem visita. Os eventos ficam no nosso banco e são
          apagados depois de 400 dias.
        </p>
      </div>
    </details>
  );
}

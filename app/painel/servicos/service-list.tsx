"use client";

import { useState } from "react";
import { Pencil, Plus, BriefcaseBusiness } from "lucide-react";
import { Button, Card, EmptyState, Lozenge, PageHeader } from "@/components/ui";
import { formatCentsForInput } from "@/lib/validation/services";
import { ServiceForm } from "./service-form";
import { FotosServico, type FotoDoPainel } from "./fotos-servico";
import { FotoComFallback } from "@/components/ui/foto-com-fallback";
import { colorsForOrderedKeys } from "@/components/ui/avatar";

type Service = { id: string; name: string; duration_minutes: number; price_cents: number; active: boolean };
export function ServiceList({ data, fotos }: { data: Service[]; fotos: Record<string, FotoDoPainel[]> }) {
  const [newOpen, setNewOpen] = useState(false);
  const serviceColors = colorsForOrderedKeys(data.map((service) => service.id));
  return <div className="flex flex-col gap-5">
    <PageHeader title="Serviços" eyebrow="Negócio" tone="purple" icon={BriefcaseBusiness} description="Organize os atendimentos disponíveis na sua página de reservas." actions={<Button onClick={() => setNewOpen(!newOpen)} aria-expanded={newOpen}><Plus size={16}/>Novo serviço</Button>} />
    <p className="-mt-3 text-sm text-muted">Serviços inativos somem da página de reserva, mas continuam no histórico.</p>
    {newOpen && <Card><h2 className="mb-4 text-sm font-semibold">Novo serviço</h2><ServiceForm/></Card>}
    <section className="overflow-hidden rounded-lg border border-border bg-surface" aria-label="Lista de serviços">
      <div className="grid max-sm:sr-only grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-cols-[minmax(0,1fr)_100px_110px_90px_90px] gap-3 border-b border-border bg-hover px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-subtle"><span>Serviço</span><span className="hidden sm:block">Duração</span><span className="hidden sm:block">Preço</span><span>Status</span><span className="sr-only">Ações</span></div>
      {data.length === 0 ? <div className="p-4"><EmptyState icon={<BriefcaseBusiness size={22}/>} title="Nenhum serviço cadastrado" description="Crie o primeiro serviço para sua página de reservas." action={<Button onClick={() => setNewOpen(true)}>Novo serviço</Button>}/></div> : data.map((service) => <details key={service.id} className="group border-b border-border last:border-0">
        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-cols-[minmax(0,1fr)_100px_110px_90px_90px] items-center gap-3 px-4 py-3 text-sm hover:bg-page [&::-webkit-details-marker]:hidden"><span className="flex min-w-0 items-center gap-3"><ServiceThumb capa={fotos[service.id]?.[0]} tone={serviceTone(serviceColors.get(service.id) ?? "blue")}/><span className="flex min-w-0 flex-col"><span className="truncate font-medium">{service.name}</span><span className="text-xs text-muted sm:hidden">{service.duration_minutes} min · R$ {formatCentsForInput(service.price_cents)}</span></span></span><span className="hidden text-muted sm:block">{service.duration_minutes} min</span><span className="hidden text-muted sm:block">R$ {formatCentsForInput(service.price_cents)}</span><span><Lozenge tone={service.active ? "success" : "neutral"}>{service.active ? "Ativo" : "Inativo"}</Lozenge></span><span className="inline-flex items-center gap-1 text-xs font-medium text-muted"><Pencil size={14}/>Editar</span></summary>
        <div className="flex flex-col gap-6 border-t border-border bg-page p-4"><ServiceForm service={{ id: service.id, name: service.name, durationMinutes: service.duration_minutes, priceInput: formatCentsForInput(service.price_cents), active: service.active }}/><FotosServico servicoId={service.id} fotos={fotos[service.id] ?? []}/></div>
      </details>)}
    </section>
  </div>;
}

/** Primeira foto do serviço como miniatura; sem foto, o ícone colorido de sempre. */
function ServiceThumb({ capa, tone }: { capa: FotoDoPainel | undefined; tone: string }) {
  const icone = (
    <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`} aria-hidden="true">
      <BriefcaseBusiness size={17}/>
    </span>
  );
  if (!capa) return icone;
  return (
    <FotoComFallback
      src={capa.url}
      alt=""
      tamanho={36}
      className="size-9 shrink-0 rounded-lg object-cover"
      fallback={icone}
    />
  );
}

function serviceTone(color: string) {
  const tones: Record<string, string> = { blue: "bg-blue-soft text-blue-strong", orange: "bg-orange-soft text-orange-strong", purple: "bg-purple-soft text-purple-strong", green: "bg-green-soft text-green-strong", magenta: "bg-magenta-soft text-magenta-strong", teal: "bg-teal-soft text-teal-strong", yellow: "bg-yellow-soft text-yellow-strong", red: "bg-red-soft text-red-strong" };
  return tones[color] ?? tones.blue;
}

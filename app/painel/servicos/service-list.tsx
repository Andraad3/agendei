"use client";

import { useState, useTransition } from "react";
import { BriefcaseBusiness, Clock3, Pencil, Plus } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, PageHeader, Tabs, ToastProvider, useToast } from "@/components/ui";
import { FotoComFallback } from "@/components/ui/foto-com-fallback";
import { formatCentsForInput } from "@/lib/validation/services";
import { idleState } from "@/lib/validation/common";
import { deleteService } from "./actions";
import { ServiceForm } from "./service-form";
import { FotosServico, type FotoDoPainel } from "./fotos-servico";

type Service = { id: string; name: string; duration_minutes: number; price_cents: number; active: boolean };

export function ServiceList(props: { data: Service[]; fotos: Record<string, FotoDoPainel[]> }) {
  return <ToastProvider><Catalogo {...props} /></ToastProvider>;
}

function Catalogo({ data, fotos }: { data: Service[]; fotos: Record<string, FotoDoPainel[]> }) {
  const [editor, setEditor] = useState<string | null>(null);
  const { notificar } = useToast();
  const servico = data.find(({ id }) => id === editor);
  const abrirNovo = () => setEditor("novo");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Serviços"
        description="Gerencie os serviços que aparecem na sua página de reservas."
        actions={data.length > 0 && <Button onClick={abrirNovo}><Plus size={16} aria-hidden="true" />Novo serviço</Button>}
      />
      {data.length === 0 ? (
        <EmptyState
          icon={<BriefcaseBusiness size={22} />}
          title="Nenhum serviço cadastrado"
          description="Crie o primeiro serviço para sua página de reservas."
          action={<Button onClick={abrirNovo}><Plus size={16} aria-hidden="true" />Novo serviço</Button>}
        />
      ) : (
        <ul aria-label="Lista de serviços" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((item) => (
            <li key={item.id} className="min-w-0">
              <Card className="h-full overflow-hidden">
                <ServiceCover capa={fotos[item.id]?.[0]} ativo={item.active} />
                <div className="mt-4 flex min-w-0 items-start justify-between gap-2">
                  <h2 title={item.name} className="truncate text-base font-semibold">{item.name}</h2>
                  <Badge tone={item.active ? "success" : "neutral"}>{item.active ? "Ativo" : "Inativo"}</Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="inline-flex items-center gap-1.5 text-muted"><Clock3 size={15} aria-hidden="true" />{item.duration_minutes} min</span>
                  <span className="font-medium tabular-nums">R$ {formatCentsForInput(item.price_cents)}</span>
                </div>
                <Button
                  variant="default"
                  className="mt-4 w-full"
                  aria-label={`Editar ${item.name}`}
                  aria-haspopup="dialog"
                  onClick={() => setEditor(item.id)}
                >
                  <Pencil size={15} aria-hidden="true" />Editar
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {editor && (
        <EditorServico
          key={editor}
          servico={servico}
          fotos={servico ? fotos[servico.id] ?? [] : []}
          fechar={() => setEditor(null)}
          concluir={(mensagem) => {
            setEditor(null);
            notificar(mensagem, { tone: "success" });
          }}
        />
      )}
    </div>
  );
}

function ServiceCover({ capa, ativo }: { capa?: FotoDoPainel; ativo: boolean }) {
  const fallback = (
    <div className="grid h-full place-items-center text-muted" aria-hidden="true">
      <BriefcaseBusiness size={28} />
    </div>
  );
  return (
    <div className="aspect-[2/1] overflow-hidden rounded-md bg-hover">
      {capa?.url ? (
        <FotoComFallback
          src={capa.url}
          alt={capa.alt ?? ""}
          tamanho={480}
          className={`h-full w-full object-cover ${ativo ? "" : "grayscale opacity-70"}`}
          fallback={fallback}
        />
      ) : fallback}
    </div>
  );
}

function EditorServico({ servico, fotos, fechar, concluir }: {
  servico?: Service;
  fotos: FotoDoPainel[];
  fechar: () => void;
  concluir: (mensagem: string) => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string>();
  const [excluindo, excluir] = useTransition();
  const [salvando, setSalvando] = useState(false);

  const dados = (
    <ServiceForm
      service={servico && {
        id: servico.id,
        name: servico.name,
        durationMinutes: servico.duration_minutes,
        priceInput: formatCentsForInput(servico.price_cents),
        active: servico.active,
      }}
      aoSalvar={concluir}
      aoCancelar={fechar}
      aoSalvarPendente={setSalvando}
      aoExcluir={servico ? () => { setErro(undefined); setConfirmar(true); } : undefined}
    />
  );

  return (
    <Dialog open onClose={fechar} bloqueado={salvando || confirmar} titulo={servico ? `Editar ${servico.name}` : "Novo serviço"} tamanho={servico ? "lg" : "md"}
      rodape={servico && <Button variant="default" onClick={fechar} disabled={salvando}>Fechar edição</Button>}
    >
      {servico ? (
        <>
          <Tabs rotulo="Edição do serviço" abas={[
            { id: "dados", rotulo: "Dados", conteudo: dados },
            { id: "fotos", rotulo: "Fotos", conteudo: <ToastProvider><FotosServico servicoId={servico.id} fotos={fotos} /></ToastProvider> },
          ]} />
          <ConfirmDialog
            open={confirmar}
            onClose={() => setConfirmar(false)}
            titulo="Excluir serviço?"
            descricao={`“${servico.name}” será removido da lista de serviços.`}
            confirmarRotulo={excluindo ? "Excluindo…" : "Excluir serviço"}
            perigo
            pendente={excluindo}
            erro={erro}
            onConfirm={() => excluir(async () => {
              const form = new FormData();
              form.set("id", servico.id);
              const resultado = await deleteService(idleState, form);
              if (resultado.ok) concluir(resultado.message ?? "Serviço excluído.");
              else setErro(resultado.message);
            })}
          />
        </>
      ) : dados}
    </Dialog>
  );
}

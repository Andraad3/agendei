"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, Users } from "lucide-react";
import { Avatar, Badge, Button, Card, ConfirmDialog, Dialog, EmptyState, PageHeader, PhotoUpload, Tabs, ToastProvider, colorsForOrderedKeys, useToast } from "@/components/ui";
import type { EstadoDeAcesso } from "@/lib/profissional/convites";
import { seloDoProfissional } from "@/lib/profissional/selo";
import { idleState } from "@/lib/validation/common";
import { AcessoProfissional } from "./acesso-profissional";
import { deleteStaff } from "./actions";
import { StaffForm } from "./staff-form";
import { enviarFotoDoProfissional, removerFotoDoProfissional } from "./foto-actions";

type Staff = { id: string; name: string; email: string | null; active: boolean; fotoUrl: string | null };
type Service = { id: string; name: string; active: boolean };

type Props = {
  staffList: Staff[];
  services: Service[];
  serviceIdsByStaff: Record<string, string[]>;
  estadosDeAcesso: Record<string, EstadoDeAcesso>;
};

export function StaffList(props: Props) {
  return <ToastProvider><Equipe {...props} /></ToastProvider>;
}

function Equipe({ staffList, services, serviceIdsByStaff, estadosDeAcesso }: Props) {
  const [editor, setEditor] = useState<string | null>(null);
  const { notificar } = useToast();
  const staffColors = colorsForOrderedKeys(staffList.map((staff) => staff.id));
  const staff = staffList.find(({ id }) => id === editor);
  const abrirNovo = () => setEditor("novo");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Profissionais"
        description="Gerencie sua equipe, os serviços que cada pessoa faz e o acesso ao painel."
        actions={staffList.length > 0 && <Button onClick={abrirNovo}><Plus size={16} aria-hidden="true" />Novo profissional</Button>}
      />
      {staffList.length === 0 ? (
        <EmptyState
          icon={<Users size={22} />}
          title="Nenhum profissional cadastrado"
          description="Adicione sua equipe para configurar horários e serviços."
          action={<Button onClick={abrirNovo}><Plus size={16} aria-hidden="true" />Novo profissional</Button>}
        />
      ) : (
        <ul aria-label="Lista de profissionais" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {staffList.map((item) => {
            const selo = seloDoProfissional(item.active, estadosDeAcesso[item.id] ?? "sem-acesso");
            return (
              <li key={item.id} className="min-w-0">
                <Card className="h-full">
                  <div className="flex min-w-0 items-center gap-4">
                    <Avatar name={item.name} colorKey={staffColors.get(item.id) ?? item.id} src={item.fotoUrl} size="lg" decorative />
                    <h2 title={item.name} className="min-w-0 truncate text-base font-semibold">{item.name}</h2>
                  </div>
                  <div className="mt-3"><Badge tone={selo.tom}>{selo.texto}</Badge></div>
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
            );
          })}
        </ul>
      )}
      {editor && (
        <EditorProfissional
          key={editor}
          staff={staff}
          services={services}
          serviceIds={serviceIdsByStaff[editor] ?? []}
          estado={estadosDeAcesso[editor] ?? "sem-acesso"}
          colorKey={staffColors.get(editor) ?? editor}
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

function EditorProfissional({ staff, services, serviceIds, estado, colorKey, fechar, concluir }: {
  staff?: Staff;
  services: Service[];
  serviceIds: string[];
  estado: EstadoDeAcesso;
  colorKey: string;
  fechar: () => void;
  concluir: (mensagem: string) => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string>();
  const [excluindo, excluir] = useTransition();
  const [salvando, setSalvando] = useState(false);

  const dados = (
    <StaffForm
      staff={staff && { ...staff, serviceIds }}
      services={services}
      aoSalvar={concluir}
      aoCancelar={fechar}
      aoSalvarPendente={setSalvando}
      aoExcluir={staff ? () => { setErro(undefined); setConfirmar(true); } : undefined}
    />
  );

  return (
    <Dialog open onClose={fechar} bloqueado={salvando || confirmar} titulo={staff ? `Editar ${staff.name}` : "Novo profissional"} tamanho={staff ? "lg" : "md"}
      rodape={staff && <Button variant="default" onClick={fechar} disabled={salvando}>Fechar edição</Button>}
    >
      {staff ? (
        <>
          <Tabs rotulo="Edição do profissional" abas={[
            { id: "dados", rotulo: "Dados", conteudo: dados },
            { id: "foto", rotulo: "Foto", conteudo: (
              <ToastProvider>
                <FotoProfissional staff={staff} colorKey={colorKey} />
              </ToastProvider>
            ) },
            { id: "acesso", rotulo: "Acesso", conteudo: (
              <ToastProvider>
                <AcessoProfissional staffId={staff.id} nome={staff.name} email={staff.email} estado={estado} />
              </ToastProvider>
            ) },
          ]} />
          <ConfirmDialog
            open={confirmar}
            onClose={() => setConfirmar(false)}
            titulo="Excluir profissional?"
            descricao={`“${staff.name}” será removido da equipe.`}
            confirmarRotulo={excluindo ? "Excluindo…" : "Excluir profissional"}
            perigo
            pendente={excluindo}
            erro={erro}
            onConfirm={() => excluir(async () => {
              const form = new FormData();
              form.set("id", staff.id);
              const resultado = await deleteStaff(idleState, form);
              if (resultado.ok) concluir(resultado.message ?? "Profissional excluído.");
              else setErro(resultado.message);
            })}
          />
        </>
      ) : dados}
    </Dialog>
  );
}

function FotoProfissional({ staff, colorKey }: { staff: Staff; colorKey: string }) {
  const { notificar } = useToast();
  return (
    <PhotoUpload
      nome={staff.name}
      colorKey={colorKey}
      fotoUrl={staff.fotoUrl}
      campos={{ staffId: staff.id }}
      enviar={enviarFotoDoProfissional}
      remover={removerFotoDoProfissional}
      confirmarRemocao="dialog"
      titulo="Foto do profissional"
      nivelTitulo={3}
      aoConcluir={(mensagem) => notificar(mensagem, { tone: "success" })}
    />
  );
}

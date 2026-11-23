"use client";

import { useState } from "react";
import { Pencil, Plus, Users } from "lucide-react";
import { colorsForOrderedKeys } from "@/components/ui/avatar";
import { Avatar, Button, Card, EmptyState, Lozenge, PageHeader, PhotoUpload } from "@/components/ui";
import type { EstadoDeAcesso } from "@/lib/profissional/convites";
import { AcessoProfissional, ROTULO_DO_ACESSO } from "./acesso-profissional";
import { StaffForm } from "./staff-form";
import { enviarFotoDoProfissional, removerFotoDoProfissional } from "./foto-actions";

type Staff = { id: string; name: string; email: string | null; active: boolean; fotoUrl: string | null };
type Service = { id: string; name: string; active: boolean };

export function StaffList({
  staffList,
  services,
  serviceIdsByStaff,
  estadosDeAcesso,
}: {
  staffList: Staff[];
  services: Service[];
  serviceIdsByStaff: Record<string, string[]>;
  estadosDeAcesso: Record<string, EstadoDeAcesso>;
}) {
  const [newOpen, setNewOpen] = useState(false);
  const staffColors = colorsForOrderedKeys(staffList.map((staff) => staff.id));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Profissionais"
        eyebrow="Negócio"
        tone="green"
        icon={Users}
        description="Cada profissional tem seus próprios horários e bloqueios."
        actions={
          <Button onClick={() => setNewOpen(!newOpen)} aria-expanded={newOpen}>
            <Plus size={16} />
            Novo profissional
          </Button>
        }
      />
      {newOpen && (
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Novo profissional</h2>
          <StaffForm services={services} />
        </Card>
      )}
      <section className="overflow-hidden rounded-lg border border-border bg-surface" aria-label="Lista de profissionais">
        <div className="grid max-sm:sr-only grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-cols-[minmax(0,1fr)_170px_90px] gap-4 border-b border-border bg-hover px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">
          <span>Profissional</span>
          <span>Status</span>
          <span className="sr-only">Ações</span>
        </div>
        {staffList.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<Users size={22} />}
              title="Nenhum profissional cadastrado"
              description="Adicione sua equipe para configurar horários e serviços."
              action={<Button onClick={() => setNewOpen(true)}>Novo profissional</Button>}
            />
          </div>
        ) : (
          staffList.map((staff) => {
            const estado = estadosDeAcesso[staff.id] ?? "sem-acesso";
            const rotuloAcesso = ROTULO_DO_ACESSO[estado];
            return (
              <details key={staff.id} className="group border-b border-border last:border-0">
                <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_170px_90px] items-center gap-4 px-4 py-3 text-sm hover:bg-page [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar name={staff.name} colorKey={staffColors.get(staff.id) ?? staff.id} src={staff.fotoUrl} decorative />
                    <span className="truncate font-medium">{staff.name}</span>
                  </span>
                  <span className="col-start-1 row-start-2 flex flex-wrap items-start gap-1 pl-12 sm:col-start-2 sm:row-start-1 sm:flex-col sm:pl-0">
                    <Lozenge tone={staff.active ? "success" : "neutral"}>{staff.active ? "Ativo" : "Inativo"}</Lozenge>
                    <Lozenge tone={rotuloAcesso.tom}>{rotuloAcesso.texto}</Lozenge>
                  </span>
                  <span className="col-start-2 row-span-2 row-start-1 inline-flex items-center gap-1 text-xs font-medium text-muted sm:col-start-3 sm:row-span-1">
                    <Pencil size={14} />
                    Editar
                  </span>
                </summary>
                <div className="flex flex-col gap-6 border-t border-border bg-page p-4">
                  <PhotoUpload
                    nome={staff.name}
                    colorKey={staffColors.get(staff.id) ?? staff.id}
                    fotoUrl={staff.fotoUrl}
                    campos={{ staffId: staff.id }}
                    enviar={enviarFotoDoProfissional}
                    remover={removerFotoDoProfissional}
                    titulo="Foto do profissional"
                  />
                  <StaffForm staff={{ ...staff, serviceIds: serviceIdsByStaff[staff.id] ?? [] }} services={services} />
                  <AcessoProfissional staffId={staff.id} nome={staff.name} email={staff.email} estado={estado} />
                </div>
              </details>
            );
          })
        )}
      </section>
    </div>
  );
}

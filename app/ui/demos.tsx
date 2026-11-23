"use client";

import { useState } from "react";
import { Copy, Pencil, Trash2 } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Dropdown,
  SegmentedControl,
  Switch,
  Tabs,
  ToastProvider,
  Tooltip,
  useToast,
} from "@/components/ui";

/** Demonstrações interativas da referência /ui (precisam de estado no cliente). */
export function DemosInterativas() {
  return (
    <ToastProvider>
      <Demos />
    </ToastProvider>
  );
}

function Demos() {
  const { notificar } = useToast();
  const [dialogo, setDialogo] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [perigo, setPerigo] = useState(false);
  const [periodo, setPeriodo] = useState("30");
  const [ligado, setLigado] = useState(true);
  const [ultimaAcao, setUltimaAcao] = useState("nenhuma");

  return (
    <div className="flex flex-col gap-8">
      <Bloco titulo="Tabs">
        <Tabs
          rotulo="Exemplo de abas"
          abas={[
            { id: "dia", rotulo: "Dia", conteudo: <p className="text-sm">Agenda do dia.</p> },
            { id: "semana", rotulo: "Semana", conteudo: <p className="text-sm">Agenda da semana.</p> },
            { id: "mes", rotulo: "Mês", conteudo: <p className="text-sm">Indisponível.</p>, desabilitada: true },
            { id: "lista", rotulo: "Lista", conteudo: <p className="text-sm">Lista de reservas.</p> },
          ]}
        />
      </Bloco>

      <Bloco titulo="SegmentedControl">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            rotulo="Período"
            valor={periodo}
            aoMudar={setPeriodo}
            opcoes={[
              { valor: "7", rotulo: "7 dias" },
              { valor: "30", rotulo: "30 dias" },
              { valor: "90", rotulo: "90 dias" },
              { valor: "365", rotulo: "1 ano", desabilitada: true },
            ]}
          />
          <span className="text-xs text-muted">Escolhido: {periodo} dias</span>
        </div>
      </Bloco>

      <Bloco titulo="Switch">
        <div className="flex flex-col items-start gap-1">
          <Switch rotulo="Aceitar reservas" descricao="Desligado, a página pública fica só com os contatos." checked={ligado} onChange={(e) => setLigado(e.target.checked)} />
          <Switch rotulo="Desligado" defaultChecked={false} />
          <Switch rotulo="Desabilitado (ligado)" defaultChecked disabled />
        </div>
      </Bloco>

      <Bloco titulo="Tooltip">
        <div className="flex flex-wrap items-center gap-4 pt-6">
          <Tooltip texto="Copiar o link da página">
            <Button variant="default" size="icon" aria-label="Copiar link"><Copy size={16} aria-hidden="true" /></Button>
          </Tooltip>
          <Tooltip texto="Abaixo do botão" lado="bottom">
            <Button variant="default">Passe o mouse ou foque</Button>
          </Tooltip>
        </div>
      </Bloco>

      <Bloco titulo="Dropdown">
        <div className="flex flex-wrap items-center gap-3">
          <Dropdown
            rotulo="Ações"
            itens={[
              { rotulo: "Editar", icone: <Pencil size={14} aria-hidden="true" />, aoSelecionar: () => setUltimaAcao("Editar") },
              { rotulo: "Duplicar", icone: <Copy size={14} aria-hidden="true" />, aoSelecionar: () => setUltimaAcao("Duplicar") },
              { rotulo: "Arquivar (indisponível)", desabilitado: true },
              { rotulo: "Remover", icone: <Trash2 size={14} aria-hidden="true" />, perigo: true, aoSelecionar: () => setUltimaAcao("Remover") },
            ]}
          />
          <span className="text-xs text-muted">Última ação: {ultimaAcao}</span>
        </div>
      </Bloco>

      <Bloco titulo="Dialog e ConfirmDialog">
        <div className="flex flex-wrap gap-2">
          <Button variant="default" onClick={() => setDialogo(true)}>Abrir Dialog</Button>
          <Button variant="default" onClick={() => setConfirmar(true)}>Confirmar</Button>
          <Button variant="danger-subtle" onClick={() => setPerigo(true)}>Confirmar ação destrutiva</Button>
        </div>
        <Dialog
          open={dialogo}
          onClose={() => setDialogo(false)}
          titulo="Bloquear horário"
          descricao="Esc, o botão ou um clique fora fecham a janela."
          rodape={<Button onClick={() => setDialogo(false)}>Entendi</Button>}
        >
          <p className="text-sm">O foco fica preso aqui dentro e volta ao botão que abriu.</p>
        </Dialog>
        <ConfirmDialog open={confirmar} onClose={() => setConfirmar(false)} onConfirm={() => setConfirmar(false)} titulo="Salvar alterações?" descricao="Os horários novos valem a partir de amanhã." confirmarRotulo="Salvar" />
        <ConfirmDialog open={perigo} onClose={() => setPerigo(false)} onConfirm={() => setPerigo(false)} titulo="Remover a foto?" descricao="Ela some da página de reservas." confirmarRotulo="Sim, remover" perigo />
      </Bloco>

      <Bloco titulo="Toast">
        <div className="flex flex-wrap gap-2">
          <Button variant="default" onClick={() => notificar("Link copiado.", { tone: "success" })}>Sucesso</Button>
          <Button variant="default" onClick={() => notificar("Reserva remarcada para sexta, 10h.")}>Neutro</Button>
          <Button variant="default" onClick={() => notificar("Não foi possível salvar. Tente de novo.", { tone: "danger" })}>Erro</Button>
          <Button variant="default" onClick={() => notificar("Fica até você fechar.", { tone: "info", duracao: 0 })}>Persistente</Button>
        </div>
      </Bloco>
    </div>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-muted">{titulo}</h3>
      {children}
    </div>
  );
}

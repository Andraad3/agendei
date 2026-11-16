import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { PageHeader, Card, PhotoUpload } from "@/components/ui";
import { urlDaFoto } from "@/lib/fotos/url";
import { enviarMinhaFoto, removerMinhaFoto } from "./actions";
import { requireStaff } from "../_lib/guards";

export default function MeuPerfilPage() {
  return (
    <Suspense fallback={null}>
      <MeuPerfil />
    </Suspense>
  );
}

async function MeuPerfil() {
  const { vinculo } = await requireStaff();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Meu perfil"
        eyebrow="Minha rotina"
        tone="teal"
        icon={UserRound}
        description="Sua foto aparece para os clientes na escolha do profissional."
      />
      <Card className="flex w-full max-w-2xl flex-col gap-5">
        <PhotoUpload
          nome={vinculo.staffName}
          colorKey={vinculo.staffId}
          fotoUrl={urlDaFoto(vinculo.staffPhotoKey)}
          enviar={enviarMinhaFoto}
          remover={removerMinhaFoto}
          titulo="Sua foto"
        />
      </Card>
    </div>
  );
}

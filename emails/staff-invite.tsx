import { Section, Text } from "@react-email/components";
import { EmailLayout } from "./layout";

export type StaffInviteEmailData = {
  staffName: string;
  businessName: string;
  inviteUrl: string;
};

/** Convite para o painel do profissional. O link leva ao cadastro da senha (validade de 7 dias). */
export function StaffInviteEmail(props: StaffInviteEmailData) {
  return (
    <EmailLayout
      preview={`${props.businessName} convidou você para a agenda`}
      title="Você foi convidado para a agenda"
    >
      <Text style={{ fontSize: "16px", lineHeight: "24px" }}>
        Olá, {props.staffName}! Você foi convidado para acompanhar a sua agenda na {props.businessName}.
      </Text>
      <Text style={{ fontSize: "16px", lineHeight: "24px" }}>
        Pelo painel você vê os seus atendimentos e cria os seus bloqueios de horário.
      </Text>
      <Section style={{ margin: "24px 0" }}>
        <a
          href={props.inviteUrl}
          style={{
            backgroundColor: "#1f1f1f",
            color: "#ffffff",
            padding: "12px 20px",
            borderRadius: "6px",
            textDecoration: "none",
            fontSize: "16px",
          }}
        >
          Aceitar o convite
        </a>
      </Section>
      <Text style={{ fontSize: "13px", lineHeight: "20px", color: "#666666" }}>
        O link vale por 7 dias e só pode ser usado uma vez.
      </Text>
    </EmailLayout>
  );
}

export default StaffInviteEmail;

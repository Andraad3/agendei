import type { ReactNode } from "react";
import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "@react-email/components";

export function EmailLayout({
  preview,
  title,
  children,
}: {
  preview: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#f6f6f4", fontFamily: "Arial, Helvetica, sans-serif", color: "#1f1f1f" }}>
        <Container style={{ backgroundColor: "#ffffff", padding: "24px", maxWidth: "560px", margin: "24px auto", borderRadius: "8px" }}>
          <Heading as="h1" style={{ fontSize: "22px", margin: "0 0 16px" }}>
            {title}
          </Heading>
          {children}
          <Hr style={{ borderColor: "#e5e5e5", margin: "24px 0" }} />
          <Text style={{ fontSize: "12px", color: "#777777", margin: 0 }}>
            Agendei · este e-mail foi enviado automaticamente.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export type BookingEmailData = {
  customerName: string;
  businessName: string;
  serviceName: string;
  staffName: string;
  /** Data e hora já formatadas no fuso do negócio (ver lib/email/format.ts). */
  when: string;
  /** Endereço público da página do negócio. */
  pageUrl: string;
  /** Link de cancelar/remarcar (T7). Se ausente, o botão não aparece. */
  manageUrl?: string;
};

export function BookingDetails({ data }: { data: BookingEmailData }) {
  return (
    <Section>
      <Text style={{ fontSize: "16px", lineHeight: "24px" }}>
        <strong>Serviço:</strong> {data.serviceName}
        <br />
        <strong>Profissional:</strong> {data.staffName}
        <br />
        <strong>Quando:</strong> {data.when}
        <br />
        <strong>Onde:</strong> {data.businessName} (<a href={data.pageUrl}>{data.pageUrl}</a>)
      </Text>
    </Section>
  );
}

export function ManageButton({ url }: { url: string }) {
  return (
    <Section style={{ margin: "24px 0" }}>
      <a
        href={url}
        style={{
          backgroundColor: "#1f1f1f",
          color: "#ffffff",
          padding: "12px 20px",
          borderRadius: "6px",
          textDecoration: "none",
          fontSize: "16px",
        }}
      >
        Cancelar ou remarcar
      </a>
    </Section>
  );
}

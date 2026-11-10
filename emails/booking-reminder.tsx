import { Text } from "@react-email/components";
import { BookingDetails, type BookingEmailData, EmailLayout, ManageButton } from "./layout";

export function BookingReminderEmail(props: BookingEmailData) {
  return (
    <EmailLayout
      preview={`Lembrete: ${props.serviceName} amanhã, ${props.when}`}
      title="Lembrete do seu horário"
    >
      <Text style={{ fontSize: "16px", lineHeight: "24px" }}>
        Olá, {props.customerName}! Seu atendimento é em 24 horas.
      </Text>
      <BookingDetails data={props} />
      {props.manageUrl ? <ManageButton url={props.manageUrl} /> : null}
    </EmailLayout>
  );
}

export default BookingReminderEmail;

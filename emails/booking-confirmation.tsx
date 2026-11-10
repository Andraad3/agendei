import { Text } from "@react-email/components";
import { BookingDetails, type BookingEmailData, EmailLayout, ManageButton } from "./layout";

export function BookingConfirmationEmail(props: BookingEmailData) {
  return (
    <EmailLayout
      preview={`Reserva confirmada: ${props.serviceName}, ${props.when}`}
      title="Sua reserva está confirmada"
    >
      <Text style={{ fontSize: "16px", lineHeight: "24px" }}>Olá, {props.customerName}!</Text>
      <BookingDetails data={props} />
      {props.manageUrl ? <ManageButton url={props.manageUrl} /> : null}
    </EmailLayout>
  );
}

export default BookingConfirmationEmail;

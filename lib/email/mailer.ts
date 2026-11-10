import { Resend } from "resend";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /**
   * Chave de idempotência do envio. O worker passa o idempotency_key do job: se o
   * mesmo job for reprocessado (at-least-once), o provedor descarta o segundo envio.
   */
  idempotencyKey?: string;
};

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

/** Envio real pelo Resend. Ativado quando RESEND_API_KEY está definido. */
export class ResendMailer implements Mailer {
  constructor(
    private readonly client: Resend,
    private readonly from: string,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const { error } = await this.client.emails.send(
      {
        from: this.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      },
      message.idempotencyKey ? { idempotencyKey: message.idempotencyKey } : undefined,
    );
    if (error) {
      throw new Error(`Resend: ${error.name}: ${error.message}`);
    }
  }
}

/** Dev/teste sem provedor: só registra no console. */
export class ConsoleMailer implements Mailer {
  async send(message: EmailMessage): Promise<void> {
    console.log(
      `[email] para=${message.to} assunto="${message.subject}" idempotency=${message.idempotencyKey ?? "-"}`,
    );
  }
}

/**
 * Escolhe o provedor pelo ambiente: Resend se RESEND_API_KEY existir, senão console.
 * Com a chave, EMAIL_FROM é obrigatório.
 */
export function createMailer(env: Record<string, string | undefined> = process.env): Mailer {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    return new ConsoleMailer();
  }
  const from = env.EMAIL_FROM;
  if (!from) {
    throw new Error("EMAIL_FROM é obrigatório quando RESEND_API_KEY está definido");
  }
  return new ResendMailer(new Resend(apiKey), from);
}

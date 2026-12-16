import nodemailer from 'nodemailer';

export async function enviarEmail({ para, assunto, texto, responderPara }) {
  const { SMTP_HOST, SMTP_PORT = '465', SMTP_USER, SMTP_PASS, EMAIL_REMETENTE } = process.env;
  if (!SMTP_HOST) return false;
  try {
    const transporte = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 10000,
    });
    await transporte.sendMail({
      from: EMAIL_REMETENTE || SMTP_USER,
      to: para, replyTo: responderPara, subject: assunto, text: texto,
    });
    return true;
  } catch (erro) {
    console.error('E-mail não enviado:', erro.message);
    return false;
  }
}

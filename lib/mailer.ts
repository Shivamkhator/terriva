import nodemailer from "nodemailer";

export const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_SERVER_HOST || "smtp.gmail.com",
  port: Number(process.env.EMAIL_SERVER_PORT || 587),
  secure: Number(process.env.EMAIL_SERVER_PORT || 587) === 465,
  auth: {
    user: process.env.EMAIL_SERVER_USER,
    pass: process.env.EMAIL_SERVER_PASS,
  },
});

export async function sendMail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  await transporter.sendMail({
    from:
      process.env.EMAIL_FROM ||
      `"Terriva by Vamzeno" <${process.env.EMAIL_SERVER_USER}>`,
    to,
    subject,
    html,
  });
}

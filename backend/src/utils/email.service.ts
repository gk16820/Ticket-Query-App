import nodemailer from 'nodemailer';
import { env } from '../config/env';

// For SendGrid, you would use:
// import sgMail from '@sendgrid/mail';
// sgMail.setApiKey(env.SENDGRID_API_KEY);
//
// export const sendEmailSendGrid = async (to: string, subject: string, html: string) => {
//   const msg = {
//     to,
//     from: 'noreply@yourdomain.com',
//     subject,
//     html,
//   };
//   await sgMail.send(msg);
// };

let transporter: nodemailer.Transporter | null = null;

const initEthereal = async () => {
  if (transporter) return transporter;
  
  // Create a test account on Ethereal Email
  const testAccount = await nodemailer.createTestAccount();
  
  transporter = nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false, 
    auth: {
      user: testAccount.user, 
      pass: testAccount.pass, 
    },
  });
  
  console.log('✉️ Ethereal Email initialized');
  return transporter;
};

export const sendEmail = async (to: string, subject: string, html: string) => {
  try {
    const mailer = await initEthereal();
    
    const info = await mailer.sendMail({
      from: '"Support Platform" <no-reply@support.local>',
      to,
      subject,
      html,
    });
    
    console.log(`✉️ Email sent: ${info.messageId}`);
    // Preview URL will only be available when using Ethereal
    console.log(`✉️ Preview URL: ${nodemailer.getTestMessageUrl(info)}`);
    
  } catch (error) {
    console.error('Failed to send email:', error);
  }
};

// Templates
export const getTicketCreatedTemplate = (ticketTitle: string, ticketNumber: string) => `
  <h2>Ticket Created</h2>
  <p>A new ticket (<strong>${ticketNumber}</strong>) has been submitted:</p>
  <blockquote>${ticketTitle}</blockquote>
`;

export const getTicketAssignedTemplate = (ticketTitle: string, ticketNumber: string) => `
  <h2>Ticket Assigned</h2>
  <p>You have been assigned to ticket <strong>${ticketNumber}</strong>:</p>
  <blockquote>${ticketTitle}</blockquote>
`;

export const getStatusChangeTemplate = (ticketTitle: string, ticketNumber: string, status: string) => `
  <h2>Ticket Update</h2>
  <p>The status for ticket <strong>${ticketNumber}</strong> ("${ticketTitle}") has changed to: <strong>${status}</strong></p>
`;

export const getSlaBreachTemplate = (ticketTitle: string, ticketNumber: string) => `
  <h2 style="color: red;">SLA Breach Alert</h2>
  <p>Ticket <strong>${ticketNumber}</strong> ("${ticketTitle}") has breached its SLA.</p>
  <p>Action is required immediately.</p>
`;

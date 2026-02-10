import nodemailer from "nodemailer";
import crypto from "crypto";
import type { AttendanceRecord, Session } from "@shared/schema";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.TEACHER_EMAIL,
    pass: process.env.TEACHER_EMAIL_APP_PASSWORD,
  },
});

export function hashEmail(email: string): string {
  return crypto.createHash("sha256").update(email.toLowerCase().trim()).digest("hex");
}

export function encryptEmail(email: string): string {
  const key = process.env.SESSION_SECRET || "presentme-default-key-2024";
  const cipher = crypto.createCipheriv(
    "aes-256-cbc",
    crypto.createHash("sha256").update(key).digest(),
    Buffer.alloc(16, 0)
  );
  let encrypted = cipher.update(email.toLowerCase().trim(), "utf8", "hex");
  encrypted += cipher.final("hex");
  return encrypted;
}

export function decryptEmail(encrypted: string): string {
  const key = process.env.SESSION_SECRET || "presentme-default-key-2024";
  const decipher = crypto.createDecipheriv(
    "aes-256-cbc",
    crypto.createHash("sha256").update(key).digest(),
    Buffer.alloc(16, 0)
  );
  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

export async function sendAttendanceEmail(
  session: Session,
  records: AttendanceRecord[],
  recipientEmail?: string
): Promise<void> {
  const sorted = [...records].sort((a, b) => {
    const numA = parseInt(a.rollNumber.replace(/\D/g, "")) || 0;
    const numB = parseInt(b.rollNumber.replace(/\D/g, "")) || 0;
    return numA - numB;
  });

  const dateStr = new Date(session.startTime).toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const timeStr = `${new Date(session.startTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} - ${new Date(session.endTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;

  let rollList = sorted.map((r, i) => `${i + 1}. Roll No: ${r.rollNumber}`).join("\n");
  if (sorted.length === 0) {
    rollList = "No attendance recorded for this session.";
  }

  const teacherLine = session.teacherName ? `<p style="margin: 4px 0 0; opacity: 0.9;">By: ${session.teacherName}</p>` : "";

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #0a4c4c, #0d6e6e); color: white; padding: 24px; border-radius: 12px 12px 0 0;">
        <h1 style="margin: 0; font-size: 22px;">PresentMe - Attendance Report</h1>
        <p style="margin: 8px 0 0; opacity: 0.9;">${session.className}</p>
        ${teacherLine}
      </div>
      <div style="background: #f8f9fa; padding: 20px; border: 1px solid #e0e0e0;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Topic</td>
            <td style="padding: 8px 0; font-weight: 600;">${session.topicName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Date</td>
            <td style="padding: 8px 0; font-weight: 600;">${dateStr}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Time</td>
            <td style="padding: 8px 0; font-weight: 600;">${timeStr}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Total Present</td>
            <td style="padding: 8px 0; font-weight: 600; color: #27ae60;">${sorted.length}</td>
          </tr>
        </table>
      </div>
      <div style="background: white; padding: 20px; border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 12px 12px;">
        <h3 style="margin: 0 0 12px; color: #0a4c4c;">Roll Numbers (Sorted)</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #f0f4f8;">
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd; font-size: 13px; color: #555;">#</th>
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd; font-size: 13px; color: #555;">Roll Number</th>
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd; font-size: 13px; color: #555;">Time</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.map((r, i) => `
              <tr style="background: ${i % 2 === 0 ? "white" : "#f8f9fa"};">
                <td style="padding: 8px 10px; border-bottom: 1px solid #eee; font-size: 14px;">${i + 1}</td>
                <td style="padding: 8px 10px; border-bottom: 1px solid #eee; font-weight: 600; font-size: 14px;">${r.rollNumber}</td>
                <td style="padding: 8px 10px; border-bottom: 1px solid #eee; font-size: 13px; color: #666;">${new Date(r.submittedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      <p style="text-align: center; color: #999; font-size: 12px; margin-top: 16px;">
        Auto-generated by PresentMe App
      </p>
    </div>
  `;

  const toEmail = recipientEmail || process.env.TEACHER_EMAIL;

  const mailOptions = {
    from: `"PresentMe" <${process.env.TEACHER_EMAIL}>`,
    to: toEmail,
    subject: `Attendance: ${session.className} - ${session.topicName} (${sorted.length} present)`,
    html: htmlContent,
    text: `PresentMe - Attendance Report\n\nClass: ${session.className}\nTopic: ${session.topicName}\nDate: ${dateStr}\nTime: ${timeStr}\nTotal Present: ${sorted.length}\n\nRoll Numbers (Sorted):\n${rollList}`,
  };

  await transporter.sendMail(mailOptions);
}

import { db } from "./db";
import { sessions, attendanceRecords, teacherSettings, teacherEmails } from "@shared/schema";
import type { Session, InsertSession, AttendanceRecord, InsertAttendance } from "@shared/schema";
import { eq, and, desc } from "drizzle-orm";

export async function createSession(data: InsertSession): Promise<Session> {
  const [session] = await db.insert(sessions).values(data).returning();
  return session;
}

export async function getActiveSessions(): Promise<Session[]> {
  return db.select().from(sessions).where(eq(sessions.isActive, true)).orderBy(desc(sessions.createdAt));
}

export async function getAllSessions(emailHash?: string): Promise<Session[]> {
  if (emailHash) {
    return db.select().from(sessions).where(eq(sessions.teacherEmailHash, emailHash)).orderBy(desc(sessions.createdAt));
  }
  return db.select().from(sessions).orderBy(desc(sessions.createdAt));
}

export async function getAllTeacherEmails(): Promise<string[]> {
  const records = await db.select().from(teacherEmails);
  return records.map(r => r.emailHash);
}

export async function getDecryptedTeacherEmails(): Promise<string[]> {
  const records = await db.select().from(teacherEmails);
  // This is a bit inefficient but works for small number of teachers
  // In a real app, we'd have a separate table for unique emails or handle this differently
  return []; // Placeholder, will implement decryption in routes
}

export async function getSession(id: string): Promise<Session | undefined> {
  const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
  return session;
}

export async function updateSession(id: string, data: Partial<InsertSession>): Promise<Session | undefined> {
  const [session] = await db.update(sessions).set(data).where(eq(sessions.id, id)).returning();
  return session;
}

export async function deleteSession(id: string): Promise<void> {
  await db.delete(attendanceRecords).where(eq(attendanceRecords.sessionId, id));
  await db.delete(sessions).where(eq(sessions.id, id));
}

export async function endSession(id: string): Promise<Session | undefined> {
  const [session] = await db.update(sessions).set({ isActive: false }).where(eq(sessions.id, id)).returning();
  return session;
}

export async function markEmailSent(id: string): Promise<void> {
  await db.update(sessions).set({ emailSent: true }).where(eq(sessions.id, id));
}

export async function getExpiredUnemailedSessions(): Promise<Session[]> {
  const all = await db.select().from(sessions).where(eq(sessions.emailSent, false));
  const now = new Date();
  return all.filter(s => new Date(s.endTime) <= now);
}

export async function createAttendance(data: InsertAttendance): Promise<AttendanceRecord> {
  const [record] = await db.insert(attendanceRecords).values(data).returning();
  return record;
}

export async function getAttendanceBySession(sessionId: string): Promise<AttendanceRecord[]> {
  return db.select().from(attendanceRecords).where(eq(attendanceRecords.sessionId, sessionId));
}

export async function checkDuplicateAttendance(sessionId: string, rollNumber: string): Promise<boolean> {
  const existing = await db.select().from(attendanceRecords)
    .where(and(eq(attendanceRecords.sessionId, sessionId), eq(attendanceRecords.rollNumber, rollNumber)));
  return existing.length > 0;
}

export async function checkDeviceSubmission(sessionId: string, deviceId: string): Promise<AttendanceRecord | null> {
  if (!deviceId) return null;
  const existing = await db.select().from(attendanceRecords)
    .where(and(eq(attendanceRecords.sessionId, sessionId), eq(attendanceRecords.deviceId, deviceId)));
  return existing.length > 0 ? existing[0] : null;
}

export async function getTeacherPin(): Promise<string | null> {
  const [settings] = await db.select().from(teacherSettings).limit(1);
  return settings?.pin ?? null;
}

export async function setTeacherPin(pin: string): Promise<void> {
  const existing = await db.select().from(teacherSettings).limit(1);
  if (existing.length > 0) {
    await db.update(teacherSettings).set({ pin }).where(eq(teacherSettings.id, existing[0].id));
  } else {
    await db.insert(teacherSettings).values({ pin });
  }
}

export async function storeTeacherEmail(emailHash: string, encryptedEmail: string): Promise<void> {
  const existing = await db.select().from(teacherEmails).where(eq(teacherEmails.emailHash, emailHash));
  if (existing.length === 0) {
    await db.insert(teacherEmails).values({ emailHash, encryptedEmail });
  }
}

export async function getTeacherEmail(emailHash: string): Promise<string | null> {
  const [record] = await db.select().from(teacherEmails).where(eq(teacherEmails.emailHash, emailHash));
  return record?.encryptedEmail ?? null;
}

export async function deleteAttendanceRecord(id: string): Promise<void> {
  await db.delete(attendanceRecords).where(eq(attendanceRecords.id, id));
}

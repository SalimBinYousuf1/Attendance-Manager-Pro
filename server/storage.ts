import { db } from "./db";
import { sessions, attendanceRecords, teacherSettings } from "@shared/schema";
import type { Session, InsertSession, AttendanceRecord, InsertAttendance } from "@shared/schema";
import { eq, and, desc } from "drizzle-orm";

export async function createSession(data: InsertSession): Promise<Session> {
  const [session] = await db.insert(sessions).values(data).returning();
  return session;
}

export async function getActiveSessions(): Promise<Session[]> {
  return db.select().from(sessions).where(eq(sessions.isActive, true)).orderBy(desc(sessions.createdAt));
}

export async function getAllSessions(): Promise<Session[]> {
  return db.select().from(sessions).orderBy(desc(sessions.createdAt));
}

export async function getSession(id: string): Promise<Session | undefined> {
  const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
  return session;
}

export async function endSession(id: string): Promise<Session | undefined> {
  const [session] = await db.update(sessions).set({ isActive: false }).where(eq(sessions.id, id)).returning();
  return session;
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

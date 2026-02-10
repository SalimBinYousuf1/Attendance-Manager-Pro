import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, real, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const sessions = pgTable("sessions", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  className: text("class_name").notNull(),
  topicName: text("topic_name").notNull(),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  radiusMeters: integer("radius_meters").notNull().default(100),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  teacherName: text("teacher_name").notNull().default(""),
  teacherEmailHash: text("teacher_email_hash").notNull().default(""),
  emailSent: boolean("email_sent").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const attendanceRecords = pgTable("attendance_records", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id")
    .notNull()
    .references(() => sessions.id),
  rollNumber: text("roll_number").notNull(),
  studentName: text("student_name").notNull().default(""),
  deviceId: text("device_id").notNull().default(""),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  submittedAt: timestamp("submitted_at").notNull().defaultNow(),
});

export const teacherSettings = pgTable("teacher_settings", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  pin: text("pin").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const teacherEmails = pgTable("teacher_emails", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  emailHash: text("email_hash").notNull().unique(),
  encryptedEmail: text("encrypted_email").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertSessionSchema = createInsertSchema(sessions).omit({
  id: true,
  createdAt: true,
});

export const insertAttendanceSchema = createInsertSchema(attendanceRecords).omit({
  id: true,
  submittedAt: true,
});

export const insertTeacherSettingsSchema = createInsertSchema(teacherSettings).omit({
  id: true,
  createdAt: true,
});

export type Session = typeof sessions.$inferSelect;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type AttendanceRecord = typeof attendanceRecords.$inferSelect;
export type InsertAttendance = z.infer<typeof insertAttendanceSchema>;
export type TeacherSettings = typeof teacherSettings.$inferSelect;

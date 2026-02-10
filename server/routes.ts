import type { Express } from "express";
import { createServer, type Server } from "node:http";
import * as storage from "./storage";
import { sendAttendanceEmail, hashEmail, encryptEmail, decryptEmail } from "./email";

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function checkAndAutoEmailExpiredSessions() {
  try {
    const expiredSessions = await storage.getExpiredUnemailedSessions();
    for (const session of expiredSessions) {
      try {
        const records = await storage.getAttendanceBySession(session.id);

        if (session.teacherEmailHash) {
          const encryptedEmail = await storage.getTeacherEmail(session.teacherEmailHash);
          if (encryptedEmail) {
            const teacherEmail = decryptEmail(encryptedEmail);
            await sendAttendanceEmail(session, records, teacherEmail);
          }
        }

        await storage.markEmailSent(session.id);

        if (session.isActive) {
          await storage.endSession(session.id);
        }

        console.log(`Auto-emailed report for session ${session.id} (${session.className})`);
      } catch (err) {
        console.error(`Failed to auto-email session ${session.id}:`, err);
      }
    }
  } catch (err) {
    console.error("Auto-email check error:", err);
  }
}

export async function registerRoutes(app: Express): Promise<Server> {

  setInterval(checkAndAutoEmailExpiredSessions, 30000);
  setTimeout(checkAndAutoEmailExpiredSessions, 5000);

  app.post("/api/teacher/pin", async (req, res) => {
    try {
      const { pin } = req.body;
      if (!pin || pin.length < 4) {
        return res.status(400).json({ error: "PIN must be at least 4 digits" });
      }
      await storage.setTeacherPin(pin);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: "Failed to set PIN" });
    }
  });

  app.post("/api/teacher/verify", async (req, res) => {
    try {
      const { pin } = req.body;
      const storedPin = await storage.getTeacherPin();
      if (!storedPin) {
        return res.json({ verified: false, noPin: true });
      }
      res.json({ verified: pin === storedPin });
    } catch (err) {
      res.status(500).json({ error: "Failed to verify PIN" });
    }
  });

  app.get("/api/teacher/has-pin", async (_req, res) => {
    try {
      const pin = await storage.getTeacherPin();
      res.json({ hasPin: !!pin });
    } catch (err) {
      res.status(500).json({ error: "Failed to check PIN" });
    }
  });

  app.post("/api/sessions", async (req, res) => {
    try {
      const { className, topicName, latitude, longitude, radiusMeters, startTime, endTime, teacherName, teacherEmail } = req.body;
      if (!className || !topicName || latitude == null || longitude == null || !startTime || !endTime) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      let emailHash = "";
      if (teacherEmail) {
        emailHash = hashEmail(teacherEmail);
        const encrypted = encryptEmail(teacherEmail);
        await storage.storeTeacherEmail(emailHash, encrypted);
      }

      const session = await storage.createSession({
        className,
        topicName,
        latitude,
        longitude,
        radiusMeters: radiusMeters || 100,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        isActive: true,
        teacherName: teacherName || "",
        teacherEmailHash: emailHash,
        emailSent: false,
      });
      res.json(session);
    } catch (err) {
      console.error("Create session error:", err);
      res.status(500).json({ error: "Failed to create session" });
    }
  });

  app.put("/api/sessions/:id", async (req, res) => {
    try {
      const { className, topicName, radiusMeters, teacherName, teacherEmail } = req.body;
      const updateData: any = {};

      if (className) updateData.className = className;
      if (topicName) updateData.topicName = topicName;
      if (radiusMeters) updateData.radiusMeters = radiusMeters;
      if (teacherName !== undefined) updateData.teacherName = teacherName;

      if (teacherEmail) {
        const emailHash = hashEmail(teacherEmail);
        const encrypted = encryptEmail(teacherEmail);
        await storage.storeTeacherEmail(emailHash, encrypted);
        updateData.teacherEmailHash = emailHash;
      }

      const session = await storage.updateSession(req.params.id, updateData);
      if (!session) return res.status(404).json({ error: "Session not found" });
      res.json(session);
    } catch (err) {
      console.error("Update session error:", err);
      res.status(500).json({ error: "Failed to update session" });
    }
  });

  app.delete("/api/sessions/:id", async (req, res) => {
    try {
      await storage.deleteSession(req.params.id);
      res.json({ success: true });
    } catch (err) {
      console.error("Delete session error:", err);
      res.status(500).json({ error: "Failed to delete session" });
    }
  });

  app.get("/api/sessions/active", async (_req, res) => {
    try {
      const activeSessions = await storage.getActiveSessions();
      const now = new Date();
      const valid = activeSessions.filter((s) => new Date(s.endTime) > now);
      res.json(valid);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  app.get("/api/sessions", async (req, res) => {
    try {
      const { email } = req.query;
      let emailHash: string | undefined;
      if (email && typeof email === "string") {
        emailHash = hashEmail(email);
      }
      const allSessions = await storage.getAllSessions(emailHash);
      res.json(allSessions);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  app.get("/api/teacher/emails", async (_req, res) => {
    try {
      const records = await storage.getAllTeacherEmails();
      const emails: string[] = [];
      for (const hash of records) {
        const encrypted = await storage.getTeacherEmail(hash);
        if (encrypted) {
          emails.push(decryptEmail(encrypted));
        }
      }
      res.json(emails);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch teacher emails" });
    }
  });

  app.get("/api/sessions/:id", async (req, res) => {
    try {
      const session = await storage.getSession(req.params.id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      res.json(session);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  app.post("/api/sessions/:id/end", async (req, res) => {
    try {
      const session = await storage.endSession(req.params.id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      res.json(session);
    } catch (err) {
      res.status(500).json({ error: "Failed to end session" });
    }
  });

  app.get("/api/sessions/:id/attendance", async (req, res) => {
    try {
      const records = await storage.getAttendanceBySession(req.params.id);
      const sorted = [...records].sort((a, b) => {
        const numA = parseInt(a.rollNumber.replace(/\D/g, "")) || 0;
        const numB = parseInt(b.rollNumber.replace(/\D/g, "")) || 0;
        return numA - numB;
      });
      res.json(sorted);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch attendance" });
    }
  });

  app.delete("/api/attendance/:id", async (req, res) => {
    try {
      await storage.deleteAttendanceRecord(req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: "Failed to delete attendance record" });
    }
  });

  app.post("/api/attendance", async (req, res) => {
    try {
      const { sessionId, rollNumber, studentName, latitude, longitude, deviceId } = req.body;
      if (!sessionId || !rollNumber || latitude == null || longitude == null) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      const session = await storage.getSession(sessionId);
      if (!session) return res.status(404).json({ error: "Session not found" });
      if (!session.isActive) return res.status(400).json({ error: "Session is no longer active" });

      const now = new Date();
      if (now < new Date(session.startTime) || now > new Date(session.endTime)) {
        return res.status(400).json({ error: "Attendance window is closed. Check the session time." });
      }

      const distance = haversineDistance(session.latitude, session.longitude, latitude, longitude);
      if (distance > session.radiusMeters) {
        return res.status(400).json({
          error: `You are ${Math.round(distance)}m away. Must be within ${session.radiusMeters}m of the class location.`,
        });
      }

      const isDuplicate = await storage.checkDuplicateAttendance(sessionId, rollNumber.trim().toUpperCase());
      if (isDuplicate) {
        return res.status(400).json({ error: "Attendance already submitted for this roll number" });
      }

      if (deviceId) {
        const existingDevice = await storage.checkDeviceSubmission(sessionId, deviceId);
        if (existingDevice) {
          return res.status(400).json({
            error: `This device already submitted attendance for roll number ${existingDevice.rollNumber}. One device can only submit for one roll number per session.`,
          });
        }
      }

      const record = await storage.createAttendance({
        sessionId,
        rollNumber: rollNumber.trim().toUpperCase(),
        studentName: studentName || "",
        deviceId: deviceId || "",
        latitude,
        longitude,
      });

      res.json(record);
    } catch (err) {
      console.error("Attendance error:", err);
      res.status(500).json({ error: "Failed to submit attendance" });
    }
  });

  app.post("/api/sessions/:id/email", async (req, res) => {
    try {
      const session = await storage.getSession(req.params.id);
      if (!session) return res.status(404).json({ error: "Session not found" });

      const records = await storage.getAttendanceBySession(req.params.id);

      let recipientEmail: string | undefined;
      if (session.teacherEmailHash) {
        const encrypted = await storage.getTeacherEmail(session.teacherEmailHash);
        if (encrypted) {
          recipientEmail = decryptEmail(encrypted);
        }
      }

      await sendAttendanceEmail(session, records, recipientEmail);
      await storage.markEmailSent(req.params.id);
      res.json({ success: true, message: "Email sent successfully" });
    } catch (err) {
      console.error("Email error:", err);
      res.status(500).json({ error: "Failed to send email. Check email settings." });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}

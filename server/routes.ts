import type { Express } from "express";
import { createServer, type Server } from "node:http";
import * as storage from "./storage";
import { sendAttendanceEmail } from "./email";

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

export async function registerRoutes(app: Express): Promise<Server> {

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
      const { className, topicName, latitude, longitude, radiusMeters, startTime, endTime } = req.body;
      if (!className || !topicName || latitude == null || longitude == null || !startTime || !endTime) {
        return res.status(400).json({ error: "Missing required fields" });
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
      });
      res.json(session);
    } catch (err) {
      console.error("Create session error:", err);
      res.status(500).json({ error: "Failed to create session" });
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

  app.get("/api/sessions", async (_req, res) => {
    try {
      const allSessions = await storage.getAllSessions();
      res.json(allSessions);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch sessions" });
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

  app.post("/api/attendance", async (req, res) => {
    try {
      const { sessionId, rollNumber, studentName, latitude, longitude } = req.body;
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

      const isDuplicate = await storage.checkDuplicateAttendance(sessionId, rollNumber);
      if (isDuplicate) {
        return res.status(400).json({ error: "Attendance already submitted for this roll number" });
      }

      const record = await storage.createAttendance({
        sessionId,
        rollNumber: rollNumber.trim().toUpperCase(),
        studentName: studentName || "",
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
      await sendAttendanceEmail(session, records);
      res.json({ success: true, message: "Email sent successfully" });
    } catch (err) {
      console.error("Email error:", err);
      res.status(500).json({ error: "Failed to send email. Check email settings." });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}

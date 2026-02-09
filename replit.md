# Smart Attendance App

## Overview
A GPS-verified attendance tracking app for classrooms. Teachers create attendance sessions with location boundaries and time windows. Students submit attendance only when physically present within the defined area.

## Architecture
- **Frontend**: Expo React Native with file-based routing
- **Backend**: Express.js with TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Email**: Nodemailer with Gmail App Password

## Key Features
- Teacher PIN protection
- Session creation with GPS coordinates, radius, and duration
- Student location verification (GPS fence)
- Time-window enforcement
- Auto-sorted roll number reports emailed to teacher
- Real-time attendance tracking

## Project Structure
- `app/` - Expo Router screens (index, teacher, student, etc.)
- `server/` - Express backend (routes, storage, email)
- `shared/schema.ts` - Drizzle ORM database schema
- `constants/colors.ts` - Theme colors

## Database Tables
- `sessions` - Attendance sessions (class, topic, location, time)
- `attendance_records` - Student attendance entries
- `teacher_settings` - Teacher PIN storage

## Environment Variables
- `DATABASE_URL` - PostgreSQL connection
- `TEACHER_EMAIL` - Gmail address for reports
- `TEACHER_EMAIL_APP_PASSWORD` - Gmail app password

## Recent Changes
- 2026-02-09: Initial build - full attendance system with GPS verification

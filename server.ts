import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import {
  hashSecret,
  revokeSessionToken,
  signSessionToken,
  verifyPlainSecretTimingSafe,
  verifySecret,
  verifySessionToken,
} from './server/auth.ts';
import { appendAuditLog, getDb, saveDb, UPLOADS_DIR } from './server/store.ts';
import type {
  AuthSessionUser,
  NoticeCategory,
  PublicSiteContent,
  StudentAdminRecord,
  StudentPublicProfile,
} from './src/types.ts';

interface AuthenticatedRequest extends Request {
  user?: AuthSessionUser;
  rawToken?: string;
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function attachAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (token) {
    const user = verifySessionToken(token);
    if (user) {
      req.user = user;
      req.rawToken = token;
    }
  }
  next();
}

function requirePortalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required to access the BSCS Student Portal.' });
    return;
  }
  next();
}

function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Authorized website owner administrator account required.' });
    return;
  }
  next();
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function resolveSafeUploadPath(storedFileName: string): string | null {
  if (!/^[a-f0-9-]+\.(pdf|png|jpg|webp)$/i.test(storedFileName)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, storedFileName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function startServer() {
  const app = express();
  const allowedOrigin = process.env.CORS_ORIGIN?.trim();
  if (allowedOrigin) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      const origin = req.headers.origin;
      if (allowedOrigin === '*' || (origin && allowedOrigin.split(',').map((o) => o.trim()).includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin || '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }
  app.use(express.json({ limit: '14mb' }));
  app.use(attachAuth);

  // --- AUTHENTICATION & SETUP STATUS ---
  app.get('/api/auth/status', (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const adminEnvConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const studentEnvConfigured = Boolean(
      process.env.STUDENT_ACCESS_CODE && process.env.STUDENT_ACCESS_CODE.trim().length > 0,
    );
    const hasAdmin = db.staff.some((s) => s.role === 'admin') || adminEnvConfigured;
    const studentCodeConfigured = studentEnvConfigured || Boolean(db.studentAccessCodeHash);

    res.json({
      hasAdmin,
      adminEnvConfigured,
      studentCodeConfigured,
      authenticated: Boolean(req.user),
      user: req.user ?? null,
    });
  });

  // First-run owner admin passcode claim (locks permanently once claimed or when ADMIN_PASSCODE env is set)
  app.post('/api/auth/setup-admin', async (req: Request, res: Response) => {
    const db = getDb();
    const adminEnvConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (adminEnvConfigured || db.staff.some((s) => s.role === 'admin')) {
      res.status(403).json({ error: 'Admin passcode setup is already completed.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const studentAccessCode =
      typeof req.body?.studentAccessCode === 'string' ? req.body.studentAccessCode.trim() : '';

    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({
        error: 'Admin passcode must be between 6 and 128 characters.',
      });
      return;
    }

    const passwordHash = await hashSecret(passcode);
    const adminUser = {
      id: 'owner-admin',
      name: 'College Owner Admin',
      email: 'owner@ggcgm.edu.pk',
      role: 'admin' as const,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    db.staff = [adminUser];

    if (studentAccessCode.length >= 4) {
      db.studentAccessCodeHash = await hashSecret(studentAccessCode);
    }

    appendAuditLog(
      db,
      { name: adminUser.name, email: adminUser.email, role: 'admin' },
      'CLAIM_ADMIN_PASSCODE',
      'Security',
      'Configured single-owner Admin Passcode',
    );
    saveDb(db);

    const sessionUser: AuthSessionUser = {
      id: adminUser.id,
      name: adminUser.name,
      email: adminUser.email,
      role: 'admin',
    };
    const token = signSessionToken(sessionUser);
    res.status(201).json({ token, user: sessionUser });
  });

  app.post('/api/auth/staff-login', async (req: Request, res: Response) => {
    const db = getDb();
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';

    if (!passcode) {
      res.status(400).json({ error: 'Please enter the Admin Passcode.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!verifyPlainSecretTimingSafe(passcode, envPasscode)) {
        res.status(401).json({ error: 'Incorrect Admin Passcode.' });
        return;
      }
      const sessionUser: AuthSessionUser = {
        id: 'owner-admin',
        name: 'College Owner Admin',
        email: 'owner@ggcgm.edu.pk',
        role: 'admin',
      };
      const token = signSessionToken(sessionUser);
      res.json({ token, user: sessionUser });
      return;
    }

    const ownerAdmin = db.staff.find((s) => s.role === 'admin');
    if (!ownerAdmin || !(await verifySecret(passcode, ownerAdmin.passwordHash))) {
      res.status(401).json({ error: 'Incorrect Admin Passcode.' });
      return;
    }

    const sessionUser: AuthSessionUser = {
      id: ownerAdmin.id,
      name: ownerAdmin.name,
      email: ownerAdmin.email,
      role: 'admin',
    };
    const token = signSessionToken(sessionUser);
    res.json({ token, user: sessionUser });
  });

  app.post('/api/auth/student-login', async (req: Request, res: Response) => {
    const db = getDb();
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
    if (!accessCode) {
      res.status(400).json({ error: 'Please enter the BSCS Student Portal access code.' });
      return;
    }

    const envCode = process.env.STUDENT_ACCESS_CODE?.trim();
    let valid = false;
    if (envCode) {
      valid = verifyPlainSecretTimingSafe(accessCode, envCode);
    } else if (db.studentAccessCodeHash) {
      valid = await verifySecret(accessCode, db.studentAccessCodeHash);
    } else {
      res.status(503).json({
        error: 'The shared BSCS access code has not been configured by the administrator yet.',
      });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Incorrect BSCS access code. Contact your class CR or department office.' });
      return;
    }

    const sessionUser: AuthSessionUser = {
      id: 'bscs-student-session',
      name: 'BSCS Student',
      email: 'student-portal@ggcgm.edu.pk',
      role: 'student',
    };
    const token = signSessionToken(sessionUser);
    res.json({ token, user: sessionUser });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res: Response) => {
    if (req.rawToken) {
      revokeSessionToken(req.rawToken);
    }
    res.json({ ok: true });
  });

  // --- PUBLIC WEBSITE DATA ---
  app.get('/api/public/bootstrap', (_req: Request, res: Response) => {
    const db = getDb();
    const publicNotices = db.notices
      .filter((n) => n.audience === 'public')
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    res.json({
      siteContent: db.siteContent,
      semesters: db.semesters,
      subjects: db.subjects,
      publicNotices,
    });
  });

  // Serve safely uploaded images/emblems/gallery photos
  app.get('/api/uploads/:fileName', (req: Request, res: Response) => {
    const fileName = sanitizeString(req.params.fileName, 120);
    if (!/^[a-f0-9-]+\.(png|jpg|webp)$/i.test(fileName)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const safePath = resolveSafeUploadPath(fileName);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.sendFile(safePath);
  });

  // --- PRIVATE BSCS STUDENT PORTAL ---
  app.get('/api/portal/dashboard', requirePortalAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const isStaff = req.user?.role === 'admin';

    // Student Directory filtered strictly by institutional privacy configuration
    let directory: StudentPublicProfile[] = [];
    if (isStaff || db.privacy.directoryMode === 'names_only') {
      directory = db.students.map((s) => ({
        id: s.id,
        rollNumber: s.rollNumber,
        fullName: s.fullName,
        semesterNumber: s.semesterNumber,
        section: s.section,
        consentDirectory: s.consentDirectory,
        consentAcademicDisplay: s.consentAcademicDisplay,
        hasPin: Boolean(s.pinHash),
      }));
    } else if (db.privacy.directoryMode === 'consented_only') {
      directory = db.students
        .filter((s) => s.consentDirectory)
        .map((s) => ({
          id: s.id,
          rollNumber: s.rollNumber,
          fullName: s.fullName,
          semesterNumber: s.semesterNumber,
          section: s.section,
          consentDirectory: s.consentDirectory,
          consentAcademicDisplay: s.consentAcademicDisplay,
          hasPin: Boolean(s.pinHash),
        }));
    }

    // Class-wide aggregate metrics (non-identifying)
    let totalHeld = 0;
    let totalPresent = 0;
    for (const att of db.attendance) {
      totalHeld += att.totalClasses;
      totalPresent += att.presentClasses;
    }
    const averageAttendancePercent =
      totalHeld > 0 ? Math.round((totalPresent / totalHeld) * 1000) / 10 : null;

    let totalMaxMarks = 0;
    let totalObtainedMarks = 0;
    for (const m of db.marks) {
      const mMax = m.midtermMax + m.finalMax + m.assignmentsMax + m.presentationsMax + m.quizzesMax;
      const mObt =
        m.midtermObtained +
        m.finalObtained +
        m.assignmentsObtained +
        m.presentationsObtained +
        m.quizzesObtained;
      totalMaxMarks += mMax;
      totalObtainedMarks += mObt;
    }
    const averageMarksPercent =
      totalMaxMarks > 0 ? Math.round((totalObtainedMarks / totalMaxMarks) * 1000) / 10 : null;

    // Individual records: ONLY expose consented records if institutional policy permits, or all to staff
    const consentedStudentIds = new Set(
      db.students.filter((s) => s.consentAcademicDisplay).map((s) => s.id),
    );
    const allowConsented = isStaff || db.privacy.recordsMode === 'pin_or_consent';

    const consentedAttendance = allowConsented
      ? db.attendance.filter((a) => isStaff || consentedStudentIds.has(a.studentId))
      : [];
    const consentedMarks = allowConsented
      ? db.marks.filter((m) => isStaff || consentedStudentIds.has(m.studentId))
      : [];

    const materials = db.materials.map(({ storedFileName: _hidden, ...rest }) => rest);
    const classNotices = db.notices
      .filter((n) => n.audience === 'bscs_portal' || n.category === 'BSCS Class' || n.category === 'Academic')
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    res.json({
      privacy: db.privacy,
      semesters: db.semesters,
      subjects: db.subjects,
      directory,
      overview: {
        totalEnrolledStudents: db.students.length,
        activeSemesterCount: db.semesters.filter((s) => s.status === 'active').length,
        averageAttendancePercent,
        averageMarksPercent,
        totalMaterials: db.materials.length,
        totalAssignments: db.assignments.length,
      },
      consentedAttendance,
      consentedMarks,
      assignments: db.assignments,
      presentations: db.presentations,
      materials,
      classNotices,
    });
  });

  // Personal Student Record Verification (Roll Number + Student PIN)
  app.post('/api/portal/my-records', requirePortalAuth, async (req: Request, res: Response) => {
    const db = getDb();
    const rollNumber = sanitizeString(req.body?.rollNumber, 40).toLowerCase();
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

    if (!rollNumber || !pin) {
      res.status(400).json({ error: 'Roll number and personal student PIN are required.' });
      return;
    }

    const student = db.students.find((s) => s.rollNumber.toLowerCase() === rollNumber);
    if (!student || !student.pinHash) {
      res.status(404).json({
        error: 'No student record with an active PIN was found for that roll number. Ask an instructor to set your PIN.',
      });
      return;
    }

    const ok = await verifySecret(pin, student.pinHash);
    if (!ok) {
      res.status(401).json({ error: 'Incorrect personal student PIN.' });
      return;
    }

    const attendance = db.attendance.filter((a) => a.studentId === student.id);
    const marks = db.marks.filter((m) => m.studentId === student.id);

    res.json({
      student: {
        id: student.id,
        rollNumber: student.rollNumber,
        fullName: student.fullName,
        semesterNumber: student.semesterNumber,
        section: student.section,
        consentDirectory: student.consentDirectory,
        consentAcademicDisplay: student.consentAcademicDisplay,
        hasPin: true,
      },
      attendance,
      marks,
    });
  });

  // Safe Study Material PDF download (portal auth required)
  app.get('/api/materials/:id/download', requirePortalAuth, (req: Request, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const mat = db.materials.find((m) => m.id === id);
    if (!mat) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    const safePath = resolveSafeUploadPath(mat.storedFileName);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'PDF file unavailable on server.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${mat.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
    );
    res.sendFile(safePath);
  });

  // --- SINGLE-OWNER ADMIN PANEL ROUTES ---
  app.get('/api/admin/dashboard', requireAdminAuth, (_req: Request, res: Response) => {
    const db = getDb();
    const studentEnvConfigured = Boolean(
      process.env.STUDENT_ACCESS_CODE && process.env.STUDENT_ACCESS_CODE.trim().length > 0,
    );
    res.json({
      siteContent: db.siteContent,
      privacy: db.privacy,
      studentCodeConfigured: studentEnvConfigured || Boolean(db.studentAccessCodeHash),
      semesters: db.semesters,
      subjects: db.subjects,
      students: db.students.map(({ pinHash, ...rest }) => ({ ...rest, hasPin: Boolean(pinHash) })),
      attendance: db.attendance,
      marks: db.marks,
      assignments: db.assignments,
      presentations: db.presentations,
      materials: db.materials.map(({ storedFileName: _hidden, ...rest }) => rest),
      notices: db.notices.sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
      ),
      auditLogs: db.auditLogs,
    });
  });

  // Configure shared student portal access code (Admin only)
  app.post('/api/admin/student-access-code', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
    if (accessCode.length < 4 || accessCode.length > 64) {
      res.status(400).json({ error: 'Shared access code must be between 4 and 64 characters.' });
      return;
    }
    db.studentAccessCodeHash = await hashSecret(accessCode);
    appendAuditLog(
      db,
      req.user!,
      'UPDATE_STUDENT_ACCESS_CODE',
      'Security',
      'Updated shared BSCS Student Portal access code',
    );
    saveDb(db);
    res.json({ ok: true });
  });

  // Update portal privacy & consent defaults (Admin only)
  app.put('/api/admin/privacy', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const directoryMode = req.body?.directoryMode;
    const recordsMode = req.body?.recordsMode;
    if (
      !['consented_only', 'names_only', 'hidden'].includes(directoryMode) ||
      !['pin_or_consent', 'pin_required', 'overview_only'].includes(recordsMode)
    ) {
      res.status(400).json({ error: 'Invalid privacy configuration option.' });
      return;
    }
    db.privacy = { directoryMode, recordsMode };
    appendAuditLog(
      db,
      req.user!,
      'UPDATE_PRIVACY_POLICY',
      'Privacy',
      `Directory: ${directoryMode}, Records: ${recordsMode}`,
    );
    saveDb(db);
    res.json({ privacy: db.privacy });
  });


  // Semester Management (Admin only)
  app.put('/api/admin/semesters/:num', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const num = Number(req.params.num);
    const semester = db.semesters.find((s) => s.number === num);
    if (!semester) {
      res.status(404).json({ error: 'Semester not found.' });
      return;
    }
    const status = req.body?.status === 'active' ? 'active' : 'coming_soon';
    const title = sanitizeString(req.body?.title, 120) || semester.title;
    const academicSession = sanitizeString(req.body?.academicSession, 100) || semester.academicSession;
    const description = sanitizeString(req.body?.description, 500) || semester.description;

    semester.status = status;
    semester.title = title;
    semester.academicSession = academicSession;
    semester.description = description;

    appendAuditLog(
      db,
      req.user!,
      'UPDATE_SEMESTER',
      'Semester',
      `Semester 0${num} set to ${status.toUpperCase()} (${academicSession})`,
    );
    saveDb(db);
    res.json({ semester });
  });

  // Site Content & Image Upload (Staff)
  app.put('/api/admin/site-content', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const incoming = req.body as Partial<PublicSiteContent>;
    const current = db.siteContent;

    db.siteContent = {
      ...current,
      collegeName: sanitizeString(incoming.collegeName, 160) || current.collegeName,
      shortName: sanitizeString(incoming.shortName, 80) || current.shortName,
      affiliation: sanitizeString(incoming.affiliation, 200) || current.affiliation,
      address: sanitizeString(incoming.address, 240) || current.address,
      telephone: sanitizeString(incoming.telephone, 80) || current.telephone,
      telephoneVerified:
        typeof incoming.telephoneVerified === 'boolean'
          ? incoming.telephoneVerified
          : current.telephoneVerified,
      email: sanitizeString(incoming.email, 160) || current.email,
      officeHours: sanitizeString(incoming.officeHours, 160) || current.officeHours,
      welcomeHeading: sanitizeString(incoming.welcomeHeading, 180) || current.welcomeHeading,
      welcomeSummary: sanitizeString(incoming.welcomeSummary, 600) || current.welcomeSummary,
      collegeIntro: sanitizeString(incoming.collegeIntro, 2000) || current.collegeIntro,
      collegeHistory: sanitizeString(incoming.collegeHistory, 2500) || current.collegeHistory,
      mission: sanitizeString(incoming.mission, 1000) || current.mission,
      vision: sanitizeString(incoming.vision, 1000) || current.vision,
      uogAffiliationDetails:
        sanitizeString(incoming.uogAffiliationDetails, 1500) || current.uogAffiliationDetails,
      principalName: sanitizeString(incoming.principalName, 140) || current.principalName,
      principalDesignation:
        sanitizeString(incoming.principalDesignation, 160) || current.principalDesignation,
      principalMessage: sanitizeString(incoming.principalMessage, 3000) || current.principalMessage,
      principalPhotoUrl:
        typeof incoming.principalPhotoUrl === 'string'
          ? incoming.principalPhotoUrl.slice(0, 300)
          : current.principalPhotoUrl,
      principalVerified:
        typeof incoming.principalVerified === 'boolean'
          ? incoming.principalVerified
          : current.principalVerified,
      emblemImageUrl:
        typeof incoming.emblemImageUrl === 'string'
          ? incoming.emblemImageUrl.slice(0, 300)
          : current.emblemImageUrl,
      admissions: incoming.admissions
        ? {
            procedure: sanitizeString(incoming.admissions.procedure, 1500) || current.admissions.procedure,
            eligibility: sanitizeString(incoming.admissions.eligibility, 1500) || current.admissions.eligibility,
            requiredDocuments:
              sanitizeString(incoming.admissions.requiredDocuments, 1500) ||
              current.admissions.requiredDocuments,
            applicationInfo:
              sanitizeString(incoming.admissions.applicationInfo, 1500) ||
              current.admissions.applicationInfo,
            schedule: sanitizeString(incoming.admissions.schedule, 1500) || current.admissions.schedule,
            feeStructure:
              sanitizeString(incoming.admissions.feeStructure, 1500) || current.admissions.feeStructure,
            importantNotices:
              sanitizeString(incoming.admissions.importantNotices, 1500) ||
              current.admissions.importantNotices,
            verified: Boolean(incoming.admissions.verified),
          }
        : current.admissions,
      rules: incoming.rules
        ? {
            attendance: sanitizeString(incoming.rules.attendance, 1500) || current.rules.attendance,
            discipline: sanitizeString(incoming.rules.discipline, 1500) || current.rules.discipline,
            examinations: sanitizeString(incoming.rules.examinations, 1500) || current.rules.examinations,
            assignments: sanitizeString(incoming.rules.assignments, 1500) || current.rules.assignments,
            academicConduct:
              sanitizeString(incoming.rules.academicConduct, 1500) || current.rules.academicConduct,
            generalRegulations:
              sanitizeString(incoming.rules.generalRegulations, 1500) ||
              current.rules.generalRegulations,
            verified: Boolean(incoming.rules.verified),
          }
        : current.rules,
      gallery: Array.isArray(incoming.gallery) ? incoming.gallery.slice(0, 24) : current.gallery,
    };

    appendAuditLog(
      db,
      req.user!,
      'UPDATE_SITE_CONTENT',
      'SiteContent',
      'Updated college profile, placeholders, or official verification flags',
    );
    saveDb(db);
    res.json({ siteContent: db.siteContent });
  });

  // Upload image (Principal photo, official emblem, or gallery photo)
  app.post('/api/admin/upload-image', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Only PNG, JPG, or WEBP image uploads are accepted.' });
      return;
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 3 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be 3 MB or smaller.' });
      return;
    }

    // Verify image magic bytes
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isWebp =
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isPng && !isJpg && !isWebp) {
      res.status(400).json({ error: 'Uploaded file does not match valid image header bytes.' });
      return;
    }

    const ext = isPng ? 'png' : isJpg ? 'jpg' : 'webp';
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const safePath = resolveSafeUploadPath(fileName);
    if (!safePath) {
      res.status(500).json({ error: 'Upload storage path check failed.' });
      return;
    }
    fs.writeFileSync(safePath, buffer);
    res.status(201).json({ url: `/api/uploads/${fileName}` });
  });

  // --- STUDENTS CRUD ---
  app.post('/api/admin/students', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const rollNumber = sanitizeString(req.body?.rollNumber, 40);
    const fullName = sanitizeString(req.body?.fullName, 120);
    const semesterNumber = sanitizeNumber(req.body?.semesterNumber, 1, 8, 1);
    const section = sanitizeString(req.body?.section, 20) || 'A';
    const email = sanitizeString(req.body?.email, 160);
    const phone = sanitizeString(req.body?.phone, 40);
    const consentDirectory = Boolean(req.body?.consentDirectory);
    const consentAcademicDisplay = Boolean(req.body?.consentAcademicDisplay);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

    if (!rollNumber || fullName.length < 2) {
      res.status(400).json({ error: 'Roll number and student full name are required.' });
      return;
    }
    if (db.students.some((s) => s.rollNumber.toLowerCase() === rollNumber.toLowerCase())) {
      res.status(409).json({ error: 'A student with this roll number already exists.' });
      return;
    }

    const pinHash = pin.length >= 4 ? await hashSecret(pin) : '';
    const student = {
      id: crypto.randomUUID(),
      rollNumber,
      fullName,
      semesterNumber,
      section,
      email,
      phone,
      consentDirectory,
      consentAcademicDisplay,
      hasPin: Boolean(pinHash),
      pinHash,
      createdAt: new Date().toISOString(),
    };
    db.students.push(student);
    appendAuditLog(
      db,
      req.user!,
      'CREATE_STUDENT',
      'Student',
      `Added student ${student.fullName} (${student.rollNumber})`,
    );
    saveDb(db);

    const { pinHash: _hidden, ...safeStudent } = student;
    res.status(201).json({ student: safeStudent });
  });

  app.put('/api/admin/students/:id', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const student = db.students.find((s) => s.id === id);
    if (!student) {
      res.status(404).json({ error: 'Student record not found.' });
      return;
    }

    const rollNumber = sanitizeString(req.body?.rollNumber, 40);
    const fullName = sanitizeString(req.body?.fullName, 120);
    if (!rollNumber || fullName.length < 2) {
      res.status(400).json({ error: 'Roll number and full name are required.' });
      return;
    }
    if (
      db.students.some(
        (s) => s.id !== id && s.rollNumber.toLowerCase() === rollNumber.toLowerCase(),
      )
    ) {
      res.status(409).json({ error: 'Another student already uses this roll number.' });
      return;
    }

    student.rollNumber = rollNumber;
    student.fullName = fullName;
    student.semesterNumber = sanitizeNumber(req.body?.semesterNumber, 1, 8, student.semesterNumber);
    student.section = sanitizeString(req.body?.section, 20) || 'A';
    student.email = sanitizeString(req.body?.email, 160);
    student.phone = sanitizeString(req.body?.phone, 40);
    student.consentDirectory = Boolean(req.body?.consentDirectory);
    student.consentAcademicDisplay = Boolean(req.body?.consentAcademicDisplay);

    const newPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (newPin.length >= 4) {
      student.pinHash = await hashSecret(newPin);
      student.hasPin = true;
    }

    appendAuditLog(
      db,
      req.user!,
      'UPDATE_STUDENT',
      'Student',
      `Updated student ${student.fullName} (${student.rollNumber})`,
    );
    saveDb(db);

    const { pinHash: _hidden, ...safeStudent }: { pinHash: string } & StudentAdminRecord = student;
    res.json({ student: safeStudent });
  });

  app.delete('/api/admin/students/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const target = db.students.find((s) => s.id === id);
    if (!target) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    db.students = db.students.filter((s) => s.id !== id);
    db.attendance = db.attendance.filter((a) => a.studentId !== id);
    db.marks = db.marks.filter((m) => m.studentId !== id);

    appendAuditLog(
      db,
      req.user!,
      'DELETE_STUDENT',
      'Student',
      `Deleted student ${target.fullName} (${target.rollNumber}) and linked academic records`,
    );
    saveDb(db);
    res.json({ ok: true });
  });

  // --- SUBJECTS CRUD ---
  app.post('/api/admin/subjects', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const semesterNumber = sanitizeNumber(req.body?.semesterNumber, 1, 8, 1);
    const code = sanitizeString(req.body?.code, 30);
    const name = sanitizeString(req.body?.name, 140);
    const creditHours = sanitizeNumber(req.body?.creditHours, 1, 6, 3);
    const instructorName = sanitizeString(req.body?.instructorName, 120) || 'To be assigned';
    const description = sanitizeString(req.body?.description, 500);

    if (!code || name.length < 2) {
      res.status(400).json({ error: 'Course code and subject name are required.' });
      return;
    }

    const subject = {
      id: crypto.randomUUID(),
      semesterNumber,
      code,
      name,
      creditHours,
      instructorName,
      description,
    };
    db.subjects.push(subject);
    appendAuditLog(
      db,
      req.user!,
      'CREATE_SUBJECT',
      'Subject',
      `Added ${subject.code} — ${subject.name} (Sem 0${semesterNumber})`,
    );
    saveDb(db);
    res.status(201).json({ subject });
  });

  app.put('/api/admin/subjects/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const subject = db.subjects.find((s) => s.id === id);
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    subject.semesterNumber = sanitizeNumber(req.body?.semesterNumber, 1, 8, subject.semesterNumber);
    subject.code = sanitizeString(req.body?.code, 30) || subject.code;
    subject.name = sanitizeString(req.body?.name, 140) || subject.name;
    subject.creditHours = sanitizeNumber(req.body?.creditHours, 1, 6, subject.creditHours);
    subject.instructorName = sanitizeString(req.body?.instructorName, 120) || subject.instructorName;
    subject.description = sanitizeString(req.body?.description, 500);

    appendAuditLog(
      db,
      req.user!,
      'UPDATE_SUBJECT',
      'Subject',
      `Updated ${subject.code} — ${subject.name}`,
    );
    saveDb(db);
    res.json({ subject });
  });

  app.delete('/api/admin/subjects/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const subject = db.subjects.find((s) => s.id === id);
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    db.subjects = db.subjects.filter((s) => s.id !== id);
    db.attendance = db.attendance.filter((a) => a.subjectId !== id);
    db.marks = db.marks.filter((m) => m.subjectId !== id);
    appendAuditLog(db, req.user!, 'DELETE_SUBJECT', 'Subject', `Deleted ${subject.code} — ${subject.name}`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- ATTENDANCE UPSERT & DELETE ---
  app.post('/api/admin/attendance', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const studentId = sanitizeString(req.body?.studentId, 80);
    const subjectId = sanitizeString(req.body?.subjectId, 80);
    const student = db.students.find((s) => s.id === studentId);
    const subject = db.subjects.find((s) => s.id === subjectId);
    if (!student || !subject) {
      res.status(400).json({ error: 'Valid student and subject are required.' });
      return;
    }

    const totalClasses = sanitizeNumber(req.body?.totalClasses, 0, 500, 0);
    const presentClasses = sanitizeNumber(req.body?.presentClasses, 0, totalClasses, 0);
    const absentClasses = Math.max(0, totalClasses - presentClasses);

    let record = db.attendance.find(
      (a) => a.studentId === studentId && a.subjectId === subjectId,
    );
    if (record) {
      record.totalClasses = totalClasses;
      record.presentClasses = presentClasses;
      record.absentClasses = absentClasses;
      record.semesterNumber = subject.semesterNumber;
      record.updatedAt = new Date().toISOString();
    } else {
      record = {
        id: crypto.randomUUID(),
        studentId,
        subjectId,
        semesterNumber: subject.semesterNumber,
        totalClasses,
        presentClasses,
        absentClasses,
        updatedAt: new Date().toISOString(),
      };
      db.attendance.push(record);
    }

    appendAuditLog(
      db,
      req.user!,
      'UPSERT_ATTENDANCE',
      'Attendance',
      `${student.rollNumber} in ${subject.code}: ${presentClasses}/${totalClasses} classes present`,
    );
    saveDb(db);
    res.json({ record });
  });

  app.delete('/api/admin/attendance/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const target = db.attendance.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    db.attendance = db.attendance.filter((a) => a.id !== id);
    appendAuditLog(db, req.user!, 'DELETE_ATTENDANCE', 'Attendance', `Removed attendance record ${id}`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- MARKS & RESULTS UPSERT & DELETE ---
  app.post('/api/admin/marks', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const studentId = sanitizeString(req.body?.studentId, 80);
    const subjectId = sanitizeString(req.body?.subjectId, 80);
    const student = db.students.find((s) => s.id === studentId);
    const subject = db.subjects.find((s) => s.id === subjectId);
    if (!student || !subject) {
      res.status(400).json({ error: 'Valid student and subject are required.' });
      return;
    }

    const midtermMax = sanitizeNumber(req.body?.midtermMax, 0, 200, 25);
    const midtermObtained = sanitizeNumber(req.body?.midtermObtained, 0, midtermMax, 0);
    const finalMax = sanitizeNumber(req.body?.finalMax, 0, 200, 50);
    const finalObtained = sanitizeNumber(req.body?.finalObtained, 0, finalMax, 0);
    const assignmentsMax = sanitizeNumber(req.body?.assignmentsMax, 0, 100, 10);
    const assignmentsObtained = sanitizeNumber(req.body?.assignmentsObtained, 0, assignmentsMax, 0);
    const presentationsMax = sanitizeNumber(req.body?.presentationsMax, 0, 100, 5);
    const presentationsObtained = sanitizeNumber(
      req.body?.presentationsObtained,
      0,
      presentationsMax,
      0,
    );
    const quizzesMax = sanitizeNumber(req.body?.quizzesMax, 0, 100, 10);
    const quizzesObtained = sanitizeNumber(req.body?.quizzesObtained, 0, quizzesMax, 0);

    let record = db.marks.find((m) => m.studentId === studentId && m.subjectId === subjectId);
    if (record) {
      record.semesterNumber = subject.semesterNumber;
      record.midtermObtained = midtermObtained;
      record.midtermMax = midtermMax;
      record.finalObtained = finalObtained;
      record.finalMax = finalMax;
      record.assignmentsObtained = assignmentsObtained;
      record.assignmentsMax = assignmentsMax;
      record.presentationsObtained = presentationsObtained;
      record.presentationsMax = presentationsMax;
      record.quizzesObtained = quizzesObtained;
      record.quizzesMax = quizzesMax;
      record.updatedAt = new Date().toISOString();
    } else {
      record = {
        id: crypto.randomUUID(),
        studentId,
        subjectId,
        semesterNumber: subject.semesterNumber,
        midtermObtained,
        midtermMax,
        finalObtained,
        finalMax,
        assignmentsObtained,
        assignmentsMax,
        presentationsObtained,
        presentationsMax,
        quizzesObtained,
        quizzesMax,
        updatedAt: new Date().toISOString(),
      };
      db.marks.push(record);
    }

    const totalObt =
      midtermObtained + finalObtained + assignmentsObtained + presentationsObtained + quizzesObtained;
    const totalMax = midtermMax + finalMax + assignmentsMax + presentationsMax + quizzesMax;

    appendAuditLog(
      db,
      req.user!,
      'UPSERT_MARKS',
      'Marks',
      `${student.rollNumber} in ${subject.code}: ${totalObt}/${totalMax} total marks`,
    );
    saveDb(db);
    res.json({ record });
  });

  app.delete('/api/admin/marks/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const target = db.marks.find((m) => m.id === id);
    if (!target) {
      res.status(404).json({ error: 'Marks record not found.' });
      return;
    }
    db.marks = db.marks.filter((m) => m.id !== id);
    appendAuditLog(db, req.user!, 'DELETE_MARKS', 'Marks', `Removed marks record ${id}`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- ASSIGNMENTS ---
  app.post('/api/admin/assignments', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const subjectId = sanitizeString(req.body?.subjectId, 80);
    const subject = db.subjects.find((s) => s.id === subjectId);
    const title = sanitizeString(req.body?.title, 160);
    const description = sanitizeString(req.body?.description, 1000);
    const dueDate = sanitizeString(req.body?.dueDate, 40);
    const totalMarks = sanitizeNumber(req.body?.totalMarks, 1, 100, 10);

    if (!subject || title.length < 2 || !dueDate) {
      res.status(400).json({ error: 'Subject, title, and due date are required.' });
      return;
    }

    const item = {
      id: crypto.randomUUID(),
      semesterNumber: subject.semesterNumber,
      subjectId,
      title,
      description,
      dueDate,
      totalMarks,
      createdAt: new Date().toISOString(),
    };
    db.assignments.unshift(item);
    appendAuditLog(
      db,
      req.user!,
      'CREATE_ASSIGNMENT',
      'Assignment',
      `Added assignment "${title}" (${subject.code})`,
    );
    saveDb(db);
    res.status(201).json({ assignment: item });
  });

  app.delete('/api/admin/assignments/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const target = db.assignments.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    db.assignments = db.assignments.filter((a) => a.id !== id);
    appendAuditLog(db, req.user!, 'DELETE_ASSIGNMENT', 'Assignment', `Deleted "${target.title}"`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- PRESENTATIONS ---
  app.post('/api/admin/presentations', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const subjectId = sanitizeString(req.body?.subjectId, 80);
    const subject = db.subjects.find((s) => s.id === subjectId);
    const topic = sanitizeString(req.body?.topic, 180);
    const presenterOrGroup = sanitizeString(req.body?.presenterOrGroup, 140);
    const scheduledDate = sanitizeString(req.body?.scheduledDate, 40);
    const notes = sanitizeString(req.body?.notes, 600);
    const maxMarks = sanitizeNumber(req.body?.maxMarks, 1, 100, 10);

    if (!subject || topic.length < 2 || !presenterOrGroup || !scheduledDate) {
      res.status(400).json({ error: 'Subject, topic, presenter/group, and scheduled date are required.' });
      return;
    }

    const item = {
      id: crypto.randomUUID(),
      semesterNumber: subject.semesterNumber,
      subjectId,
      topic,
      presenterOrGroup,
      scheduledDate,
      notes,
      maxMarks,
      createdAt: new Date().toISOString(),
    };
    db.presentations.unshift(item);
    appendAuditLog(
      db,
      req.user!,
      'CREATE_PRESENTATION',
      'Presentation',
      `Scheduled presentation "${topic}" (${presenterOrGroup})`,
    );
    saveDb(db);
    res.status(201).json({ presentation: item });
  });

  app.delete('/api/admin/presentations/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const target = db.presentations.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'Presentation record not found.' });
      return;
    }
    db.presentations = db.presentations.filter((p) => p.id !== id);
    appendAuditLog(db, req.user!, 'DELETE_PRESENTATION', 'Presentation', `Deleted "${target.topic}"`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- STUDY MATERIALS (PDF UPLOAD) ---
  app.post('/api/admin/materials', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const subjectId = sanitizeString(req.body?.subjectId, 80);
    const subject = db.subjects.find((s) => s.id === subjectId);
    const title = sanitizeString(req.body?.title, 160);
    const description = sanitizeString(req.body?.description, 600);
    const fileName = sanitizeString(req.body?.fileName, 140) || 'notes.pdf';
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';

    if (!subject || title.length < 2) {
      res.status(400).json({ error: 'Subject and material title are required.' });
      return;
    }

    const match = /^data:application\/pdf;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Please select a valid PDF file.' });
      return;
    }
    const buffer = Buffer.from(match[1], 'base64');
    if (buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'PDF file must be 10 MB or smaller.' });
      return;
    }
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      res.status(400).json({ error: 'Uploaded file does not have a valid PDF signature.' });
      return;
    }

    const storedFileName = `${crypto.randomUUID()}.pdf`;
    const safePath = resolveSafeUploadPath(storedFileName);
    if (!safePath) {
      res.status(500).json({ error: 'Unable to safely resolve storage path.' });
      return;
    }
    fs.writeFileSync(safePath, buffer);

    const material = {
      id: crypto.randomUUID(),
      semesterNumber: subject.semesterNumber,
      subjectId,
      title,
      description,
      fileName: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`,
      fileSizeBytes: buffer.length,
      storedFileName,
      uploadedByName: req.user!.name,
      uploadedAt: new Date().toISOString(),
    };
    db.materials.unshift(material);
    appendAuditLog(
      db,
      req.user!,
      'UPLOAD_MATERIAL',
      'StudyMaterial',
      `Uploaded PDF "${material.title}" (${subject.code})`,
    );
    saveDb(db);

    const { storedFileName: _hidden, ...safeMaterial } = material;
    res.status(201).json({ material: safeMaterial });
  });

  app.delete('/api/admin/materials/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const target = db.materials.find((m) => m.id === id);
    if (!target) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    const safePath = resolveSafeUploadPath(target.storedFileName);
    if (safePath && fs.existsSync(safePath)) {
      fs.unlinkSync(safePath);
    }
    db.materials = db.materials.filter((m) => m.id !== id);
    appendAuditLog(db, req.user!, 'DELETE_MATERIAL', 'StudyMaterial', `Deleted PDF "${target.title}"`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- NOTICES & ANNOUNCEMENTS ---
  app.post('/api/admin/notices', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const title = sanitizeString(req.body?.title, 180);
    const body = sanitizeString(req.body?.body, 2500);
    const validCategories: NoticeCategory[] = [
      'College',
      'UOG',
      'Examination',
      'Holiday',
      'Academic',
      'BSCS Class',
    ];
    const category: NoticeCategory = validCategories.includes(req.body?.category)
      ? req.body.category
      : 'College';
    const audience: 'public' | 'bscs_portal' =
      req.body?.audience === 'bscs_portal' ? 'bscs_portal' : 'public';
    const isPinned = Boolean(req.body?.isPinned);

    if (title.length < 3 || body.length < 5) {
      res.status(400).json({ error: 'Notice title and description are required.' });
      return;
    }

    const notice = {
      id: crypto.randomUUID(),
      title,
      body,
      category,
      audience,
      publishedAt: new Date().toISOString(),
      authorName: req.user!.name,
      isPinned,
    };
    db.notices.unshift(notice);
    appendAuditLog(
      db,
      req.user!,
      'PUBLISH_NOTICE',
      'Notice',
      `Published ${audience} ${category} notice: "${title}"`,
    );
    saveDb(db);
    res.status(201).json({ notice });
  });

  app.delete('/api/admin/notices/:id', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = sanitizeString(req.params.id, 80);
    const target = db.notices.find((n) => n.id === id);
    if (!target) {
      res.status(404).json({ error: 'Notice not found.' });
      return;
    }
    db.notices = db.notices.filter((n) => n.id !== id);
    appendAuditLog(db, req.user!, 'DELETE_NOTICE', 'Notice', `Deleted notice "${target.title}"`);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- VITE / STATIC PRODUCTION SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GGC Ghakhar Mandi BSCS Portal listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase.ts';
import { STATIC_PUBLIC_BOOTSTRAP } from './staticFallback.ts';
import type {
  AdminDashboardPayload,
  AssignmentItem,
  AssignmentSubmission,
  AssignmentSubmissionMode,
  AssignmentSubmissionSubject,
  AttendanceRecord,
  AttendanceSheetConfig,
  AuditLogEntry,
  AuthSessionUser,
  MarksRecord,
  NoticeCategory,
  NoticeItem,
  PortalPrivacySettings,
  PresentationItem,
  PublicBootstrapPayload,
  PublicSiteContent,
  SemesterInfo,
  StudentAdminRecord,
  StudentPortalDashboardPayload,
  StudentPublicProfile,
  StudyMaterial,
  Subject,
} from '../types.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'hamzabilal.gkr@gmail.com';
export const ADMIN_LOGIN_EMAIL =
  (import.meta.env.VITE_ADMIN_LOGIN_EMAIL as string | undefined)?.trim() ||
  'admin@ggc-ghakhar.app';
export const STUDENT_LOGIN_EMAIL =
  (import.meta.env.VITE_STUDENT_LOGIN_EMAIL as string | undefined)?.trim() ||
  'student@ggc-ghakhar.app';
const MAX_INLINE_PDF_BYTES = 650 * 1024; // 650 KB raw PDF (~870 KB base64) fits cleanly in 1 MB Firestore doc

function clampStr(value: string | undefined | null, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function clampNum(value: number | string | undefined | null, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function normalizeEmail(email: string | undefined | null): string {
  return clampStr(email, 160).toLowerCase();
}

function sortByDateDesc<T>(items: T[], getDate: (item: T) => string): T[] {
  return [...items].sort((a, b) => getDate(b).localeCompare(getDate(a)));
}

export function compareRollNumbers(a: string, b: string): number {
  return a.trim().localeCompare(b.trim(), undefined, { numeric: true, sensitivity: 'base' });
}

function getLocalTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDateExpired(dateStr: string | undefined | null): boolean {
  const raw = String(dateStr || '').trim();
  if (!raw) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw < getLocalTodayKey();
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  const key = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  return key < getLocalTodayKey();
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) map.set(item.id, item);
  return Array.from(map.values());
}

function computeDirectoryVisible(): boolean {
  return true;
}

function computeRecordVisible(): boolean {
  return true;
}

function mapAttendanceSheet(data?: DocumentData | null): AttendanceSheetConfig {
  const rawUrl = String(data?.sheetUrl || '').trim();
  const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
  return {
    sheetUrl: safeUrl,
    title: String(data?.title || 'BSCS Attendance Sheet').trim() || 'BSCS Attendance Sheet',
    updatedAt: data?.updatedAt ? toIsoString(data.updatedAt) : '',
  };
}

function mapAssignmentSubmission(data: DocumentData): AssignmentSubmission {
  const rawUrl = String(data.driveLink || '').trim();
  const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
  return {
    id: String(data.id || ''),
    rollNumber: String(data.rollNumber || ''),
    studentName: String(data.studentName || ''),
    subject: data.subject === 'ICT' ? 'ICT' : 'PF',
    driveLink: safeUrl,
    createdAt: toIsoString(data.createdAt),
  };
}

// --- Auth Helpers ---
export async function checkIsAdmin(fbUser: User | null): Promise<boolean> {
  if (!fbUser) return false;
  const email = (fbUser.email || '').toLowerCase();
  if (fbUser.emailVerified && email === BOOTSTRAP_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', fbUser.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toAuthSessionUser(fbUser: User | null): Promise<AuthSessionUser | null> {
  if (!fbUser) return null;
  const admin = await checkIsAdmin(fbUser);
  return {
    id: fbUser.uid,
    name: fbUser.displayName || (admin ? 'Owner Admin' : 'BSCS Student'),
    email: fbUser.email || '',
    role: admin ? 'admin' : 'student',
  };
}

function mapPasscodeAuthError(error: unknown, roleLabel: string): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      'Code login is not enabled yet. Enable Email/Password in Firebase Console → Authentication → Sign-in method.',
    );
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return new Error(`Invalid ${roleLabel} code. Please check the code and try again.`);
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Too many failed attempts. Please wait a minute and try again.');
  }
  if (error instanceof Error) return error;
  return new Error(`Unable to verify ${roleLabel} code.`);
}

const STUDENT_SESSION_VERSION_KEY = 'ggc_student_session_version_v1';

function getSavedStudentSessionVersion(): number | null {
  try {
    const raw = window.localStorage.getItem(STUDENT_SESSION_VERSION_KEY);
    if (raw === null || raw.trim() === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

function saveStudentSessionVersion(version: number): void {
  try {
    window.localStorage.setItem(STUDENT_SESSION_VERSION_KEY, String(Math.max(0, Math.floor(version))));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

function clearSavedStudentSessionVersion(): void {
  try {
    window.localStorage.removeItem(STUDENT_SESSION_VERSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function parseSessionVersion(data?: DocumentData | null): number {
  const n = Number(data?.studentSessionVersion);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function isStudentVersionStale(liveVersion: number): boolean {
  if (liveVersion <= 0) return false;
  const saved = getSavedStudentSessionVersion();
  return saved === null || saved < liveVersion;
}

export async function checkStudentSessionVersion(): Promise<{ valid: boolean; liveVersion: number }> {
  try {
    const snap = await getDocFromServer(doc(db, 'config', 'portal'));
    const liveVersion = snap.exists() ? parseSessionVersion(snap.data()) : 0;
    return { valid: !isStudentVersionStale(liveVersion), liveVersion };
  } catch {
    // Fall back to regular getDoc if offline
    try {
      const snap = await getDoc(doc(db, 'config', 'portal'));
      const liveVersion = snap.exists() ? parseSessionVersion(snap.data()) : 0;
      return { valid: !isStudentVersionStale(liveVersion), liveVersion };
    } catch {
      return { valid: true, liveVersion: 0 };
    }
  }
}

let studentLoginInProgress = false;

export function isStudentLoginInProgress(): boolean {
  return studentLoginInProgress;
}

export function watchStudentSessionInvalidation(onInvalidated: () => void): () => void {
  let triggered = false;
  return onSnapshot(
    doc(db, 'config', 'portal'),
    (snap) => {
      if (triggered || studentLoginInProgress || !snap.exists()) return;
      const liveVersion = parseSessionVersion(snap.data());
      if (isStudentVersionStale(liveVersion)) {
        triggered = true;
        clearSavedStudentSessionVersion();
        onInvalidated();
      }
    },
    () => {
      // Ignore transient listener errors; login & refresh checks still guard sessions
    },
  );
}

async function bumpStudentSessionVersion(): Promise<void> {
  const portalRef = doc(db, 'config', 'portal');
  let snap;
  try {
    snap = await getDocFromServer(portalRef);
  } catch {
    snap = await getDoc(portalRef);
  }
  const prev = snap.exists() ? snap.data() : {};
  const currentVersion = parseSessionVersion(prev);
  const nextVersion = Math.min(1000000, currentVersion + 1);
  await setDoc(portalRef, {
    directoryMode:
      prev.directoryMode === 'names_only' || prev.directoryMode === 'hidden'
        ? prev.directoryMode
        : 'consented_only',
    recordsMode:
      prev.recordsMode === 'pin_required' || prev.recordsMode === 'overview_only'
        ? prev.recordsMode
        : 'pin_or_consent',
    totalEnrolledStudents: clampNum(prev.totalEnrolledStudents, 0, 100000),
    totalMaterials: clampNum(prev.totalMaterials, 0, 100000),
    studentSessionVersion: nextVersion,
    updatedAt: serverTimestamp(),
  });
}

export async function signInStudentWithPasscode(accessCode: string): Promise<AuthSessionUser> {
  const cleanCode = accessCode.trim();
  if (cleanCode.length < 6) {
    throw new Error('Please enter a valid access code (at least 6 characters).');
  }
  studentLoginInProgress = true;
  try {
    const cred = await signInWithEmailAndPassword(auth, STUDENT_LOGIN_EMAIL, cleanCode);
    const user = await toAuthSessionUser(cred.user);
    if (!user) throw new Error('Unable to start student portal session.');
    try {
      const portalSnap = await getDocFromServer(doc(db, 'config', 'portal'));
      saveStudentSessionVersion(portalSnap.exists() ? parseSessionVersion(portalSnap.data()) : 0);
    } catch {
      const portalSnap = await getDoc(doc(db, 'config', 'portal'));
      saveStudentSessionVersion(portalSnap.exists() ? parseSessionVersion(portalSnap.data()) : 0);
    }
    return user;
  } catch (error) {
    throw mapPasscodeAuthError(error, 'Student Portal');
  } finally {
    studentLoginInProgress = false;
  }
}

export async function updateStudentPortalAccessCode(
  actor: AuthSessionUser,
  currentCode: string,
  newCode: string,
): Promise<void> {
  const cleanCurrent = currentCode.trim();
  const cleanNew = newCode.trim();
  if (cleanCurrent.length < 6) {
    throw new Error('Please enter the current student access code.');
  }
  if (cleanNew.length < 6) {
    throw new Error('New student access code must be at least 6 characters.');
  }
  if (cleanCurrent === cleanNew) {
    throw new Error('New access code must be different from the current code.');
  }

  const tempApp = initializeApp(firebaseConfig, `student-code-updater-${Date.now()}`);
  const tempAuth = getAuth(tempApp);
  try {
    await setPersistence(tempAuth, inMemoryPersistence);
    const cred = await signInWithEmailAndPassword(tempAuth, STUDENT_LOGIN_EMAIL, cleanCurrent);
    await updatePassword(cred.user, cleanNew);
    await signOut(tempAuth);
  } catch (error) {
    throw mapPasscodeAuthError(error, 'current Student Portal');
  } finally {
    await deleteApp(tempApp).catch(() => undefined);
  }

  await bumpStudentSessionVersion();

  await writeAuditLog(
    actor,
    'UPDATE_STUDENT_ACCESS_CODE',
    'auth',
    'Updated shared BSCS Student Portal access code and signed out all student devices',
  );
}

export async function signInAdminWithPasscode(passcode: string): Promise<AuthSessionUser> {
  const cleanCode = passcode.trim();
  if (cleanCode.length < 6) {
    throw new Error('Please enter a valid admin passcode (at least 6 characters).');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, ADMIN_LOGIN_EMAIL, cleanCode);
    const user = await toAuthSessionUser(cred.user);
    if (!user || user.role !== 'admin') {
      throw new Error(
        'Signed in, but this account UID is not yet added to the Firestore "admins" collection.',
      );
    }
    return user;
  } catch (error) {
    throw mapPasscodeAuthError(error, 'Admin');
  }
}

export async function signInWithGoogle(): Promise<AuthSessionUser> {
  const cred = await signInWithPopup(auth, googleProvider);
  const user = await toAuthSessionUser(cred.user);
  if (!user) {
    throw new Error('Unable to retrieve account details from Google sign-in.');
  }
  return user;
}

export async function signOutFirebase(): Promise<void> {
  clearSavedStudentSessionVersion();
  await signOut(auth);
}

// --- Audit Logging ---
async function writeAuditLog(
  actor: AuthSessionUser,
  action: string,
  entityType: string,
  targetSummary: string,
): Promise<void> {
  const id = makeId('log');
  const path = 'audit_logs';
  try {
    await setDoc(doc(db, path, id), {
      id,
      timestamp: serverTimestamp(),
      actorName: clampStr(actor.name, 120) || 'Admin',
      actorEmail: normalizeEmail(actor.email),
      actorRole: 'admin',
      action: clampStr(action, 80),
      entityType: clampStr(entityType, 80),
      targetSummary: clampStr(targetSummary, 400),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${id}`);
  }
}

// --- Mapping Helpers ---
function mapSiteConfig(data: DocumentData): PublicSiteContent {
  const fallback = STATIC_PUBLIC_BOOTSTRAP.siteContent;
  return {
    collegeName: typeof data.collegeName === 'string' ? data.collegeName : fallback.collegeName,
    shortName: typeof data.shortName === 'string' ? data.shortName : fallback.shortName,
    affiliation: typeof data.affiliation === 'string' ? data.affiliation : fallback.affiliation,
    address: typeof data.address === 'string' ? data.address : fallback.address,
    telephone: typeof data.telephone === 'string' ? data.telephone : fallback.telephone,
    telephoneVerified:
      typeof data.telephoneVerified === 'boolean'
        ? data.telephoneVerified
        : fallback.telephoneVerified,
    email: typeof data.email === 'string' ? data.email : fallback.email,
    officeHours: typeof data.officeHours === 'string' ? data.officeHours : fallback.officeHours,
    welcomeHeading:
      typeof data.welcomeHeading === 'string' ? data.welcomeHeading : fallback.welcomeHeading,
    welcomeSummary:
      typeof data.welcomeSummary === 'string' ? data.welcomeSummary : fallback.welcomeSummary,
    collegeIntro: typeof data.collegeIntro === 'string' ? data.collegeIntro : fallback.collegeIntro,
    collegeHistory:
      typeof data.collegeHistory === 'string' ? data.collegeHistory : fallback.collegeHistory,
    mission: typeof data.mission === 'string' ? data.mission : fallback.mission,
    vision: typeof data.vision === 'string' ? data.vision : fallback.vision,
    uogAffiliationDetails:
      typeof data.uogAffiliationDetails === 'string'
        ? data.uogAffiliationDetails
        : fallback.uogAffiliationDetails,
    principalName:
      typeof data.principalName === 'string' ? data.principalName : fallback.principalName,
    principalDesignation:
      typeof data.principalDesignation === 'string'
        ? data.principalDesignation
        : fallback.principalDesignation,
    principalMessage:
      typeof data.principalMessage === 'string' ? data.principalMessage : fallback.principalMessage,
    principalPhotoUrl:
      typeof data.principalPhotoUrl === 'string'
        ? data.principalPhotoUrl
        : fallback.principalPhotoUrl,
    principalVerified:
      typeof data.principalVerified === 'boolean'
        ? data.principalVerified
        : fallback.principalVerified,
    emblemImageUrl:
      typeof data.emblemImageUrl === 'string' ? data.emblemImageUrl : fallback.emblemImageUrl,
    admissions: data.admissions && typeof data.admissions === 'object' ? data.admissions : fallback.admissions,
    rules: data.rules && typeof data.rules === 'object' ? data.rules : fallback.rules,
    gallery: Array.isArray(data.gallery) ? data.gallery : fallback.gallery,
  };
}

function buildSiteConfigDoc(content: PublicSiteContent) {
  return {
    collegeName: clampStr(content.collegeName, 160),
    shortName: clampStr(content.shortName, 80),
    affiliation: clampStr(content.affiliation, 200),
    address: clampStr(content.address, 240),
    telephone: clampStr(content.telephone, 60),
    telephoneVerified: Boolean(content.telephoneVerified),
    email: clampStr(content.email, 160),
    officeHours: clampStr(content.officeHours, 160),
    welcomeHeading: clampStr(content.welcomeHeading, 200),
    welcomeSummary: clampStr(content.welcomeSummary, 800),
    collegeIntro: clampStr(content.collegeIntro, 2000),
    collegeHistory: clampStr(content.collegeHistory, 2500),
    mission: clampStr(content.mission, 1000),
    vision: clampStr(content.vision, 1000),
    uogAffiliationDetails: clampStr(content.uogAffiliationDetails, 1500),
    principalName: clampStr(content.principalName, 160),
    principalDesignation: clampStr(content.principalDesignation, 160),
    principalMessage: clampStr(content.principalMessage, 2000),
    principalPhotoUrl: clampStr(content.principalPhotoUrl, 600),
    principalVerified: Boolean(content.principalVerified),
    emblemImageUrl: clampStr(content.emblemImageUrl, 600),
    admissions: content.admissions,
    rules: content.rules,
    gallery: (content.gallery || []).slice(0, 20),
    updatedAt: serverTimestamp(),
  };
}

function mapSemester(data: DocumentData): SemesterInfo {
  return {
    number: Number(data.number),
    title: String(data.title || ''),
    status: data.status === 'active' ? 'active' : 'coming_soon',
    academicSession: String(data.academicSession || ''),
    description: String(data.description || ''),
  };
}

function mapSubject(data: DocumentData): Subject {
  return {
    id: String(data.id),
    semesterNumber: Number(data.semesterNumber),
    code: String(data.code || ''),
    name: String(data.name || ''),
    creditHours: Number(data.creditHours || 3),
    instructorName: String(data.instructorName || ''),
    description: String(data.description || ''),
  };
}

function mapStudentPublic(data: DocumentData): StudentPublicProfile {
  return {
    id: String(data.id),
    rollNumber: String(data.rollNumber || ''),
    fullName: String(data.fullName || ''),
    semesterNumber: Number(data.semesterNumber || 1),
    section: String(data.section || 'A'),
    consentDirectory: Boolean(data.consentDirectory),
    consentAcademicDisplay: Boolean(data.consentAcademicDisplay),
    hasPin: Boolean(data.hasPin),
  };
}

function mapAttendance(data: DocumentData): AttendanceRecord {
  return {
    id: String(data.id),
    studentId: String(data.studentId),
    semesterNumber: Number(data.semesterNumber || 1),
    totalClasses: Number(data.totalClasses || 0),
    presentClasses: Number(data.presentClasses || 0),
    absentClasses: Number(data.absentClasses || 0),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapMarks(data: DocumentData): MarksRecord {
  return {
    id: String(data.id),
    studentId: String(data.studentId),
    subjectId: String(data.subjectId),
    semesterNumber: Number(data.semesterNumber || 1),
    midtermObtained: Number(data.midtermObtained || 0),
    midtermMax: Number(data.midtermMax || 0),
    finalObtained: Number(data.finalObtained || 0),
    finalMax: Number(data.finalMax || 0),
    assignmentsObtained: Number(data.assignmentsObtained || 0),
    assignmentsMax: Number(data.assignmentsMax || 0),
    presentationsObtained: Number(data.presentationsObtained || 0),
    presentationsMax: Number(data.presentationsMax || 0),
    quizzesObtained: Number(data.quizzesObtained || 0),
    quizzesMax: Number(data.quizzesMax || 0),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapAssignment(data: DocumentData): AssignmentItem {
  return {
    id: String(data.id),
    semesterNumber: Number(data.semesterNumber || 1),
    subjectId: String(data.subjectId || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    dueDate: String(data.dueDate || ''),
    totalMarks: Number(data.totalMarks || 0),
    submissionMode: data.submissionMode === 'manual' ? 'manual' : 'online',
    createdAt: toIsoString(data.createdAt),
  };
}

function mapPresentation(data: DocumentData): PresentationItem {
  return {
    id: String(data.id),
    semesterNumber: Number(data.semesterNumber || 1),
    subjectId: String(data.subjectId || ''),
    topic: String(data.topic || ''),
    presenterOrGroup: String(data.presenterOrGroup || ''),
    scheduledDate: String(data.scheduledDate || ''),
    notes: String(data.notes || ''),
    maxMarks: Number(data.maxMarks || 0),
    createdAt: toIsoString(data.createdAt),
  };
}

function mapMaterial(data: DocumentData): StudyMaterial {
  return {
    id: String(data.id),
    semesterNumber: Number(data.semesterNumber || 1),
    subjectId: String(data.subjectId || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    fileName: String(data.fileName || 'document.pdf'),
    fileSizeBytes: Number(data.fileSizeBytes || 0),
    externalUrl: typeof data.externalUrl === 'string' ? data.externalUrl : '',
    storageType: data.storageType === 'external_url' ? 'external_url' : 'inline_firestore',
    uploadedByName: String(data.uploadedByName || 'Faculty'),
    uploadedAt: toIsoString(data.uploadedAt),
  };
}

function mapNotice(data: DocumentData): NoticeItem {
  return {
    id: String(data.id),
    title: String(data.title || ''),
    body: String(data.body || ''),
    category: (data.category as NoticeCategory) || 'Academic',
    audience: data.audience === 'bscs_portal' ? 'bscs_portal' : 'public',
    publishedAt: toIsoString(data.publishedAt),
    authorName: String(data.authorName || 'Administration'),
    isPinned: Boolean(data.isPinned),
  };
}

function mapAuditLog(data: DocumentData): AuditLogEntry {
  return {
    id: String(data.id),
    timestamp: toIsoString(data.timestamp),
    actorName: String(data.actorName || ''),
    actorEmail: String(data.actorEmail || ''),
    actorRole: data.actorRole === 'admin' ? 'admin' : 'student',
    action: String(data.action || ''),
    entityType: String(data.entityType || ''),
    targetSummary: String(data.targetSummary || ''),
  };
}

// --- One-Time Admin Initializer (Seed if empty) ---
async function ensureInitialDataForAdmin(): Promise<void> {
  const siteRef = doc(db, 'config', 'site');
  const portalRef = doc(db, 'config', 'portal');
  const [siteSnap, portalSnap, semSnap, subSnap] = await Promise.all([
    getDoc(siteRef),
    getDoc(portalRef),
    getDocs(query(collection(db, 'semesters'), limit(10))),
    getDocs(query(collection(db, 'subjects'), limit(10))),
  ]);

  const batch = writeBatch(db);
  let hasWrites = false;

  if (!siteSnap.exists()) {
    batch.set(siteRef, buildSiteConfigDoc(STATIC_PUBLIC_BOOTSTRAP.siteContent));
    hasWrites = true;
  }

  if (!portalSnap.exists()) {
    batch.set(portalRef, {
      directoryMode: 'consented_only',
      recordsMode: 'pin_or_consent',
      totalEnrolledStudents: 0,
      totalMaterials: 0,
      updatedAt: serverTimestamp(),
    });
    hasWrites = true;
  }

  if (semSnap.empty) {
    for (const sem of STATIC_PUBLIC_BOOTSTRAP.semesters) {
      batch.set(doc(db, 'semesters', `sem-${sem.number}`), {
        number: sem.number,
        title: clampStr(sem.title, 200),
        status: sem.status,
        academicSession: clampStr(sem.academicSession, 120),
        description: clampStr(sem.description, 1000),
        updatedAt: serverTimestamp(),
      });
    }
    hasWrites = true;
  }

  if (subSnap.empty) {
    for (const sub of STATIC_PUBLIC_BOOTSTRAP.subjects) {
      batch.set(doc(db, 'subjects', sub.id), {
        id: sub.id,
        semesterNumber: sub.semesterNumber,
        code: clampStr(sub.code, 40),
        name: clampStr(sub.name, 200),
        creditHours: clampNum(sub.creditHours, 1, 6),
        instructorName: clampStr(sub.instructorName, 120),
        description: clampStr(sub.description, 1000),
        updatedAt: serverTimestamp(),
      });
    }
    hasWrites = true;
  }

  if (hasWrites) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'initial_seed');
    }
  }
}

async function syncPortalCounters(
  overrideCounts?: Partial<{ totalEnrolledStudents: number; totalMaterials: number }>,
): Promise<void> {
  const portalRef = doc(db, 'config', 'portal');
  const snap = await getDoc(portalRef);
  const current = snap.exists()
    ? snap.data()
    : {
        directoryMode: 'consented_only',
        recordsMode: 'pin_or_consent',
        totalEnrolledStudents: 0,
        totalMaterials: 0,
      };
  const studentsCount =
    overrideCounts?.totalEnrolledStudents ??
    (await getDocs(query(collection(db, 'students'), limit(1000)))).size;
  const materialsCount =
    overrideCounts?.totalMaterials ??
    (await getDocs(query(collection(db, 'materials'), limit(1000)))).size;

  await setDoc(portalRef, {
    directoryMode: current.directoryMode || 'consented_only',
    recordsMode: current.recordsMode || 'pin_or_consent',
    totalEnrolledStudents: studentsCount,
    totalMaterials: materialsCount,
    studentSessionVersion: parseSessionVersion(current),
    updatedAt: serverTimestamp(),
  });
}

// --- Public Data Loader ---
export async function loadPublicBootstrapFromFirestore(): Promise<PublicBootstrapPayload> {
  try {
    const [siteSnap, semSnap, subSnap, noticeSnap] = await Promise.all([
      getDoc(doc(db, 'config', 'site')),
      getDocs(query(collection(db, 'semesters'), limit(20))),
      getDocs(query(collection(db, 'subjects'), limit(100))),
      getDocs(
        query(collection(db, 'notices'), where('audience', '==', 'public'), limit(50)),
      ),
    ]);

    const siteContent = siteSnap.exists()
      ? mapSiteConfig(siteSnap.data())
      : STATIC_PUBLIC_BOOTSTRAP.siteContent;

    const semesters = semSnap.empty
      ? STATIC_PUBLIC_BOOTSTRAP.semesters
      : semSnap.docs.map((d) => mapSemester(d.data())).sort((a, b) => a.number - b.number);

    const subjects = subSnap.empty
      ? STATIC_PUBLIC_BOOTSTRAP.subjects
      : subSnap.docs.map((d) => mapSubject(d.data()));

    const publicNotices = noticeSnap.empty
      ? STATIC_PUBLIC_BOOTSTRAP.publicNotices
      : noticeSnap.docs
          .map((d) => mapNotice(d.data()))
          .sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            return b.publishedAt.localeCompare(a.publishedAt);
          });

    return { siteContent, semesters, subjects, publicNotices };
  } catch (error) {
    console.warn('Firestore public bootstrap fallback used:', error);
    return STATIC_PUBLIC_BOOTSTRAP;
  }
}

// --- Student Portal Dashboard Loader ---
export async function loadStudentPortalDashboard(
  user: AuthSessionUser,
): Promise<StudentPortalDashboardPayload> {
  const isAdmin = user.role === 'admin';
  const emailLower = normalizeEmail(user.email);

  try {
    const [
      portalSnap,
      attendanceConfigSnap,
      semSnap,
      subSnap,
      assignmentsSnap,
      presentationsSnap,
      materialsSnap,
      classNoticesSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'config', 'portal')),
      getDoc(doc(db, 'config', 'attendance')),
      getDocs(query(collection(db, 'semesters'), limit(20))),
      getDocs(query(collection(db, 'subjects'), limit(100))),
      getDocs(query(collection(db, 'assignments'), where('audience', '==', 'bscs_portal'), limit(100))),
      getDocs(query(collection(db, 'presentations'), where('audience', '==', 'bscs_portal'), limit(100))),
      getDocs(query(collection(db, 'materials'), where('audience', '==', 'bscs_portal'), limit(100))),
      getDocs(query(collection(db, 'notices'), where('audience', '==', 'bscs_portal'), limit(100))),
    ]);

    const portalData = portalSnap.exists() ? portalSnap.data() : null;
    const attendanceSheet = mapAttendanceSheet(
      attendanceConfigSnap.exists() ? attendanceConfigSnap.data() : null,
    );
    const privacy: PortalPrivacySettings = {
      directoryMode:
        portalData?.directoryMode === 'names_only' || portalData?.directoryMode === 'hidden'
          ? portalData.directoryMode
          : 'consented_only',
      recordsMode:
        portalData?.recordsMode === 'pin_required' || portalData?.recordsMode === 'overview_only'
          ? portalData.recordsMode
          : 'pin_or_consent',
    };

    let directory: StudentPublicProfile[] = [];
    const consentedAttendance: AttendanceRecord[] = [];
    let consentedMarks: MarksRecord[] = [];

    if (isAdmin) {
      const [allSt, allMk] = await Promise.all([
        getDocs(query(collection(db, 'students'), limit(200))),
        getDocs(query(collection(db, 'marks'), limit(200))),
      ]);
      directory = allSt.docs.map((d) => mapStudentPublic(d.data()));
      consentedMarks = allMk.docs.map((d) => mapMarks(d.data()));
    } else {
      const [dirSnap, mkVisSnap] = await Promise.all([
        getDocs(query(collection(db, 'students'), where('directoryVisible', '==', true), limit(200))),
        getDocs(query(collection(db, 'marks'), where('isVisibleInPortal', '==', true), limit(200))),
      ]);

      directory = dedupeById(dirSnap.docs.map((d) => mapStudentPublic(d.data())));
      consentedMarks = dedupeById(mkVisSnap.docs.map((d) => mapMarks(d.data())));
    }

    const semesters = semSnap.empty
      ? STATIC_PUBLIC_BOOTSTRAP.semesters
      : semSnap.docs.map((d) => mapSemester(d.data())).sort((a, b) => a.number - b.number);
    const subjects = subSnap.empty
      ? STATIC_PUBLIC_BOOTSTRAP.subjects
      : subSnap.docs.map((d) => mapSubject(d.data()));
    const assignments = sortByDateDesc(
      assignmentsSnap.docs.map((d) => mapAssignment(d.data())),
      (a) => a.createdAt,
    );
    const assignmentSubmissions: AssignmentSubmission[] = [];
    const presentations = sortByDateDesc(
      presentationsSnap.docs
        .map((d) => mapPresentation(d.data()))
        .filter((p) => !isDateExpired(p.scheduledDate)),
      (p) => p.createdAt,
    );
    const materials = sortByDateDesc(
      materialsSnap.docs.map((d) => mapMaterial(d.data())),
      (m) => m.uploadedAt,
    );
    const classNotices = sortByDateDesc(
      classNoticesSnap.docs.map((d) => mapNotice(d.data())),
      (n) => n.publishedAt,
    );

    return {
      privacy,
      semesters,
      subjects,
      directory: directory.sort((a, b) => compareRollNumbers(a.rollNumber, b.rollNumber)),
      overview: {
        totalEnrolledStudents:
          typeof portalData?.totalEnrolledStudents === 'number'
            ? portalData.totalEnrolledStudents
            : directory.length,
        activeSemesterCount: semesters.filter((s) => s.status === 'active').length,
        averageAttendancePercent: null,
        averageMarksPercent: null,
        totalMaterials:
          typeof portalData?.totalMaterials === 'number'
            ? portalData.totalMaterials
            : materials.length,
        totalAssignments: assignments.length,
      },
      consentedAttendance,
      consentedMarks,
      attendanceSheet,
      assignments,
      assignmentSubmissions,
      presentations,
      materials,
      classNotices,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portal_dashboard');
  }
}

export async function downloadStudyMaterial(material: StudyMaterial): Promise<void> {
  if (material.storageType === 'external_url' && material.externalUrl) {
    const safeUrl = material.externalUrl.trim();
    if (!safeUrl.startsWith('https://') && !safeUrl.startsWith('http://')) {
      throw new Error('Invalid material link URL.');
    }
    const link = document.createElement('a');
    link.href = safeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }

  try {
    const snap = await getDoc(doc(db, 'material_files', material.id));
    if (!snap.exists()) {
      throw new Error('File data not found.');
    }
    const dataUrl = String(snap.data().dataUrl || '');
    if (!dataUrl.startsWith('data:')) {
      throw new Error('Stored file format is invalid.');
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = material.fileName || 'study-material.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `material_files/${material.id}`);
  }
}

// --- Admin Dashboard Loader ---
export async function loadAdminDashboard(): Promise<AdminDashboardPayload> {
  try {
    await ensureInitialDataForAdmin();

    const [
      siteSnap,
      portalSnap,
      attendanceConfigSnap,
      semSnap,
      subSnap,
      stSnap,
      stPrivSnap,
      attSnap,
      mkSnap,
      assSnap,
      assSubSnap,
      presSnap,
      matSnap,
      notSnap,
      logSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'config', 'site')),
      getDoc(doc(db, 'config', 'portal')),
      getDoc(doc(db, 'config', 'attendance')),
      getDocs(query(collection(db, 'semesters'), limit(20))),
      getDocs(query(collection(db, 'subjects'), limit(100))),
      getDocs(query(collection(db, 'students'), limit(300))),
      getDocs(query(collection(db, 'students_private'), limit(300))),
      getDocs(query(collection(db, 'attendance'), limit(300))),
      getDocs(query(collection(db, 'marks'), limit(500))),
      getDocs(query(collection(db, 'assignments'), limit(200))),
      getDocs(query(collection(db, 'assignment_submissions'), limit(300))),
      getDocs(query(collection(db, 'presentations'), limit(200))),
      getDocs(query(collection(db, 'materials'), limit(200))),
      getDocs(query(collection(db, 'notices'), limit(200))),
      getDocs(query(collection(db, 'audit_logs'), limit(100))),
    ]);

    const attendanceSheet = mapAttendanceSheet(
      attendanceConfigSnap.exists() ? attendanceConfigSnap.data() : null,
    );

    const privMap = new Map<string, { email: string; phone: string; createdAt: string }>();
    for (const d of stPrivSnap.docs) {
      const p = d.data();
      privMap.set(d.id, {
        email: String(p.email || ''),
        phone: String(p.phone || ''),
        createdAt: toIsoString(p.createdAt),
      });
    }

    // Ensure any previously hidden student/attendance/marks records become visible inside the logged-in portal
    const visibilityBatch = writeBatch(db);
    let visibilityUpdates = 0;
    for (const d of stSnap.docs) {
      const s = d.data();
      if (s.directoryVisible !== true || s.consentDirectory !== true || s.consentAcademicDisplay !== true) {
        visibilityBatch.update(d.ref, {
          consentDirectory: true,
          consentAcademicDisplay: true,
          directoryVisible: true,
          updatedAt: serverTimestamp(),
        });
        visibilityUpdates += 1;
      }
    }
    for (const d of attSnap.docs) {
      if (d.data().isVisibleInPortal !== true) {
        visibilityBatch.update(d.ref, {
          isVisibleInPortal: true,
          updatedAt: serverTimestamp(),
        });
        visibilityUpdates += 1;
      }
    }
    for (const d of mkSnap.docs) {
      if (d.data().isVisibleInPortal !== true) {
        visibilityBatch.update(d.ref, {
          isVisibleInPortal: true,
          updatedAt: serverTimestamp(),
        });
        visibilityUpdates += 1;
      }
    }
    if (visibilityUpdates > 0) {
      await visibilityBatch.commit();
    }

    const students: StudentAdminRecord[] = stSnap.docs
      .map((d) => {
        const s = d.data();
        const priv = privMap.get(d.id);
        return {
          ...mapStudentPublic({
            ...s,
            consentDirectory: true,
            consentAcademicDisplay: true,
          }),
          email: priv?.email || '',
          phone: priv?.phone || '',
          createdAt: toIsoString(s.createdAt),
        };
      })
      .sort((a, b) => compareRollNumbers(a.rollNumber, b.rollNumber));

    const privacy: PortalPrivacySettings = {
      directoryMode: 'names_only',
      recordsMode: 'pin_or_consent',
    };

    // Automatically delete expired presentations after their scheduled date (assignments stay until manually deleted)
    const activePresentationDocs = [];
    let cleanupBatch = writeBatch(db);
    let cleanupCount = 0;
    const flushCleanupBatch = async () => {
      if (cleanupCount > 0) {
        await cleanupBatch.commit();
        cleanupBatch = writeBatch(db);
        cleanupCount = 0;
      }
    };

    for (const d of presSnap.docs) {
      const p = d.data();
      if (isDateExpired(String(p.scheduledDate || ''))) {
        cleanupBatch.delete(d.ref);
        cleanupCount += 1;
        if (cleanupCount >= 400) await flushCleanupBatch();
      } else {
        activePresentationDocs.push(p);
      }
    }
    await flushCleanupBatch();

    return {
      siteContent: siteSnap.exists()
        ? mapSiteConfig(siteSnap.data())
        : STATIC_PUBLIC_BOOTSTRAP.siteContent,
      privacy,
      studentCodeConfigured: true,
      semesters: semSnap.docs.map((d) => mapSemester(d.data())).sort((a, b) => a.number - b.number),
      subjects: subSnap.docs.map((d) => mapSubject(d.data())),
      students,
      attendance: attSnap.docs.map((d) => mapAttendance(d.data())),
      attendanceSheet,
      marks: mkSnap.docs.map((d) => mapMarks(d.data())),
      assignments: sortByDateDesc(
        assSnap.docs.map((d) => mapAssignment(d.data())),
        (a) => a.createdAt,
      ),
      assignmentSubmissions: sortByDateDesc(
        assSubSnap.docs.map((d) => mapAssignmentSubmission(d.data())),
        (s) => s.createdAt,
      ),
      presentations: sortByDateDesc(
        activePresentationDocs.map((p) => mapPresentation(p)),
        (p) => p.createdAt,
      ),
      materials: sortByDateDesc(
        matSnap.docs.map((d) => mapMaterial(d.data())),
        (m) => m.uploadedAt,
      ),
      notices: sortByDateDesc(
        notSnap.docs.map((d) => mapNotice(d.data())),
        (n) => n.publishedAt,
      ),
      auditLogs: sortByDateDesc(
        logSnap.docs.map((d) => mapAuditLog(d.data())),
        (l) => l.timestamp,
      ),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_dashboard');
  }
}

// --- Admin Mutations ---
export async function updatePrivacySettings(
  actor: AuthSessionUser,
  directoryMode: PortalPrivacySettings['directoryMode'],
  recordsMode: PortalPrivacySettings['recordsMode'],
): Promise<void> {
  const path = 'config/portal';
  try {
    const portalRef = doc(db, 'config', 'portal');
    const portalSnap = await getDoc(portalRef);
    const prev = portalSnap.exists() ? portalSnap.data() : {};

    await setDoc(portalRef, {
      directoryMode,
      recordsMode,
      totalEnrolledStudents: clampNum(prev.totalEnrolledStudents, 0, 100000),
      totalMaterials: clampNum(prev.totalMaterials, 0, 100000),
      studentSessionVersion: parseSessionVersion(prev),
      updatedAt: serverTimestamp(),
    });

    // Propagate visibility flags to students, attendance, and marks for rule-enforced queries
    const [stSnap, attSnap, mkSnap] = await Promise.all([
      getDocs(query(collection(db, 'students'), limit(400))),
      getDocs(query(collection(db, 'attendance'), limit(400))),
      getDocs(query(collection(db, 'marks'), limit(400))),
    ]);

    let batch = writeBatch(db);
    let opCount = 0;
    const flushBatch = async () => {
      if (opCount > 0) {
        await batch.commit();
        batch = writeBatch(db);
        opCount = 0;
      }
    };

    for (const d of stSnap.docs) {
      batch.update(d.ref, {
        consentDirectory: true,
        consentAcademicDisplay: true,
        directoryVisible: computeDirectoryVisible(),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      if (opCount >= 400) await flushBatch();
    }
    for (const d of attSnap.docs) {
      batch.update(d.ref, {
        isVisibleInPortal: computeRecordVisible(),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      if (opCount >= 400) await flushBatch();
    }
    for (const d of mkSnap.docs) {
      batch.update(d.ref, {
        isVisibleInPortal: computeRecordVisible(),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      if (opCount >= 400) await flushBatch();
    }
    await flushBatch();
    await writeAuditLog(
      actor,
      'UPDATE_PRIVACY',
      'privacy',
      'Portal-wide shared access enabled',
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveStudentRecord(
  actor: AuthSessionUser,
  input: {
    id?: string | null;
    rollNumber: string;
    fullName: string;
    semesterNumber: number;
    section: string;
  },
): Promise<void> {
  const isEdit = Boolean(input.id);
  const id = input.id || makeId('st');

  try {
    const stRef = doc(db, 'students', id);

    if (isEdit) {
      await updateDoc(stRef, {
        rollNumber: clampStr(input.rollNumber, 40),
        fullName: clampStr(input.fullName, 120),
        semesterNumber: clampNum(input.semesterNumber, 1, 8),
        section: clampStr(input.section, 16) || 'A',
        consentDirectory: true,
        consentAcademicDisplay: true,
        directoryVisible: true,
        studentEmail: '',
        updatedAt: serverTimestamp(),
      });

      const attRef = doc(db, 'attendance', id);
      const attSnap = await getDoc(attRef);
      if (attSnap.exists()) {
        await updateDoc(attRef, {
          semesterNumber: clampNum(input.semesterNumber, 1, 8),
          isVisibleInPortal: true,
          studentEmail: '',
          updatedAt: serverTimestamp(),
        });
      }
      const mkSnap = await getDocs(
        query(collection(db, 'marks'), where('studentId', '==', id), limit(50)),
      );
      for (const mDoc of mkSnap.docs) {
        await updateDoc(mDoc.ref, {
          semesterNumber: clampNum(input.semesterNumber, 1, 8),
          isVisibleInPortal: true,
          studentEmail: '',
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(stRef, {
        id,
        rollNumber: clampStr(input.rollNumber, 40),
        fullName: clampStr(input.fullName, 120),
        semesterNumber: clampNum(input.semesterNumber, 1, 8),
        section: clampStr(input.section, 16) || 'A',
        consentDirectory: true,
        consentAcademicDisplay: true,
        directoryVisible: true,
        studentEmail: '',
        hasPin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await syncPortalCounters();
    }

    await writeAuditLog(
      actor,
      isEdit ? 'UPDATE_STUDENT' : 'CREATE_STUDENT',
      'student',
      `${clampStr(input.rollNumber, 40)} — ${clampStr(input.fullName, 120)}`,
    );
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, `students/${id}`);
  }
}

export async function bulkImportStudents(
  actor: AuthSessionUser,
  rows: Array<{ rollNumber: string; fullName: string }>,
  semesterNumber: number,
  section: string,
): Promise<{ added: number; skipped: number }> {
  const safeSem = clampNum(semesterNumber, 1, 8);
  const safeSection = clampStr(section, 16) || 'A';

  try {
    const existingSnap = await getDocs(query(collection(db, 'students'), limit(1000)));
    const existingRolls = new Set<string>();
    for (const d of existingSnap.docs) {
      const r = String(d.data().rollNumber || '').trim().toLowerCase();
      if (r) existingRolls.add(r);
    }

    const seenInBatch = new Set<string>();
    const toCreate: Array<{ rollNumber: string; fullName: string }> = [];
    let skipped = 0;

    for (const raw of rows) {
      const rollNumber = clampStr(raw.rollNumber, 40);
      const fullName = clampStr(raw.fullName, 120);
      if (!rollNumber || !fullName) continue;
      const key = rollNumber.toLowerCase();
      if (existingRolls.has(key) || seenInBatch.has(key)) {
        skipped += 1;
        continue;
      }
      seenInBatch.add(key);
      toCreate.push({ rollNumber, fullName });
    }

    if (toCreate.length === 0) {
      return { added: 0, skipped };
    }

    let batch = writeBatch(db);
    let opCount = 0;
    const flushBatch = async () => {
      if (opCount > 0) {
        await batch.commit();
        batch = writeBatch(db);
        opCount = 0;
      }
    };

    for (const item of toCreate) {
      const id = makeId('st');
      batch.set(doc(db, 'students', id), {
        id,
        rollNumber: item.rollNumber,
        fullName: item.fullName,
        semesterNumber: safeSem,
        section: safeSection,
        consentDirectory: true,
        consentAcademicDisplay: true,
        directoryVisible: true,
        studentEmail: '',
        hasPin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      if (opCount >= 400) await flushBatch();
    }
    await flushBatch();
    await syncPortalCounters({
      totalEnrolledStudents: existingSnap.size + toCreate.length,
    });
    await writeAuditLog(
      actor,
      'BULK_IMPORT_STUDENTS',
      'student',
      `Imported ${toCreate.length} students (Sem 0${safeSem}, Sec ${safeSection})${skipped ? `, skipped ${skipped}` : ''}`,
    );

    return { added: toCreate.length, skipped };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'students');
  }
}

export async function deleteStudentRecord(
  actor: AuthSessionUser,
  studentId: string,
  label: string,
): Promise<void> {
  try {
    const mkSnap = await getDocs(
      query(collection(db, 'marks'), where('studentId', '==', studentId), limit(100)),
    );
    const batch = writeBatch(db);
    for (const m of mkSnap.docs) batch.delete(m.ref);
    batch.delete(doc(db, 'attendance', studentId));
    batch.delete(doc(db, 'students_private', studentId));
    batch.delete(doc(db, 'students', studentId));
    await batch.commit();
    await syncPortalCounters();
    await writeAuditLog(actor, 'DELETE_STUDENT', 'student', label);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
  }
}

export async function saveSubjectRecord(
  actor: AuthSessionUser,
  input: {
    id?: string | null;
    semesterNumber: number;
    code: string;
    name: string;
    creditHours: number;
    instructorName: string;
    description: string;
  },
): Promise<void> {
  const isEdit = Boolean(input.id);
  const id = input.id || makeId('sub');
  try {
    await setDoc(doc(db, 'subjects', id), {
      id,
      semesterNumber: clampNum(input.semesterNumber, 1, 8),
      code: clampStr(input.code, 40),
      name: clampStr(input.name, 200),
      creditHours: clampNum(input.creditHours, 1, 6),
      instructorName: clampStr(input.instructorName, 120),
      description: clampStr(input.description, 1000),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      isEdit ? 'UPDATE_SUBJECT' : 'CREATE_SUBJECT',
      'subject',
      `${clampStr(input.code, 40)} — ${clampStr(input.name, 200)}`,
    );
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, `subjects/${id}`);
  }
}

export async function deleteSubjectRecord(actor: AuthSessionUser, subjectId: string, label: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'subjects', subjectId));
    await writeAuditLog(actor, 'DELETE_SUBJECT', 'subject', label);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export async function saveAttendanceSheetConfig(
  actor: AuthSessionUser,
  input: { sheetUrl: string; title: string },
): Promise<void> {
  const sheetUrl = clampStr(input.sheetUrl, 1000);
  if (sheetUrl && !/^https?:\/\//i.test(sheetUrl)) {
    throw new Error('Please enter a valid link starting with https:// or http://');
  }
  const title = clampStr(input.title, 160) || 'BSCS Attendance Sheet';
  try {
    await setDoc(doc(db, 'config', 'attendance'), {
      sheetUrl,
      title,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      sheetUrl ? 'UPDATE_ATTENDANCE_LINK' : 'CLEAR_ATTENDANCE_LINK',
      'attendance',
      sheetUrl ? `${title}` : 'Attendance sheet link removed',
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/attendance');
  }
}

export async function saveAttendanceRecord(
  actor: AuthSessionUser,
  student: StudentAdminRecord,
  totalClasses: number,
  presentClasses: number,
): Promise<void> {
  const total = Math.round(clampNum(totalClasses, 0, 10000));
  const present = Math.round(clampNum(presentClasses, 0, total));
  const absent = total - present;
  const ref = doc(db, 'attendance', student.id);

  try {
    await setDoc(ref, {
      id: student.id,
      studentId: student.id,
      semesterNumber: clampNum(student.semesterNumber, 1, 8),
      totalClasses: total,
      presentClasses: present,
      absentClasses: absent,
      isVisibleInPortal: true,
      studentEmail: '',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'SAVE_ATTENDANCE',
      'attendance',
      `${student.rollNumber}: ${present}/${total}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance/${student.id}`);
  }
}

export async function deleteAttendanceRecord(actor: AuthSessionUser, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'attendance', id));
    await writeAuditLog(actor, 'DELETE_ATTENDANCE', 'attendance', id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `attendance/${id}`);
  }
}

export async function saveMarksRecord(
  actor: AuthSessionUser,
  student: StudentAdminRecord,
  subjectId: string,
  scores: {
    midtermObtained: number;
    midtermMax: number;
    finalObtained: number;
    finalMax: number;
    assignmentsObtained: number;
    assignmentsMax: number;
    presentationsObtained: number;
    presentationsMax: number;
    quizzesObtained: number;
    quizzesMax: number;
  },
): Promise<void> {
  const id = `${student.id}_${subjectId}`.replace(/[^a-zA-Z0-9_\-]/g, '_');

  const midMax = clampNum(scores.midtermMax, 0, 500);
  const finMax = clampNum(scores.finalMax, 0, 500);
  const assMax = clampNum(scores.assignmentsMax, 0, 500);
  const presMax = clampNum(scores.presentationsMax, 0, 500);
  const quizMax = clampNum(scores.quizzesMax, 0, 500);

  try {
    await setDoc(doc(db, 'marks', id), {
      id,
      studentId: student.id,
      subjectId,
      semesterNumber: clampNum(student.semesterNumber, 1, 8),
      midtermMax: midMax,
      midtermObtained: clampNum(scores.midtermObtained, 0, midMax),
      finalMax: finMax,
      finalObtained: clampNum(scores.finalObtained, 0, finMax),
      assignmentsMax: assMax,
      assignmentsObtained: clampNum(scores.assignmentsObtained, 0, assMax),
      presentationsMax: presMax,
      presentationsObtained: clampNum(scores.presentationsObtained, 0, presMax),
      quizzesMax: quizMax,
      quizzesObtained: clampNum(scores.quizzesObtained, 0, quizMax),
      isVisibleInPortal: true,
      studentEmail: '',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'SAVE_MARKS', 'marks', `${student.rollNumber} (${subjectId})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marks/${id}`);
  }
}

export async function deleteMarksRecord(actor: AuthSessionUser, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'marks', id));
    await writeAuditLog(actor, 'DELETE_MARKS', 'marks', id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `marks/${id}`);
  }
}

export async function createAssignmentRecord(
  actor: AuthSessionUser,
  subject: Subject,
  input: {
    title: string;
    dueDate: string;
    totalMarks: number;
    description: string;
    submissionMode: AssignmentSubmissionMode;
  },
): Promise<void> {
  const id = makeId('ass');
  const submissionMode: AssignmentSubmissionMode =
    input.submissionMode === 'manual' ? 'manual' : 'online';
  try {
    await setDoc(doc(db, 'assignments', id), {
      id,
      semesterNumber: subject.semesterNumber,
      subjectId: subject.id,
      title: clampStr(input.title, 200),
      description: clampStr(input.description, 2000),
      dueDate: clampStr(input.dueDate, 32),
      totalMarks: clampNum(input.totalMarks, 0, 500),
      submissionMode,
      audience: 'bscs_portal',
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'CREATE_ASSIGNMENT',
      'assignment',
      `${clampStr(input.title, 180)} (${submissionMode})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assignments/${id}`);
  }
}

export async function deleteAssignmentRecord(actor: AuthSessionUser, id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'assignments', id));
    await writeAuditLog(actor, 'DELETE_ASSIGNMENT', 'assignment', title);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assignments/${id}`);
  }
}

export async function submitStudentAssignment(input: {
  rollNumber: string;
  studentName: string;
  subject: AssignmentSubmissionSubject;
  driveLink: string;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Please sign in to submit an assignment.');
  }
  const rollNumber = clampStr(input.rollNumber, 40);
  const studentName = clampStr(input.studentName, 120);
  const subject: AssignmentSubmissionSubject = input.subject === 'ICT' ? 'ICT' : 'PF';
  const driveLink = clampStr(input.driveLink, 1000);

  if (!rollNumber || !studentName) {
    throw new Error('Please enter both your Roll No. and Name.');
  }
  if (!driveLink || !/^https?:\/\//i.test(driveLink)) {
    throw new Error('Please enter a valid Google Drive link starting with https://');
  }

  const id = makeId('subm');
  try {
    await setDoc(doc(db, 'assignment_submissions', id), {
      id,
      rollNumber,
      studentName,
      subject,
      driveLink,
      submittedByUid: fbUser.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assignment_submissions/${id}`);
  }
}

export async function deleteAssignmentSubmission(
  actor: AuthSessionUser,
  id: string,
  label: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'assignment_submissions', id));
    await writeAuditLog(actor, 'DELETE_ASSIGNMENT_SUBMISSION', 'assignment_submission', label);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assignment_submissions/${id}`);
  }
}

export async function createPresentationRecord(
  actor: AuthSessionUser,
  subject: Subject,
  input: {
    topic: string;
    presenterOrGroup: string;
    scheduledDate: string;
    maxMarks: number;
    notes: string;
  },
): Promise<void> {
  const id = makeId('pres');
  try {
    await setDoc(doc(db, 'presentations', id), {
      id,
      semesterNumber: subject.semesterNumber,
      subjectId: subject.id,
      topic: clampStr(input.topic, 200),
      presenterOrGroup: clampStr(input.presenterOrGroup, 200),
      scheduledDate: clampStr(input.scheduledDate, 32),
      notes: clampStr(input.notes, 1500),
      maxMarks: clampNum(input.maxMarks, 0, 500),
      audience: 'bscs_portal',
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'CREATE_PRESENTATION', 'presentation', clampStr(input.topic, 200));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `presentations/${id}`);
  }
}

export async function deletePresentationRecord(actor: AuthSessionUser, id: string, topic: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'presentations', id));
    await writeAuditLog(actor, 'DELETE_PRESENTATION', 'presentation', topic);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `presentations/${id}`);
  }
}

export async function createMaterialRecord(
  actor: AuthSessionUser,
  subject: Subject,
  input: {
    title: string;
    description: string;
    file?: File | null;
    dataUrl?: string;
    externalUrl?: string;
  },
): Promise<void> {
  const id = makeId('mat');
  const trimmedUrl = clampStr(input.externalUrl, 800);

  if (trimmedUrl) {
    if (!trimmedUrl.startsWith('https://') && !trimmedUrl.startsWith('http://')) {
      throw new Error('External PDF link must start with https:// or http://');
    }
    try {
      await setDoc(doc(db, 'materials', id), {
        id,
        semesterNumber: subject.semesterNumber,
        subjectId: subject.id,
        title: clampStr(input.title, 200),
        description: clampStr(input.description, 1000),
        fileName: `${clampStr(input.title, 120) || 'material'}.pdf`,
        fileSizeBytes: 0,
        externalUrl: trimmedUrl,
        storageType: 'external_url',
        uploadedByName: clampStr(actor.name, 120) || 'Faculty',
        audience: 'bscs_portal',
        uploadedAt: serverTimestamp(),
      });
      await syncPortalCounters();
      await writeAuditLog(actor, 'UPLOAD_MATERIAL', 'material', clampStr(input.title, 200));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `materials/${id}`);
    }
    return;
  }

  if (!input.file || !input.dataUrl) {
    throw new Error('Please choose a small PDF file (under 650 KB) or paste a Google Drive link.');
  }
  if (input.file.size > MAX_INLINE_PDF_BYTES) {
    throw new Error(
      'This PDF is over 650 KB. On the free Spark plan, upload large PDFs to Google Drive and paste the share link instead.',
    );
  }

  try {
    await setDoc(doc(db, 'materials', id), {
      id,
      semesterNumber: subject.semesterNumber,
      subjectId: subject.id,
      title: clampStr(input.title, 200),
      description: clampStr(input.description, 1000),
      fileName: clampStr(input.file.name, 200) || 'document.pdf',
      fileSizeBytes: input.file.size,
      externalUrl: '',
      storageType: 'inline_firestore',
      uploadedByName: clampStr(actor.name, 120) || 'Faculty',
      audience: 'bscs_portal',
      uploadedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'material_files', id), {
      materialId: id,
      fileName: clampStr(input.file.name, 200) || 'document.pdf',
      dataUrl: input.dataUrl,
      audience: 'bscs_portal',
      uploadedAt: serverTimestamp(),
    });
    await syncPortalCounters();
    await writeAuditLog(actor, 'UPLOAD_MATERIAL', 'material', clampStr(input.title, 200));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `materials/${id}`);
  }
}

export async function deleteMaterialRecord(actor: AuthSessionUser, mat: StudyMaterial): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'materials', mat.id));
    if (mat.storageType !== 'external_url') {
      batch.delete(doc(db, 'material_files', mat.id));
    }
    await batch.commit();
    await syncPortalCounters();
    await writeAuditLog(actor, 'DELETE_MATERIAL', 'material', mat.title);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `materials/${mat.id}`);
  }
}

export async function createNoticeRecord(
  actor: AuthSessionUser,
  input: {
    title: string;
    category: NoticeCategory;
    audience: 'public' | 'bscs_portal';
    body: string;
    isPinned: boolean;
  },
): Promise<void> {
  const id = makeId('notice');
  try {
    await setDoc(doc(db, 'notices', id), {
      id,
      title: clampStr(input.title, 200),
      body: clampStr(input.body, 4000),
      category: input.category,
      audience: input.audience,
      authorName: clampStr(actor.name, 120) || 'Administration',
      isPinned: Boolean(input.isPinned),
      publishedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'PUBLISH_NOTICE', 'notice', clampStr(input.title, 200));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notices/${id}`);
  }
}

export async function deleteNoticeRecord(actor: AuthSessionUser, id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notices', id));
    await writeAuditLog(actor, 'DELETE_NOTICE', 'notice', title);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notices/${id}`);
  }
}

export async function updateSemesterStatus(
  actor: AuthSessionUser,
  sem: SemesterInfo,
  nextStatus: 'active' | 'coming_soon',
): Promise<void> {
  const id = `sem-${sem.number}`;
  try {
    await updateDoc(doc(db, 'semesters', id), {
      title: clampStr(sem.title, 200),
      status: nextStatus,
      academicSession: clampStr(sem.academicSession, 120),
      description: clampStr(sem.description, 1000),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'UPDATE_SEMESTER', 'semester', `Sem 0${sem.number} -> ${nextStatus}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `semesters/${id}`);
  }
}

export async function saveSiteContentRecord(
  actor: AuthSessionUser,
  content: PublicSiteContent,
): Promise<void> {
  try {
    await setDoc(doc(db, 'config', 'site'), buildSiteConfigDoc(content));
    await writeAuditLog(actor, 'UPDATE_SITE_CONTENT', 'site_content', 'Updated college profile content');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/site');
  }
}

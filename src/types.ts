export type UserRole = 'student' | 'admin';

export interface AuthSessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthStatusResponse {
  hasAdmin: boolean;
  adminEnvConfigured: boolean;
  studentCodeConfigured: boolean;
  authenticated: boolean;
  user: AuthSessionUser | null;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: 'Campus' | 'Laboratories' | 'Classrooms' | 'Library' | 'Events';
  caption: string;
  imageUrl: string;
  verified: boolean;
}

export interface AdmissionsContent {
  procedure: string;
  eligibility: string;
  requiredDocuments: string;
  applicationInfo: string;
  schedule: string;
  feeStructure: string;
  importantNotices: string;
  verified: boolean;
}

export interface RulesContent {
  attendance: string;
  discipline: string;
  examinations: string;
  assignments: string;
  academicConduct: string;
  generalRegulations: string;
  verified: boolean;
}

export interface PublicSiteContent {
  collegeName: string;
  shortName: string;
  affiliation: string;
  address: string;
  telephone: string;
  telephoneVerified: boolean;
  email: string;
  officeHours: string;
  welcomeHeading: string;
  welcomeSummary: string;
  collegeIntro: string;
  collegeHistory: string;
  mission: string;
  vision: string;
  uogAffiliationDetails: string;
  principalName: string;
  principalDesignation: string;
  principalMessage: string;
  principalPhotoUrl: string;
  principalVerified: boolean;
  emblemImageUrl: string;
  admissions: AdmissionsContent;
  rules: RulesContent;
  gallery: GalleryItem[];
}

export interface SemesterInfo {
  number: number;
  title: string;
  status: 'active' | 'coming_soon';
  academicSession: string;
  description: string;
}

export interface Subject {
  id: string;
  semesterNumber: number;
  code: string;
  name: string;
  creditHours: number;
  instructorName: string;
  description: string;
}

export interface StudentPublicProfile {
  id: string;
  rollNumber: string;
  fullName: string;
  semesterNumber: number;
  section: string;
  consentDirectory: boolean;
  consentAcademicDisplay: boolean;
  hasPin: boolean;
}

export interface StudentAdminRecord extends StudentPublicProfile {
  email: string;
  phone: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  subjectId?: string;
  semesterNumber: number;
  totalClasses: number;
  presentClasses: number;
  absentClasses: number;
  updatedAt: string;
}

export interface AttendanceSheetConfig {
  sheetUrl: string;
  title: string;
  updatedAt: string;
}

export interface MarksRecord {
  id: string;
  studentId: string;
  subjectId: string;
  semesterNumber: number;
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
  updatedAt: string;
}

export type AssignmentSubmissionMode = 'online' | 'manual';

export interface AssignmentItem {
  id: string;
  semesterNumber: number;
  subjectId: string;
  title: string;
  description: string;
  dueDate: string;
  totalMarks: number;
  submissionMode: AssignmentSubmissionMode;
  createdAt: string;
}

export type AssignmentSubmissionSubject = 'PF' | 'ICT';

export interface AssignmentSubmission {
  id: string;
  rollNumber: string;
  studentName: string;
  subject: AssignmentSubmissionSubject;
  driveLink: string;
  createdAt: string;
}

export interface PresentationItem {
  id: string;
  semesterNumber: number;
  subjectId: string;
  topic: string;
  presenterOrGroup: string;
  scheduledDate: string;
  notes: string;
  maxMarks: number;
  createdAt: string;
}

export interface StudyMaterial {
  id: string;
  semesterNumber: number;
  subjectId: string;
  title: string;
  description: string;
  fileName: string;
  fileSizeBytes: number;
  externalUrl?: string;
  storageType?: 'inline_firestore' | 'external_url';
  uploadedByName: string;
  uploadedAt: string;
}

export type NoticeCategory =
  | 'College'
  | 'UOG'
  | 'Examination'
  | 'Holiday'
  | 'Academic'
  | 'BSCS Class';

export interface NoticeItem {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  audience: 'public' | 'bscs_portal';
  publishedAt: string;
  authorName: string;
  isPinned: boolean;
}

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'teacher';
  createdAt: string;
}

export interface PortalPrivacySettings {
  directoryMode: 'consented_only' | 'names_only' | 'hidden';
  recordsMode: 'pin_or_consent' | 'pin_required' | 'overview_only';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  targetSummary: string;
}

export interface PublicBootstrapPayload {
  siteContent: PublicSiteContent;
  semesters: SemesterInfo[];
  subjects: Subject[];
  publicNotices: NoticeItem[];
}

export interface StudentPortalDashboardPayload {
  privacy: PortalPrivacySettings;
  semesters: SemesterInfo[];
  subjects: Subject[];
  directory: StudentPublicProfile[];
  overview: {
    totalEnrolledStudents: number;
    activeSemesterCount: number;
    averageAttendancePercent: number | null;
    averageMarksPercent: number | null;
    totalMaterials: number;
    totalAssignments: number;
  };
  consentedAttendance: AttendanceRecord[];
  consentedMarks: MarksRecord[];
  attendanceSheet: AttendanceSheetConfig;
  assignments: AssignmentItem[];
  assignmentSubmissions: AssignmentSubmission[];
  presentations: PresentationItem[];
  materials: StudyMaterial[];
  classNotices: NoticeItem[];
}

export interface AdminDashboardPayload {
  siteContent: PublicSiteContent;
  privacy: PortalPrivacySettings;
  studentCodeConfigured: boolean;
  semesters: SemesterInfo[];
  subjects: Subject[];
  students: StudentAdminRecord[];
  attendance: AttendanceRecord[];
  attendanceSheet: AttendanceSheetConfig;
  marks: MarksRecord[];
  assignments: AssignmentItem[];
  assignmentSubmissions: AssignmentSubmission[];
  presentations: PresentationItem[];
  materials: StudyMaterial[];
  notices: NoticeItem[];
  auditLogs: AuditLogEntry[];
}

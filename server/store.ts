import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AssignmentItem,
  AttendanceRecord,
  AuditLogEntry,
  MarksRecord,
  NoticeItem,
  PortalPrivacySettings,
  PresentationItem,
  PublicSiteContent,
  SemesterInfo,
  StaffAccount,
  StudentAdminRecord,
  StudyMaterial,
  Subject,
  UserRole,
} from '../src/types.ts';

export interface StoredStaffUser extends StaffAccount {
  passwordHash: string;
}

export interface StoredStudentRecord extends StudentAdminRecord {
  pinHash: string;
}

export interface StoredStudyMaterial extends StudyMaterial {
  storedFileName: string;
}

export interface PortalDatabase {
  studentAccessCodeHash: string;
  privacy: PortalPrivacySettings;
  siteContent: PublicSiteContent;
  semesters: SemesterInfo[];
  subjects: Subject[];
  students: StoredStudentRecord[];
  attendance: AttendanceRecord[];
  marks: MarksRecord[];
  assignments: AssignmentItem[];
  presentations: PresentationItem[];
  materials: StoredStudyMaterial[];
  notices: NoticeItem[];
  staff: StoredStaffUser[];
  auditLogs: AuditLogEntry[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'portal-db.json');

function createInitialDatabase(): PortalDatabase {
  const semesters: SemesterInfo[] = [
    {
      number: 1,
      title: 'Semester 01 — Foundation Computing & Sciences',
      status: 'active',
      academicSession: 'Active Cohort (Editable by Administration)',
      description:
        'Initial foundation semester introducing programming logic, computing fundamentals, mathematics, applied physics, and academic communication under the UOG BSCS scheme of studies.',
    },
    {
      number: 2,
      title: 'Semester 02 — Object-Oriented Programming & Discrete Foundations',
      status: 'coming_soon',
      academicSession: 'Upcoming Session',
      description: 'Curriculum module prepared for activation by the college administration.',
    },
    {
      number: 3,
      title: 'Semester 03 — Data Structures & Computer Organization',
      status: 'coming_soon',
      academicSession: 'Upcoming Session',
      description: 'Curriculum module prepared for activation by the college administration.',
    },
    {
      number: 4,
      title: 'Semester 04 — Algorithms, Databases & Operating Systems',
      status: 'coming_soon',
      academicSession: 'Upcoming Session',
      description: 'Curriculum module prepared for activation by the college administration.',
    },
    {
      number: 5,
      title: 'Semester 05 — Software Engineering & Networks',
      status: 'coming_soon',
      academicSession: 'Upcoming Session',
      description: 'Curriculum module prepared for activation by the college administration.',
    },
    {
      number: 6,
      title: 'Semester 06 — Web Engineering, AI & Compiler Foundations',
      status: 'coming_soon',
      academicSession: 'Upcoming Session',
      description: 'Curriculum module prepared for activation by the college administration.',
    },
    {
      number: 7,
      title: 'Semester 07 — Final Year Project I & Electives',
      status: 'coming_soon',
      academicSession: 'Upcoming Session',
      description: 'Curriculum module prepared for activation by the college administration.',
    },
    {
      number: 8,
      title: 'Semester 08 — Final Year Project II & Professional Practice',
      status: 'coming_soon',
      academicSession: 'Upcoming Session',
      description: 'Curriculum module prepared for activation by the college administration.',
    },
  ];

  const subjects: Subject[] = [
    {
      id: 'sub-cs101',
      semesterNumber: 1,
      code: 'CS-101 (Verify)',
      name: 'Programming Fundamentals',
      creditHours: 4,
      instructorName: 'To be assigned by Department',
      description:
        'Core procedural programming, control structures, functions, arrays, and introductory problem solving (confirm exact UOG course code in Admin Panel).',
    },
    {
      id: 'sub-cs102',
      semesterNumber: 1,
      code: 'CS-102 (Verify)',
      name: 'Applications of Information & Communication Technologies',
      creditHours: 3,
      instructorName: 'To be assigned by Department',
      description:
        'Computing systems overview, office productivity, internet literacy, and ethical use of digital tools.',
    },
    {
      id: 'sub-mt101',
      semesterNumber: 1,
      code: 'MATH-101 (Verify)',
      name: 'Calculus and Analytical Geometry',
      creditHours: 3,
      instructorName: 'To be assigned by Department',
      description:
        'Limits, continuity, derivatives, integration, and analytical geometry foundations for computer science.',
    },
    {
      id: 'sub-ph101',
      semesterNumber: 1,
      code: 'PHYS-101 (Verify)',
      name: 'Applied Physics',
      creditHours: 3,
      instructorName: 'To be assigned by Department',
      description:
        'Electricity, magnetism, semiconductor basics, and logic principles supporting digital hardware.',
    },
    {
      id: 'sub-en101',
      semesterNumber: 1,
      code: 'ENG-101 (Verify)',
      name: 'Functional English & Composition',
      creditHours: 3,
      instructorName: 'To be assigned by Department',
      description:
        'Academic reading, formal grammar, structured technical writing, and oral comprehension.',
    },
    {
      id: 'sub-is101',
      semesterNumber: 1,
      code: 'ISL-101 (Verify)',
      name: 'Islamic Studies / Ethics',
      creditHours: 2,
      instructorName: 'To be assigned by Department',
      description:
        'Compulsory general education course in accordance with Higher Education Commission & UOG policy.',
    },
  ];

  return {
    studentAccessCodeHash: '',
    privacy: {
      directoryMode: 'consented_only',
      recordsMode: 'pin_or_consent',
    },
    semesters,
    subjects,
    siteContent: {
      collegeName: 'Government Graduate College Ghakhar Mandi',
      shortName: 'GGC Ghakhar Mandi',
      affiliation: 'Affiliated with the University of Gujrat (UOG), Pakistan',
      address: 'Ghakhar Mandi, District Gujranwala, Punjab, Pakistan',
      telephone: '055-3885959',
      telephoneVerified: true,
      email: '[Placeholder — Official College Email Address]',
      officeHours: 'Monday to Saturday · 08:00 AM – 02:00 PM (Verify Office Schedule)',
      welcomeHeading: 'Welcome to Government Graduate College Ghakhar Mandi',
      welcomeSummary:
        'Serving students of Ghakhar Mandi and surrounding communities in District Gujranwala with disciplined public-sector higher education and affiliated undergraduate programs under the University of Gujrat.',
      collegeIntro:
        'Government Graduate College Ghakhar Mandi is a public higher-education institution dedicated to accessible, disciplined academic instruction in the sciences, humanities, and computing. Through its affiliated BS Computer Science program, the college equips students with foundational theoretical knowledge and laboratory practice aligned with University of Gujrat standards.',
      collegeHistory:
        '[Editable Placeholder] Established to broaden access to intermediate and graduate education in Ghakhar Mandi, District Gujranwala, the institution has grown into a recognized center for public-sector learning and university-affiliated BS degree programs. Exact founding year, historical milestones, and archival records can be updated directly by the college administration.',
      mission:
        'To provide affordable, merit-based, and character-building higher education that empowers students of Ghakhar Mandi and neighboring towns to succeed academically and professionally.',
      vision:
        'To nurture intellectually curious, ethically grounded, and technically capable graduates who contribute positively to Pakistan’s academic, civic, and technological progress.',
      uogAffiliationDetails:
        'The BS Computer Science (4-Year / 8-Semester) degree program operates in affiliation with the University of Gujrat (UOG), following UOG academic calendars, examination regulations, and approved credit-hour structures.',
      principalName: '[Principal Name — Awaiting Official Confirmation]',
      principalDesignation: 'Principal, Government Graduate College Ghakhar Mandi',
      principalMessage:
        '[Editable Placeholder] Dear Students and Parents, welcome to Government Graduate College Ghakhar Mandi. Our faculty remains committed to academic integrity, regular classroom attendance, and disciplined scholarship. Please replace this placeholder text and upload the official photograph through the Admin Panel once confirmed by the Principal’s Office.',
      principalPhotoUrl: '',
      principalVerified: false,
      emblemImageUrl: '',
      admissions: {
        procedure:
          '[Placeholder — Verify with Admission Office] Candidates apply through the college admission desk or designated Punjab Higher Education portal within the announced admission window, submit attested academic credentials, and appear on the published merit lists.',
        eligibility:
          '[Placeholder — Verify UOG Criteria] Minimum Intermediate (HSSC / FA / FSc / ICS / Equivalent) qualification meeting University of Gujrat and Punjab Higher Education Department merit requirements for BS Computer Science.',
        requiredDocuments:
          '[Placeholder — Confirm Checklist] Matriculation & Intermediate result cards/certificates, Character Certificate, Domicile, CNIC/B-Form copies, recent passport-size photographs, and Migration Certificate (where applicable).',
        applicationInfo:
          '[Placeholder] Prospectus and admission forms are issued from the College Admission Office during official admission dates. Confirm form submission counters and online portal steps before publishing.',
        schedule:
          '[Placeholder — Dates Not Yet Announced] Official admission opening date, merit list display dates, and fee submission deadlines will be published here once notified by the college and University of Gujrat.',
        feeStructure:
          '[Placeholder — Official Fee Dues Pending Verification] Government college semester dues, UOG registration/examination fees, and laboratory charges will be posted strictly upon official notification from the Principal’s Office.',
        importantNotices:
          'All admission dates, merit cutoffs, and fee challan deadlines displayed on this site are placeholders until officially verified by the Admission Committee.',
        verified: false,
      },
      rules: {
        attendance:
          '[Placeholder — Verify Official Requirement] Regular attendance in lectures and computer laboratory sessions is mandatory in accordance with University of Gujrat examination eligibility regulations.',
        discipline:
          '[Placeholder] Students must carry their valid college identity card on campus, observe respectful conduct toward faculty and peers, and maintain cleanliness in classrooms and laboratories.',
        examinations:
          '[Placeholder] All sessional assessments, midterm examinations, and final UOG examinations must be attempted honestly; use of unfair means is strictly prohibited under UOG and college rules.',
        assignments:
          '[Placeholder] Course assignments and lab tasks must be submitted on or before the deadline announced by the subject instructor. Plagiarized submissions will not be accepted.',
        academicConduct:
          '[Placeholder] Students are expected to uphold intellectual honesty, collaborate ethically on group presentations, and care for laboratory hardware and library books.',
        generalRegulations:
          '[Placeholder] Official college notifications regarding uniform/dress guidelines, mobile phone usage in classrooms, and leave applications should be confirmed with the Discipline Committee.',
        verified: false,
      },
      gallery: [
        {
          id: 'gal-campus-main',
          title: 'Main College Academic Building',
          category: 'Campus',
          caption: 'Illustrative campus facade view — replaceable with official college photographs in Admin Panel.',
          imageUrl: '/src/assets/images/college_building_hero_1796674878445.jpg',
          verified: false,
        },
        {
          id: 'gal-cs-lab',
          title: 'BSCS Computer Laboratory',
          category: 'Laboratories',
          caption: 'Dedicated workstation space for Programming Fundamentals and practical lab sessions.',
          imageUrl: '/src/assets/images/bscs_computer_lab_1796674878040.jpg',
          verified: false,
        },
        {
          id: 'gal-library',
          title: 'College Library & Reading Room',
          category: 'Library',
          caption: 'Quiet reading and textbook reference space for undergraduate and intermediate students.',
          imageUrl: '/src/assets/images/campus_library_hall_1796674878819.jpg',
          verified: false,
        },
        {
          id: 'gal-classroom',
          title: 'Lecture Hall',
          category: 'Classrooms',
          caption: 'Standard undergraduate lecture room for theory classes and student presentations.',
          imageUrl: '/src/assets/images/lecture_hall_campus_1796674879023.jpg',
          verified: false,
        },
      ],
    },
    students: [],
    attendance: [],
    marks: [],
    assignments: [],
    presentations: [],
    materials: [],
    notices: [
      {
        id: 'notice-welcome-placeholder',
        title: 'BSCS Portal & Academic Notice Board Initialized',
        body: 'This public Notice Board displays chronological updates for College Notifications, University of Gujrat (UOG) circulars, Examination dates, Holiday notices, and BSCS academic announcements. Authorized faculty and administrators can publish verified notices from the Admin Panel.',
        category: 'Academic',
        audience: 'public',
        publishedAt: new Date().toISOString(),
        authorName: 'System Setup (Editable Placeholder)',
        isPinned: true,
      },
    ],
    staff: [],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        actorName: 'System Initialization',
        actorEmail: 'system@local',
        actorRole: 'admin',
        action: 'INITIALIZE_PORTAL',
        entityType: 'System',
        targetSummary: 'Initialized 8-semester BSCS structure (Semester 01 active) and editable college placeholders.',
      },
    ],
  };
}

let dbCache: PortalDatabase | null = null;

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function getDb(): PortalDatabase {
  if (dbCache) return dbCache;
  ensureDirectories();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      dbCache = JSON.parse(raw) as PortalDatabase;
      return dbCache;
    } catch {
      // Fall back to fresh database if corrupted
    }
  }
  dbCache = createInitialDatabase();
  saveDb(dbCache);
  return dbCache;
}

export function saveDb(nextDb: PortalDatabase): void {
  ensureDirectories();
  dbCache = nextDb;
  const tempPath = `${DB_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(nextDb, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

export function appendAuditLog(
  db: PortalDatabase,
  actor: { name: string; email: string; role: UserRole },
  action: string,
  entityType: string,
  targetSummary: string,
): void {
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action,
    entityType,
    targetSummary: targetSummary.slice(0, 240),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

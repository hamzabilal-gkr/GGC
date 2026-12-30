import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  FileText,
  Lock,
  LogOut,
  Megaphone,
  Presentation,
  Search,
  Users,
} from 'lucide-react';
import { formatBytes, formatDate } from '../lib/api.ts';
import {
  downloadStudyMaterial,
  isDateExpired,
  loadStudentPortalDashboard,
  signInStudentWithPasscode,
  submitStudentAssignment,
  watchStudentSessionInvalidation,
} from '../lib/firestoreApi.ts';
import { CollegeEmblem } from './CollegeEmblem.tsx';
import { GpaCalculator } from './GpaCalculator.tsx';
import type {
  AssignmentSubmissionSubject,
  AuthSessionUser,
  StudentPortalDashboardPayload,
  StudyMaterial,
} from '../types.ts';
import type { AppRoute } from './Header.tsx';

type PortalTab =
  | 'directory'
  | 'attendance'
  | 'marks'
  | 'gpa'
  | 'assignments'
  | 'presentations'
  | 'materials'
  | 'announcements';

const SUBMITTED_STORAGE_KEY = 'ggc_submitted_assignments_v1';

interface LocalSubmissionRecord {
  rollNumber: string;
  studentName: string;
  subject: AssignmentSubmissionSubject;
  submittedAt: string;
}

type LocalSubmissionMap = Record<string, LocalSubmissionRecord>;

function readLocalSubmissions(): LocalSubmissionMap {
  try {
    const raw = window.localStorage.getItem(SUBMITTED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as LocalSubmissionMap;
  } catch {
    return {};
  }
}

function writeLocalSubmissions(map: LocalSubmissionMap): void {
  try {
    window.localStorage.setItem(SUBMITTED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

interface StudentPortalProps {
  emblemImageUrl?: string;
  authReady: boolean;
  user: AuthSessionUser | null;
  sessionNotice?: string;
  onClearSessionNotice?: () => void;
  onSessionExpired?: () => void;
  onAuthenticated: (user: AuthSessionUser) => void;
  onLogout: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function StudentPortal({
  emblemImageUrl,
  authReady,
  user,
  sessionNotice,
  onClearSessionNotice,
  onSessionExpired,
  onAuthenticated,
  onLogout,
  onNavigate,
}: StudentPortalProps) {
  const [accessCode, setAccessCode] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<PortalTab>('directory');
  const [dashboard, setDashboard] = useState<StudentPortalDashboardPayload | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [dashError, setDashError] = useState('');

  // Directory & filtering
  const [dirSearch, setDirSearch] = useState('');
  const [marksSearch, setMarksSearch] = useState('');
  const [selectedMarksStudentId, setSelectedMarksStudentId] = useState<string | null>(null);
  const [selectedMaterialSubjectId, setSelectedMaterialSubjectId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState('');

  // Assignment submission form state
  const [submittedMap, setSubmittedMap] = useState<LocalSubmissionMap>(() =>
    readLocalSubmissions(),
  );
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [subRoll, setSubRoll] = useState('');
  const [subName, setSubName] = useState('');
  const [subSubject, setSubSubject] = useState<AssignmentSubmissionSubject>('PF');
  const [subDriveLink, setSubDriveLink] = useState('');
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submitError, setSubmitError] = useState('');

  const isPortalAuthorized = Boolean(user);

  const loadDashboard = async (activeUser: AuthSessionUser) => {
    setLoadingDash(true);
    setDashError('');
    try {
      const data = await loadStudentPortalDashboard(activeUser);
      setDashboard(data);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Unable to load portal data.');
    } finally {
      setLoadingDash(false);
    }
  };

  useEffect(() => {
    if (authReady && user) {
      void loadDashboard(user);
    } else if (!user) {
      setDashboard(null);
    }
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || user.role !== 'student' || !onSessionExpired) return;
    const unsubscribe = watchStudentSessionInvalidation(() => {
      onSessionExpired();
    });
    return () => unsubscribe();
  }, [authReady, user, onSessionExpired]);

  const handleCodeLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    onClearSessionNotice?.();
    setLoggingIn(true);
    try {
      const nextUser = await signInStudentWithPasscode(accessCode);
      setAccessCode('');
      onAuthenticated(nextUser);
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'Unable to verify access code. Please try again.',
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleDownload = async (material: StudyMaterial) => {
    setDownloadError('');
    try {
      await downloadStudyMaterial(material);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleSubmitAssignment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !dashboard) return;
    setSubmitError('');
    setSubmitSuccess('');

    const activeList = dashboard.assignments.filter(
      (a) => a.submissionMode !== 'manual' && !isDateExpired(a.dueDate),
    );
    const target = selectedAssignmentId
      ? activeList.find((a) => a.id === selectedAssignmentId)
      : activeList[0];

    if (!target) {
      setSubmitError('Online submission is not available for this assignment.');
      return;
    }

    const isResubmit = Boolean(submittedMap[target.id]);
    const cleanRoll = subRoll.trim();
    const cleanName = subName.trim();

    setSubmittingAssignment(true);
    try {
      await submitStudentAssignment({
        rollNumber: cleanRoll,
        studentName: cleanName,
        subject: subSubject,
        driveLink: subDriveLink,
      });
      const nextMap: LocalSubmissionMap = {
        ...submittedMap,
        [target.id]: {
          rollNumber: cleanRoll,
          studentName: cleanName,
          subject: subSubject,
          submittedAt: new Date().toISOString(),
        },
      };
      setSubmittedMap(nextMap);
      writeLocalSubmissions(nextMap);
      setSubmitSuccess(
        isResubmit
          ? `Assignment resubmitted successfully for ${cleanName} (Roll No. ${cleanRoll} · ${subSubject}). Your latest link has been sent to the Admin.`
          : `Assignment submitted successfully for ${cleanName} (Roll No. ${cleanRoll} · ${subSubject}). Only the Admin can view your submission.`,
      );
      setSubRoll('');
      setSubName('');
      setSubDriveLink('');
      setSelectedAssignmentId(null);
      setShowSubmitForm(false);
      await loadDashboard(user);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit assignment.');
    } finally {
      setSubmittingAssignment(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 py-12 bg-[#F8F7F0] text-sm text-[#174D32]">
        Checking sign-in session...
      </div>
    );
  }

  if (!isPortalAuthorized) {
    return (
      <div className="min-h-[72vh] flex items-center justify-center px-4 py-12 bg-[#F8F7F0]">
        <div className="max-w-md w-full bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <CollegeEmblem imageUrl={emblemImageUrl} size={60} />
            <div>
              <h1 className="font-serif text-2xl font-bold text-[#174D32] mt-1">
                BSCS Student Portal Login
              </h1>
              <p className="text-xs text-[#4C6858] mt-1">
                Government Graduate College Ghakhar Mandi · University of Gujrat
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleCodeLogin(e)} className="space-y-4">
            <div>
              <label
                htmlFor="student-access-code"
                className="block text-xs font-semibold text-[#17281F] mb-1.5"
              >
                BSCS Student Portal Access Code
              </label>
              <input
                id="student-access-code"
                type="password"
                required
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Enter student access code"
                className="w-full px-3.5 py-2.5 text-sm border border-[#C6DACB] rounded-md bg-white focus:outline-none focus:border-[#174D32]"
              />
            </div>

            {(loginError || sessionNotice) && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {loginError || sessionNotice}
              </p>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 px-4 rounded-md bg-[#174D32] hover:bg-[#236641] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{loggingIn ? 'Verifying...' : 'Access BSCS Portal'}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#EAF2EC] flex items-center justify-between text-xs text-[#4C6858]">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="font-semibold text-[#174D32] hover:underline"
            >
              ← Back to Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="font-semibold text-[#174D32] hover:underline"
            >
              Owner Admin Login →
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: PortalTab; label: string; icon: typeof Users }[] = [
    { id: 'directory', label: 'Student Directory', icon: Users },
    { id: 'attendance', label: 'Attendance', icon: CheckCircle2 },
    { id: 'marks', label: 'Marks & Results', icon: Award },
    { id: 'gpa', label: 'GPA Calculator', icon: Calculator },
    { id: 'assignments', label: 'Assignments', icon: ClipboardList },
    { id: 'presentations', label: 'Presentations', icon: Presentation },
    { id: 'materials', label: 'Study Materials', icon: FileText },
    { id: 'announcements', label: 'Class Announcements', icon: Megaphone },
  ];

  const getSubjectLabel = (subjectId: string) => {
    const sub = dashboard?.subjects.find((s) => s.id === subjectId);
    return sub ? `${sub.code} · ${sub.name}` : 'Subject';
  };

  const getStudentLabel = (studentId: string) => {
    const st = dashboard?.directory.find((s) => s.id === studentId);
    if (st) return `${st.rollNumber} — ${st.fullName}`;
    return 'Enrolled Student';
  };

  const activeSemesters = dashboard?.semesters.filter((s) => s.status === 'active') || [];
  const filteredDirectory = (dashboard?.directory || []).filter((s) => {
    const q = dirSearch.trim().toLowerCase();
    return (
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.rollNumber.toLowerCase().includes(q)
    );
  });

  const getStudentRoll = (studentId: string) =>
    dashboard?.directory.find((s) => s.id === studentId)?.rollNumber || '';

  const sortByRoll = <T extends { studentId: string }>(items: T[]): T[] =>
    [...items].sort((a, b) =>
      getStudentRoll(a.studentId).localeCompare(getStudentRoll(b.studentId), undefined, {
        numeric: true,
        sensitivity: 'base',
      }),
    );

  const displayedAttendance = sortByRoll(dashboard?.consentedAttendance || []);
  const displayedMarks = sortByRoll(dashboard?.consentedMarks || []);

  const marksByStudent = new Map<string, typeof displayedMarks>();
  for (const m of displayedMarks) {
    const arr = marksByStudent.get(m.studentId) || [];
    arr.push(m);
    marksByStudent.set(m.studentId, arr);
  }

  const getStudentMarksSummary = (studentId: string) => {
    const list = marksByStudent.get(studentId) || [];
    const totals = list.reduce(
      (acc, m) => {
        const max =
          m.midtermMax + m.finalMax + m.assignmentsMax + m.presentationsMax + m.quizzesMax;
        const obt =
          m.midtermObtained +
          m.finalObtained +
          m.assignmentsObtained +
          m.presentationsObtained +
          m.quizzesObtained;
        return { max: acc.max + max, obt: acc.obt + obt };
      },
      { max: 0, obt: 0 },
    );
    return {
      list,
      count: list.length,
      obt: totals.obt,
      max: totals.max,
      pct: totals.max > 0 ? Math.round((totals.obt / totals.max) * 1000) / 10 : null,
    };
  };

  const marksStudents = (dashboard?.directory || []).filter((s) => {
    const q = marksSearch.trim().toLowerCase();
    return (
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.rollNumber.toLowerCase().includes(q)
    );
  });

  const selectedMarksStudent = selectedMarksStudentId
    ? dashboard?.directory.find((s) => s.id === selectedMarksStudentId) || null
    : null;
  const selectedStudentSummary = selectedMarksStudentId
    ? getStudentMarksSummary(selectedMarksStudentId)
    : null;

  const materialsBySubject = new Map<string, StudyMaterial[]>();
  const orphanMaterials: StudyMaterial[] = [];
  const knownSubjectIds = new Set((dashboard?.subjects || []).map((s) => s.id));
  for (const mat of dashboard?.materials || []) {
    if (knownSubjectIds.has(mat.subjectId)) {
      const list = materialsBySubject.get(mat.subjectId) || [];
      list.push(mat);
      materialsBySubject.set(mat.subjectId, list);
    } else {
      orphanMaterials.push(mat);
    }
  }

  const selectedMaterialSubject =
    selectedMaterialSubjectId && selectedMaterialSubjectId !== '__other__'
      ? dashboard?.subjects.find((s) => s.id === selectedMaterialSubjectId) || null
      : null;
  const selectedSubjectMaterials =
    selectedMaterialSubjectId === '__other__'
      ? orphanMaterials
      : selectedMaterialSubjectId
        ? materialsBySubject.get(selectedMaterialSubjectId) || []
        : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Portal Top Context Bar */}
      <div className="bg-white border border-[#D3E0D6] rounded-md px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A66F52]">
            BSCS Student Portal · University of Gujrat Curriculum
          </p>
          <h1 className="font-serif text-2xl font-bold text-[#174D32] mt-0.5">
            Academic Workspace
          </h1>
          <p className="text-xs text-[#4C6858] mt-0.5">
            Signed in as <span className="font-semibold text-[#17281F]">{user?.name}</span> ·{' '}
            {activeSemesters.map((s) => `Semester 0${s.number}`).join(', ') || 'Semester 01'} Active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-3.5 py-2 rounded-md border border-[#D3E0D6] text-[#174D32] hover:bg-[#EAF2EC] text-xs font-semibold whitespace-nowrap"
          >
            Home
          </button>
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-3.5 py-2 rounded-md border border-[#174D32] text-[#174D32] hover:bg-[#EAF2EC] text-xs font-semibold whitespace-nowrap"
            >
              Open Admin Panel
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#174D32] text-white hover:bg-[#236641] text-xs font-semibold whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </div>

      {loadingDash ? (
        <div className="bg-white border border-[#D3E0D6] rounded-md p-10 text-center text-sm text-[#4C6858]">
          Loading BSCS portal records...
        </div>
      ) : dashError ? (
        <div className="bg-red-50 border border-red-200 rounded-md p-6 text-sm text-red-700">
          {dashError}
        </div>
      ) : dashboard ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar Navigation */}
          <aside className="lg:col-span-3 bg-white border border-[#D3E0D6] rounded-md p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium text-left transition-colors ${
                    active
                      ? 'bg-[#174D32] text-white'
                      : 'text-[#17281F] hover:bg-[#EAF2EC] hover:text-[#174D32]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Main Portal Viewport */}
          <div className="lg:col-span-9 space-y-6">
            {/* Class-Wide Academic Overview Strip */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white border border-[#D3E0D6] rounded-md p-4">
                <p className="text-xs text-[#4C6858]">Enrolled BSCS Students</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#174D32] mt-1">
                  {dashboard.overview.totalEnrolledStudents}
                </p>
              </div>
              <div className="bg-white border border-[#D3E0D6] rounded-md p-4">
                <p className="text-xs text-[#4C6858]">Study Materials</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#174D32] mt-1">
                  {dashboard.overview.totalMaterials}
                </p>
              </div>
            </div>

            {/* 1. STUDENT DIRECTORY */}
            {activeTab === 'directory' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EAF2EC] pb-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#174D32]">
                      BSCS Student Directory
                    </h2>
                    <p className="text-xs text-[#4C6858] mt-0.5">
                      Enrolled BSCS class roll list.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="w-4 h-4 text-[#4C6858] absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={dirSearch}
                      onChange={(e) => setDirSearch(e.target.value)}
                      placeholder="Search roll no. or name..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-[#D3E0D6] rounded-md focus:outline-none focus:border-[#174D32]"
                    />
                  </div>
                </div>

                {filteredDirectory.length === 0 ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    No student profiles have been added yet. Instructors can add students in the
                    Admin Panel.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                          <th className="py-2.5 pr-4 font-semibold">Roll Number</th>
                          <th className="py-2.5 pr-4 font-semibold">Student Name</th>
                          <th className="py-2.5 pr-4 font-semibold">Semester</th>
                          <th className="py-2.5 font-semibold">Section</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAF2EC] text-sm">
                        {filteredDirectory.map((st) => (
                          <tr key={st.id}>
                            <td className="py-3 pr-4 font-mono text-xs font-medium text-[#174D32]">
                              {st.rollNumber}
                            </td>
                            <td className="py-3 pr-4 font-medium text-[#17281F]">{st.fullName}</td>
                            <td className="py-3 pr-4 font-mono text-xs text-[#4C6858] tabular-nums">
                              Sem 0{st.semesterNumber}
                            </td>
                            <td className="py-3 text-xs text-[#4C6858]">{st.section}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* 2. ATTENDANCE & 3. MARKS & RESULTS */}
            {(activeTab === 'attendance' || activeTab === 'marks') && (
              <div className="space-y-5">
                {activeTab === 'attendance' && (
                  <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                    <div className="border-b border-[#EAF2EC] pb-4">
                      <h2 className="font-serif text-xl font-bold text-[#174D32]">
                        {dashboard.attendanceSheet.title || 'BSCS Attendance Sheet'}
                      </h2>
                      <p className="text-xs text-[#4C6858]">
                        Open the live Google Sheet to view updated class attendance records.
                      </p>
                    </div>

                    {dashboard.attendanceSheet.sheetUrl ? (
                      <div className="bg-[#F8F7F0] border border-[#D3E0D6] rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-[#17281F]">
                            Google Sheets Attendance Record
                          </p>
                          <p className="text-xs text-[#4C6858] truncate">
                            {dashboard.attendanceSheet.sheetUrl}
                          </p>
                          {dashboard.attendanceSheet.updatedAt && (
                            <p className="text-[11px] text-[#6B7E72]">
                              Updated {formatDate(dashboard.attendanceSheet.updatedAt)}
                            </p>
                          )}
                        </div>
                        <a
                          href={dashboard.attendanceSheet.sheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>Open Attendance Sheet</span>
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                        </a>
                      </div>
                    ) : (
                      <p className="text-sm text-[#4C6858] py-4">
                        Attendance Google Sheet link has not been added yet.
                      </p>
                    )}
                  </section>
                )}

                {activeTab === 'marks' && (
                  <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                    {!selectedMarksStudentId || !selectedStudentSummary ? (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAF2EC] pb-4">
                          <div>
                            <h2 className="font-serif text-xl font-bold text-[#174D32]">
                              Marks & Results
                            </h2>
                            <p className="text-xs text-[#4C6858]">
                              Select a student&apos;s roll number or name to view marks for all
                              subjects.
                            </p>
                          </div>
                          <div className="relative w-full sm:w-64">
                            <Search
                              className="w-4 h-4 text-[#4C6858] absolute left-3 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                            <input
                              type="search"
                              value={marksSearch}
                              onChange={(e) => setMarksSearch(e.target.value)}
                              placeholder="Search roll no. or name..."
                              className="w-full pl-9 pr-3 py-2 text-sm border border-[#D3E0D6] rounded-md focus:outline-none focus:border-[#174D32]"
                            />
                          </div>
                        </div>

                        {marksStudents.length === 0 ? (
                          <p className="text-sm text-[#4C6858] py-4">
                            No students found. Instructors can add students in the Admin Panel.
                          </p>
                        ) : (
                          <div className="divide-y divide-[#EAF2EC] border border-[#EAF2EC] rounded-md">
                            {marksStudents.map((st) => {
                              const summary = getStudentMarksSummary(st.id);
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() => setSelectedMarksStudentId(st.id)}
                                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8F7F0] transition-colors"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="font-mono text-xs font-bold text-[#174D32] bg-[#EAF2EC] px-2.5 py-1 rounded shrink-0">
                                      {st.rollNumber}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-sm font-semibold text-[#17281F] truncate">
                                        {st.fullName}
                                      </p>
                                      <p className="text-[11px] text-[#4C6858]">
                                        Sem 0{st.semesterNumber} · Section {st.section}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0">
                                    {summary.count > 0 ? (
                                      <span className="text-xs font-mono tabular-nums font-semibold text-[#174D32]">
                                        {summary.count} {summary.count === 1 ? 'book' : 'books'}
                                        {summary.pct !== null ? ` · ${summary.pct}%` : ''}
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-[#6B7E72]">
                                        No marks yet
                                      </span>
                                    )}
                                    <ChevronRight
                                      className="w-4 h-4 text-[#4C6858]"
                                      aria-hidden="true"
                                    />
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="border-b border-[#EAF2EC] pb-4 space-y-3">
                          <button
                            type="button"
                            onClick={() => setSelectedMarksStudentId(null)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#174D32] hover:underline"
                          >
                            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                            <span>Back to All Students</span>
                          </button>
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div>
                              <h2 className="font-serif text-xl font-bold text-[#174D32]">
                                {selectedMarksStudent?.fullName || 'Student Marks'}
                              </h2>
                              <p className="text-xs text-[#4C6858] font-mono">
                                Roll No. {selectedMarksStudent?.rollNumber || '—'} · Sem 0
                                {selectedMarksStudent?.semesterNumber || 1} · Section{' '}
                                {selectedMarksStudent?.section || 'A'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {selectedStudentSummary.count > 0 && (
                          <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                            <div>
                              <p className="text-xs text-[#4C6858]">Subjects Graded</p>
                              <p className="font-mono tabular-nums font-bold text-[#174D32] text-lg">
                                {selectedStudentSummary.count}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-[#4C6858]">Obtained / Total</p>
                              <p className="font-mono tabular-nums font-bold text-[#174D32] text-lg">
                                {selectedStudentSummary.obt} / {selectedStudentSummary.max}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-[#4C6858]">Overall Percentage</p>
                              <p className="font-mono tabular-nums font-bold text-[#174D32] text-lg">
                                {selectedStudentSummary.pct !== null
                                  ? `${selectedStudentSummary.pct}%`
                                  : '—'}
                              </p>
                            </div>
                          </div>
                        )}

                        {selectedStudentSummary.list.length === 0 ? (
                          <p className="text-sm text-[#4C6858] py-4">
                            No marks have been uploaded for this student yet.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                                  <th className="py-2.5 pr-3 font-semibold">Subject / Book</th>
                                  <th className="py-2.5 pr-3 text-right font-semibold">Mid</th>
                                  <th className="py-2.5 pr-3 text-right font-semibold">Final</th>
                                  <th className="py-2.5 pr-3 text-right font-semibold">Assign.</th>
                                  <th className="py-2.5 pr-3 text-right font-semibold">Pres.</th>
                                  <th className="py-2.5 pr-3 text-right font-semibold">Quiz</th>
                                  <th className="py-2.5 text-right font-semibold">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#EAF2EC] text-xs sm:text-sm">
                                {selectedStudentSummary.list.map((m) => {
                                  const totMax =
                                    m.midtermMax +
                                    m.finalMax +
                                    m.assignmentsMax +
                                    m.presentationsMax +
                                    m.quizzesMax;
                                  const totObt =
                                    m.midtermObtained +
                                    m.finalObtained +
                                    m.assignmentsObtained +
                                    m.presentationsObtained +
                                    m.quizzesObtained;
                                  const pct =
                                    totMax > 0 ? Math.round((totObt / totMax) * 1000) / 10 : 0;
                                  return (
                                    <tr key={m.id}>
                                      <td className="py-3 pr-3 font-medium text-[#17281F]">
                                        {getSubjectLabel(m.subjectId)}
                                      </td>
                                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                                        {m.midtermObtained}/{m.midtermMax}
                                      </td>
                                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                                        {m.finalObtained}/{m.finalMax}
                                      </td>
                                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                                        {m.assignmentsObtained}/{m.assignmentsMax}
                                      </td>
                                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                                        {m.presentationsObtained}/{m.presentationsMax}
                                      </td>
                                      <td className="py-3 pr-3 text-right font-mono tabular-nums">
                                        {m.quizzesObtained}/{m.quizzesMax}
                                      </td>
                                      <td className="py-3 text-right font-mono tabular-nums font-bold text-[#174D32]">
                                        {totObt}/{totMax} ({pct}%)
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    )}
                  </section>
                )}
              </div>
            )}

            {/* GPA CALCULATOR (UOG STANDARD) */}
            {activeTab === 'gpa' && <GpaCalculator subjects={dashboard.subjects} />}

            {/* 4. ASSIGNMENTS */}
            {activeTab === 'assignments' && (() => {
              const targetAssignment = selectedAssignmentId
                ? dashboard.assignments.find((a) => a.id === selectedAssignmentId) || null
                : null;
              const targetOpen = targetAssignment
                ? targetAssignment.submissionMode !== 'manual' && !isDateExpired(targetAssignment.dueDate)
                : false;
              const targetIsResubmit = targetAssignment
                ? Boolean(submittedMap[targetAssignment.id])
                : false;

              const openSubmissionFor = (assignmentId: string, subjectId?: string) => {
                const chosen = dashboard.assignments.find((a) => a.id === assignmentId);
                if (!chosen || chosen.submissionMode === 'manual' || isDateExpired(chosen.dueDate)) {
                  return;
                }
                const previous = submittedMap[assignmentId];
                setSelectedAssignmentId(assignmentId);
                if (previous) {
                  setSubRoll(previous.rollNumber);
                  setSubName(previous.studentName);
                  setSubSubject(previous.subject);
                } else {
                  setSubRoll('');
                  setSubName('');
                  if (subjectId) {
                    const sub = dashboard.subjects.find((s) => s.id === subjectId);
                    const text = `${sub?.code || ''} ${sub?.name || ''}`.toLowerCase();
                    if (text.includes('ict') || text.includes('information')) {
                      setSubSubject('ICT');
                    } else if (text.includes('pf') || text.includes('programming')) {
                      setSubSubject('PF');
                    }
                  }
                }
                setSubDriveLink('');
                setSubmitError('');
                setShowSubmitForm(true);
              };

              return (
              <div className="space-y-6">
                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                  <div className="border-b border-[#EAF2EC] pb-4">
                    <h2 className="font-serif text-xl font-bold text-[#174D32]">
                      Course Assignments
                    </h2>
                    <p className="text-xs text-[#4C6858]">
                      Online assignments show a &ldquo;Submit Assignment&rdquo; button until the due
                      date. Handwritten / physical assignments are posted for announcement only and
                      must be submitted in class.
                    </p>
                  </div>

                  {submitSuccess && (
                    <div className="bg-[#EAF2EC] border border-[#236641] rounded-md px-4 py-3 text-xs sm:text-sm text-[#174D32] flex items-center justify-between gap-3">
                      <span>{submitSuccess}</span>
                      <button
                        type="button"
                        onClick={() => setSubmitSuccess('')}
                        className="text-xs underline shrink-0"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}

                  {showSubmitForm && targetAssignment && targetOpen && (
                    <form
                      onSubmit={(e) => void handleSubmitAssignment(e)}
                      className="bg-[#F8F7F0] border border-[#D3E0D6] rounded-md p-5 space-y-4"
                    >
                      <div>
                        <h3 className="font-serif text-lg font-bold text-[#174D32]">
                          {targetIsResubmit ? 'Resubmit Assignment' : 'Submit Your Assignment'}
                        </h3>
                        <p className="text-xs text-[#4C6858]">
                          {targetIsResubmit
                            ? `Paste the corrected Google Drive link for ${targetAssignment.title} (Due ${targetAssignment.dueDate}) · Only the Admin can view your latest submission.`
                            : `Submitting for: ${targetAssignment.title} (Due ${targetAssignment.dueDate}) · Private (Admin Only)`}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="submit-roll"
                            className="block text-xs font-semibold text-[#17281F] mb-1"
                          >
                            Roll No.
                          </label>
                          <input
                            id="submit-roll"
                            type="text"
                            required
                            value={subRoll}
                            onChange={(e) => setSubRoll(e.target.value)}
                            placeholder="e.g. 12"
                            className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white focus:outline-none focus:border-[#174D32]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="submit-name"
                            className="block text-xs font-semibold text-[#17281F] mb-1"
                          >
                            Student Name
                          </label>
                          <input
                            id="submit-name"
                            type="text"
                            required
                            value={subName}
                            onChange={(e) => setSubName(e.target.value)}
                            placeholder="Enter your full name"
                            className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white focus:outline-none focus:border-[#174D32]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="submit-subject"
                            className="block text-xs font-semibold text-[#17281F] mb-1"
                          >
                            Subject (PF / ICT)
                          </label>
                          <select
                            id="submit-subject"
                            value={subSubject}
                            onChange={(e) =>
                              setSubSubject(e.target.value === 'ICT' ? 'ICT' : 'PF')
                            }
                            className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white focus:outline-none focus:border-[#174D32]"
                          >
                            <option value="PF">PF (Programming Fundamentals)</option>
                            <option value="ICT">ICT (Info. &amp; Comm. Tech.)</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="submit-drive-link"
                            className="block text-xs font-semibold text-[#17281F] mb-1"
                          >
                            Assignment (Google Drive Link)
                          </label>
                          <input
                            id="submit-drive-link"
                            type="url"
                            required
                            value={subDriveLink}
                            onChange={(e) => setSubDriveLink(e.target.value)}
                            placeholder="https://drive.google.com/..."
                            className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white focus:outline-none focus:border-[#174D32]"
                          />
                        </div>
                      </div>

                      {submitError && (
                        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                          {submitError}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="submit"
                          disabled={submittingAssignment}
                          className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] disabled:opacity-50 text-white text-sm font-semibold"
                        >
                          {submittingAssignment
                            ? targetIsResubmit
                              ? 'Resubmitting...'
                              : 'Submitting...'
                            : targetIsResubmit
                              ? 'Resubmit Assignment'
                              : 'Submit Assignment'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSubmitForm(false);
                            setSelectedAssignmentId(null);
                          }}
                          className="px-4 py-2 rounded-md border border-[#D3E0D6] bg-white text-[#4C6858] hover:bg-[#EAF2EC] text-sm font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {dashboard.assignments.length === 0 ? (
                    <p className="text-sm text-[#4C6858] py-4">
                      No assignments have been posted for the active semester yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EAF2EC]">
                      {dashboard.assignments.map((item) => {
                        const isManual = item.submissionMode === 'manual';
                        const expired = isDateExpired(item.dueDate);
                        const prevSub = submittedMap[item.id];
                        return (
                          <article key={item.id} className="py-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C6858]">
                              <span className="font-semibold text-[#A66F52]">
                                {getSubjectLabel(item.subjectId)}
                              </span>
                              <span
                                className={`font-mono tabular-nums ${
                                  !isManual && expired ? 'text-red-700 font-semibold' : ''
                                }`}
                              >
                                Due: {item.dueDate}
                                {!isManual && expired ? ' (Closed)' : ''} · {item.totalMarks} Marks
                              </span>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="space-y-1">
                                <h3 className="font-serif text-lg font-semibold text-[#17281F]">
                                  {item.title}
                                </h3>
                                <p className="text-sm text-[#2D4437] leading-relaxed">
                                  {item.description}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {isManual ? (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#FBF4EF] border border-[#A66F52]/40 text-[#7D4F36] text-xs font-semibold whitespace-nowrap">
                                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Handwritten · Submit in Class</span>
                                  </span>
                                ) : expired ? (
                                  <>
                                    {prevSub && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EAF2EC] text-[#174D32] text-xs font-semibold whitespace-nowrap">
                                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Submitted</span>
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      disabled
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#E5E9E6] text-[#5C6B62] text-xs font-semibold whitespace-nowrap shrink-0 cursor-not-allowed"
                                    >
                                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Submission Closed</span>
                                    </button>
                                  </>
                                ) : prevSub ? (
                                  <>
                                    <span className="inline-flex items-center gap-1 px-3 py-2 rounded-md bg-[#EAF2EC] border border-[#236641]/30 text-[#174D32] text-xs font-semibold whitespace-nowrap">
                                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Submitted</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => openSubmissionFor(item.id, item.subjectId)}
                                      className="px-3.5 py-2 rounded-md border border-[#174D32] text-[#174D32] hover:bg-[#EAF2EC] text-xs font-semibold whitespace-nowrap shrink-0"
                                    >
                                      Resubmit
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openSubmissionFor(item.id, item.subjectId)}
                                    className="px-3.5 py-2 rounded-md border border-[#174D32] text-[#174D32] hover:bg-[#EAF2EC] text-xs font-semibold whitespace-nowrap shrink-0"
                                  >
                                    Submit Assignment
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
              );
            })()}

            {/* 5. PRESENTATIONS */}
            {activeTab === 'presentations' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                <div className="border-b border-[#EAF2EC] pb-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Class Presentations
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Scheduled topics and presentation dates (removed automatically after the date passes).
                  </p>
                </div>

                {dashboard.presentations.filter((p) => !isDateExpired(p.scheduledDate)).length === 0 ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    No upcoming presentations are scheduled right now.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EAF2EC]">
                    {dashboard.presentations
                      .filter((p) => !isDateExpired(p.scheduledDate))
                      .map((pres) => (
                      <article key={pres.id} className="py-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C6858]">
                          <span className="font-semibold text-[#A66F52]">
                            {getSubjectLabel(pres.subjectId)}
                          </span>
                          <span className="font-mono tabular-nums">
                            Date: {pres.scheduledDate} · {pres.maxMarks} Marks
                          </span>
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#17281F]">
                          {pres.topic}
                        </h3>
                        <p className="text-xs font-medium text-[#174D32]">
                          Presenter / Group: {pres.presenterOrGroup}
                        </p>
                        {pres.notes && (
                          <p className="text-sm text-[#4C6858] leading-relaxed">{pres.notes}</p>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 6. STUDY MATERIALS */}
            {activeTab === 'materials' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                {!selectedMaterialSubjectId ? (
                  <>
                    <div className="border-b border-[#EAF2EC] pb-4">
                      <h2 className="font-serif text-xl font-bold text-[#174D32]">
                        Study Materials by Book
                      </h2>
                      <p className="text-xs text-[#4C6858]">
                        Select a book or subject to open its PDF notes and shared links.
                      </p>
                    </div>

                    {dashboard.subjects.length === 0 && orphanMaterials.length === 0 ? (
                      <p className="text-sm text-[#4C6858] py-4">
                        No subjects or study materials have been added yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {dashboard.subjects.map((sub) => {
                          const count = (materialsBySubject.get(sub.id) || []).length;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => setSelectedMaterialSubjectId(sub.id)}
                              className="text-left p-4 rounded-md border border-[#D3E0D6] bg-[#FBFBF8] hover:bg-[#EAF2EC]/50 hover:border-[#174D32] transition-colors flex items-start justify-between gap-3"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#A66F52]">
                                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    Sem 0{sub.semesterNumber} · {sub.code}
                                  </span>
                                </div>
                                <h3 className="font-serif text-base font-bold text-[#174D32] leading-snug">
                                  {sub.name}
                                </h3>
                                <p className="text-xs text-[#4C6858]">
                                  {count} {count === 1 ? 'note / link' : 'notes & links'}
                                </p>
                              </div>
                              <ChevronRight
                                className="w-4 h-4 text-[#4C6858] shrink-0 mt-1"
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}

                        {orphanMaterials.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedMaterialSubjectId('__other__')}
                            className="text-left p-4 rounded-md border border-[#D3E0D6] bg-[#FBFBF8] hover:bg-[#EAF2EC]/50 hover:border-[#174D32] transition-colors flex items-start justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#A66F52]">
                                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>General</span>
                              </div>
                              <h3 className="font-serif text-base font-bold text-[#174D32] leading-snug">
                                Other Study Materials
                              </h3>
                              <p className="text-xs text-[#4C6858]">
                                {orphanMaterials.length}{' '}
                                {orphanMaterials.length === 1 ? 'note / link' : 'notes & links'}
                              </p>
                            </div>
                            <ChevronRight
                              className="w-4 h-4 text-[#4C6858] shrink-0 mt-1"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="border-b border-[#EAF2EC] pb-4 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedMaterialSubjectId(null)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#174D32] hover:underline"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                        <span>Back to All Books</span>
                      </button>
                      <div>
                        <p className="text-[11px] font-mono font-semibold text-[#A66F52]">
                          {selectedMaterialSubject
                            ? `Sem 0${selectedMaterialSubject.semesterNumber} · ${selectedMaterialSubject.code}`
                            : 'General'}
                        </p>
                        <h2 className="font-serif text-xl font-bold text-[#174D32]">
                          {selectedMaterialSubject?.name || 'Other Study Materials'}
                        </h2>
                      </div>
                    </div>

                    {downloadError && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                        {downloadError}
                      </p>
                    )}

                    {selectedSubjectMaterials.length === 0 ? (
                      <p className="text-sm text-[#4C6858] py-4">
                        No PDF notes or links have been added for this book yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#EAF2EC]">
                        {selectedSubjectMaterials.map((mat) => (
                          <div
                            key={mat.id}
                            className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <p className="text-xs font-semibold text-[#A66F52]">
                                {mat.fileSizeBytes > 0
                                  ? `${formatBytes(mat.fileSizeBytes)}`
                                  : 'Shared Link'}
                              </p>
                              <h3 className="font-serif text-base font-bold text-[#17281F]">
                                {mat.title}
                              </h3>
                              {mat.description && (
                                <p className="text-xs text-[#4C6858]">{mat.description}</p>
                              )}
                              <p className="text-[11px] text-[#6B7E72]">
                                Uploaded by {mat.uploadedByName} on {formatDate(mat.uploadedAt)}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleDownload(mat)}
                              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                            >
                              {mat.storageType === 'external_url' ? (
                                <>
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Open Link</span>
                                </>
                              ) : (
                                <>
                                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Download PDF</span>
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* 7. CLASS ANNOUNCEMENTS */}
            {activeTab === 'announcements' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                <div className="border-b border-[#EAF2EC] pb-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Class Announcements
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    BSCS class schedules, lab updates, and academic circulars.
                  </p>
                </div>

                {dashboard.classNotices.length === 0 ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    No BSCS class announcements have been posted yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EAF2EC]">
                    {dashboard.classNotices.map((n) => (
                      <article key={n.id} className="py-4 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-[#4C6858]">
                          <span className="font-semibold text-[#A66F52]">{n.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                            {formatDate(n.publishedAt)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{n.authorName}</span>
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#17281F]">
                          {n.title}
                        </h3>
                        <p className="text-sm text-[#2D4437] leading-relaxed whitespace-pre-line">
                          {n.body}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Presentation,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  apiRequest,
  downloadProtectedPdf,
  formatBytes,
  formatDate,
  setAuthToken,
} from '../lib/api.ts';
import { CollegeEmblem } from './CollegeEmblem.tsx';
import type {
  AttendanceRecord,
  AuthSessionUser,
  MarksRecord,
  StudentPortalDashboardPayload,
  StudentPublicProfile,
} from '../types.ts';
import type { AppRoute } from './Header.tsx';

type PortalTab =
  | 'directory'
  | 'attendance'
  | 'marks'
  | 'assignments'
  | 'presentations'
  | 'materials'
  | 'announcements'
  | 'semesters';

interface StudentPortalProps {
  emblemImageUrl?: string;
  studentCodeConfigured: boolean;
  backendAvailable?: boolean;
  user: AuthSessionUser | null;
  onAuthenticated: (user: AuthSessionUser) => void;
  onLogout: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function StudentPortal({
  emblemImageUrl,
  studentCodeConfigured,
  backendAvailable = true,
  user,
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
  const [subjectFilter, setSubjectFilter] = useState<string>('all');

  // Personal Student PIN Verification for Attendance / Marks privacy
  const [rollInput, setRollInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifiedStudent, setVerifiedStudent] = useState<StudentPublicProfile | null>(null);
  const [personalAttendance, setPersonalAttendance] = useState<AttendanceRecord[]>([]);
  const [personalMarks, setPersonalMarks] = useState<MarksRecord[]>([]);
  const [downloadError, setDownloadError] = useState('');

  const isPortalAuthorized = Boolean(user);

  const loadDashboard = async () => {
    setLoadingDash(true);
    setDashError('');
    try {
      const data = await apiRequest<StudentPortalDashboardPayload>('/api/portal/dashboard');
      setDashboard(data);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Unable to load portal data.');
    } finally {
      setLoadingDash(false);
    }
  };

  useEffect(() => {
    if (isPortalAuthorized) {
      void loadDashboard();
    } else {
      setDashboard(null);
      setVerifiedStudent(null);
      setPersonalAttendance([]);
      setPersonalMarks([]);
    }
  }, [isPortalAuthorized]);

  const handleStudentLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthSessionUser }>(
        '/api/auth/student-login',
        {
          method: 'POST',
          body: JSON.stringify({ accessCode }),
        },
      );
      setAuthToken(res.token);
      setAccessCode('');
      onAuthenticated(res.user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to verify access code.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handlePersonalVerify = async (e: FormEvent) => {
    e.preventDefault();
    setVerifyError('');
    setVerifying(true);
    try {
      const res = await apiRequest<{
        student: StudentPublicProfile;
        attendance: AttendanceRecord[];
        marks: MarksRecord[];
      }>('/api/portal/my-records', {
        method: 'POST',
        body: JSON.stringify({ rollNumber: rollInput, pin: pinInput }),
      });
      setVerifiedStudent(res.student);
      setPersonalAttendance(res.attendance);
      setPersonalMarks(res.marks);
      setPinInput('');
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDownload = async (id: string, fileName: string) => {
    setDownloadError('');
    try {
      await downloadProtectedPdf(id, fileName);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  if (!isPortalAuthorized) {
    return (
      <div className="min-h-[72vh] flex items-center justify-center px-4 py-12 bg-[#F8F7F0]">
        <div className="max-w-md w-full bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <CollegeEmblem imageUrl={emblemImageUrl} size={60} />
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
                Private Academic Portal
              </p>
              <h1 className="font-serif text-2xl font-bold text-[#174D32] mt-1">
                BSCS Student Portal Login
              </h1>
              <p className="text-xs text-[#4C6858] mt-1">
                Government Graduate College Ghakhar Mandi · University of Gujrat
              </p>
            </div>
          </div>

          {!backendAvailable && (
            <div className="bg-[#EAF2EC] border border-[#236641]/30 rounded-md p-4 text-xs text-[#174D32] space-y-1.5">
              <p className="font-semibold">Static Hosting Mode (Backend Server Offline)</p>
              <p className="leading-relaxed">
                Public college pages are live, while private BSCS Student Portal authentication
                requires the Node.js backend server (such as Render, Railway, or Cloud Run) because
                static hosts like GitHub Pages cannot verify access codes securely.
              </p>
            </div>
          )}

          {backendAvailable && !studentCodeConfigured && (
            <div className="bg-[#EAF2EC] border border-[#236641]/30 rounded-md p-4 text-xs text-[#174D32] space-y-2">
              <p className="font-semibold">Shared Student Access Code Not Yet Configured</p>
              <p className="leading-relaxed">
                An authorized college administrator must set the shared BSCS student access code
                inside the Admin Panel before students can sign in.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="font-semibold underline hover:text-[#236641]"
              >
                Go to Admin Panel Setup →
              </button>
            </div>
          )}

          <form onSubmit={handleStudentLogin} className="space-y-4">
            <div>
              <label
                htmlFor="student-access-code"
                className="block text-xs font-semibold text-[#17281F] mb-1.5"
              >
                Shared BSCS Class Access Code
              </label>
              <input
                id="student-access-code"
                type="password"
                required
                disabled={!backendAvailable}
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Enter shared portal code"
                className="w-full px-3.5 py-2.5 text-sm border border-[#C6DACB] rounded-md bg-white disabled:bg-[#F8F7F0] focus:outline-none focus:border-[#174D32]"
              />
            </div>

            {loginError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loggingIn || !backendAvailable || !studentCodeConfigured}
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
    { id: 'assignments', label: 'Assignments', icon: ClipboardList },
    { id: 'presentations', label: 'Presentations', icon: Presentation },
    { id: 'materials', label: 'Study Materials', icon: FileText },
    { id: 'announcements', label: 'Class Announcements', icon: Megaphone },
    { id: 'semesters', label: 'Semester Information', icon: Layers },
  ];

  const getSubjectLabel = (subjectId: string) => {
    const sub = dashboard?.subjects.find((s) => s.id === subjectId);
    return sub ? `${sub.code} · ${sub.name}` : 'Subject';
  };

  const getStudentLabel = (studentId: string) => {
    const st = dashboard?.directory.find((s) => s.id === studentId);
    if (st) return `${st.rollNumber} — ${st.fullName}`;
    if (verifiedStudent && verifiedStudent.id === studentId) {
      return `${verifiedStudent.rollNumber} — ${verifiedStudent.fullName}`;
    }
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

  // Compute displayed attendance & marks (verified personal records first, plus consented if permitted)
  const displayedAttendance =
    verifiedStudent !== null
      ? personalAttendance
      : dashboard?.consentedAttendance || [];

  const displayedMarks =
    verifiedStudent !== null
      ? personalMarks
      : dashboard?.consentedMarks || [];

  const filteredAttendance = displayedAttendance.filter(
    (a) => subjectFilter === 'all' || a.subjectId === subjectFilter,
  );
  const filteredMarks = displayedMarks.filter(
    (m) => subjectFilter === 'all' || m.subjectId === subjectFilter,
  );

  // Semester overall performance summary for displayed marks
  const marksTotals = filteredMarks.reduce(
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-[#D3E0D6] rounded-md p-4">
                <p className="text-xs text-[#4C6858]">Enrolled BSCS Students</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#174D32] mt-1">
                  {dashboard.overview.totalEnrolledStudents}
                </p>
              </div>
              <div className="bg-white border border-[#D3E0D6] rounded-md p-4">
                <p className="text-xs text-[#4C6858]">Class Avg. Attendance</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#174D32] mt-1">
                  {dashboard.overview.averageAttendancePercent !== null
                    ? `${dashboard.overview.averageAttendancePercent}%`
                    : '—'}
                </p>
              </div>
              <div className="bg-white border border-[#D3E0D6] rounded-md p-4">
                <p className="text-xs text-[#4C6858]">Class Avg. Marks</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#174D32] mt-1">
                  {dashboard.overview.averageMarksPercent !== null
                    ? `${dashboard.overview.averageMarksPercent}%`
                    : '—'}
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
                      Visibility Policy:{' '}
                      {dashboard.privacy.directoryMode === 'consented_only'
                        ? 'Consented Students Only'
                        : dashboard.privacy.directoryMode === 'names_only'
                          ? 'Class Roll List (No Personal Contact Info)'
                          : 'Hidden by Institution Privacy Policy'}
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

                {dashboard.privacy.directoryMode === 'hidden' && user?.role === 'student' ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    The student directory is currently restricted by institutional privacy settings.
                  </p>
                ) : filteredDirectory.length === 0 ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    No student profiles are available to display yet. Instructors can add students
                    and enable directory consent in the Admin Panel.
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

            {/* 2. ATTENDANCE & 3. MARKS & RESULTS (With Privacy Verification Card) */}
            {(activeTab === 'attendance' || activeTab === 'marks') && (
              <div className="space-y-5">
                {user?.role === 'student' && (
                  <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174D32]">
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                          <span>Student Record Privacy Protection</span>
                        </div>
                        <p className="text-xs text-[#2D4437] leading-relaxed">
                          {verifiedStudent
                            ? `Viewing verified personal academic records for ${verifiedStudent.fullName} (${verifiedStudent.rollNumber}).`
                            : 'Individual marks and attendance are protected. Enter your Roll Number and personal Student PIN to view your own records.'}
                        </p>
                      </div>
                      {verifiedStudent && (
                        <button
                          type="button"
                          onClick={() => {
                            setVerifiedStudent(null);
                            setPersonalAttendance([]);
                            setPersonalMarks([]);
                          }}
                          className="text-xs font-semibold text-[#174D32] underline"
                        >
                          Clear Personal View
                        </button>
                      )}
                    </div>

                    {!verifiedStudent && (
                      <form
                        onSubmit={handlePersonalVerify}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-xs font-medium text-[#17281F] mb-1">
                            Roll Number
                          </label>
                          <input
                            type="text"
                            required
                            value={rollInput}
                            onChange={(e) => setRollInput(e.target.value)}
                            placeholder="e.g. BSCS-26-01"
                            className="w-full px-3 py-2 text-sm bg-white border border-[#C6DACB] rounded-md focus:outline-none focus:border-[#174D32]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#17281F] mb-1">
                            Personal Student PIN
                          </label>
                          <input
                            type="password"
                            required
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value)}
                            placeholder="4+ digit PIN"
                            className="w-full px-3 py-2 text-sm bg-white border border-[#C6DACB] rounded-md focus:outline-none focus:border-[#174D32]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={verifying}
                          className="py-2 px-4 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold transition-colors"
                        >
                          {verifying ? 'Checking...' : 'Verify & View My Records'}
                        </button>
                      </form>
                    )}

                    {verifyError && (
                      <p className="text-xs text-red-700 bg-white border border-red-200 rounded-md px-3 py-2">
                        {verifyError}
                      </p>
                    )}
                  </div>
                )}

                {activeTab === 'attendance' && (
                  <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAF2EC] pb-4">
                      <div>
                        <h2 className="font-serif text-xl font-bold text-[#174D32]">
                          Attendance Records
                        </h2>
                        <p className="text-xs text-[#4C6858]">
                          Subject-wise classes held, present, absent, and attendance percentage.
                        </p>
                      </div>
                      <select
                        aria-label="Filter attendance by subject"
                        value={subjectFilter}
                        onChange={(e) => setSubjectFilter(e.target.value)}
                        className="px-3 py-2 text-xs border border-[#D3E0D6] rounded-md bg-white text-[#17281F]"
                      >
                        <option value="all">All Subjects</option>
                        {dashboard.subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.code} — {sub.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {filteredAttendance.length === 0 ? (
                      <p className="text-sm text-[#4C6858] py-4">
                        No attendance records are currently visible. Verify your personal Roll
                        Number and PIN above, or ask an instructor to upload records.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                              <th className="py-2.5 pr-4 font-semibold">Student</th>
                              <th className="py-2.5 pr-4 font-semibold">Subject</th>
                              <th className="py-2.5 pr-4 text-right font-semibold">Total</th>
                              <th className="py-2.5 pr-4 text-right font-semibold">Present</th>
                              <th className="py-2.5 pr-4 text-right font-semibold">Absent</th>
                              <th className="py-2.5 text-right font-semibold">Percentage</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EAF2EC] text-sm">
                            {filteredAttendance.map((att) => {
                              const pct =
                                att.totalClasses > 0
                                  ? Math.round((att.presentClasses / att.totalClasses) * 1000) / 10
                                  : 0;
                              return (
                                <tr key={att.id}>
                                  <td className="py-3 pr-4 text-xs font-medium text-[#17281F]">
                                    {getStudentLabel(att.studentId)}
                                  </td>
                                  <td className="py-3 pr-4 text-xs text-[#4C6858]">
                                    {getSubjectLabel(att.subjectId)}
                                  </td>
                                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                                    {att.totalClasses}
                                  </td>
                                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#236641]">
                                    {att.presentClasses}
                                  </td>
                                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#A66F52]">
                                    {att.absentClasses}
                                  </td>
                                  <td
                                    className={`py-3 text-right font-mono tabular-nums font-semibold ${
                                      pct >= 75 ? 'text-[#174D32]' : 'text-red-700'
                                    }`}
                                  >
                                    {pct}% {pct < 75 ? '(Low)' : ''}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {activeTab === 'marks' && (
                  <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAF2EC] pb-4">
                      <div>
                        <h2 className="font-serif text-xl font-bold text-[#174D32]">
                          Marks & Results
                        </h2>
                        <p className="text-xs text-[#4C6858]">
                          Subject-wise Midterm, Final, Assignments, Presentations, Quizzes, and
                          semester totals.
                        </p>
                      </div>
                      <select
                        aria-label="Filter marks by subject"
                        value={subjectFilter}
                        onChange={(e) => setSubjectFilter(e.target.value)}
                        className="px-3 py-2 text-xs border border-[#D3E0D6] rounded-md bg-white text-[#17281F]"
                      >
                        <option value="all">All Subjects</option>
                        {dashboard.subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.code} — {sub.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {filteredMarks.length > 0 && (
                      <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                        <div>
                          <p className="text-xs text-[#4C6858]">Subjects Graded</p>
                          <p className="font-mono tabular-nums font-bold text-[#174D32] text-lg">
                            {filteredMarks.length}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#4C6858]">Overall Obtained / Total</p>
                          <p className="font-mono tabular-nums font-bold text-[#174D32] text-lg">
                            {marksTotals.obt} / {marksTotals.max}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#4C6858]">Overall Semester Percentage</p>
                          <p className="font-mono tabular-nums font-bold text-[#174D32] text-lg">
                            {marksTotals.max > 0
                              ? `${Math.round((marksTotals.obt / marksTotals.max) * 1000) / 10}%`
                              : '—'}
                          </p>
                        </div>
                      </div>
                    )}

                    {filteredMarks.length === 0 ? (
                      <p className="text-sm text-[#4C6858] py-4">
                        No marks records are currently visible. Verify your personal Roll Number
                        and PIN above, or check back after faculty assessments are published.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                              <th className="py-2.5 pr-3 font-semibold">Student</th>
                              <th className="py-2.5 pr-3 font-semibold">Subject</th>
                              <th className="py-2.5 pr-3 text-right font-semibold">Mid</th>
                              <th className="py-2.5 pr-3 text-right font-semibold">Final</th>
                              <th className="py-2.5 pr-3 text-right font-semibold">Assign.</th>
                              <th className="py-2.5 pr-3 text-right font-semibold">Pres.</th>
                              <th className="py-2.5 pr-3 text-right font-semibold">Quiz</th>
                              <th className="py-2.5 text-right font-semibold">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EAF2EC] text-xs sm:text-sm">
                            {filteredMarks.map((m) => {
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
                                    {getStudentLabel(m.studentId)}
                                  </td>
                                  <td className="py-3 pr-3 text-[#4C6858]">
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
                  </section>
                )}
              </div>
            )}

            {/* 4. ASSIGNMENTS */}
            {activeTab === 'assignments' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                <div className="border-b border-[#EAF2EC] pb-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Course Assignments
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Active BSCS homework tasks, deadlines, and total marks.
                  </p>
                </div>

                {dashboard.assignments.length === 0 ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    No assignments have been posted for the active semester yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EAF2EC]">
                    {dashboard.assignments.map((item) => (
                      <article key={item.id} className="py-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C6858]">
                          <span className="font-semibold text-[#A66F52]">
                            {getSubjectLabel(item.subjectId)}
                          </span>
                          <span className="font-mono tabular-nums">
                            Due: {item.dueDate} · {item.totalMarks} Marks
                          </span>
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#17281F]">
                          {item.title}
                        </h3>
                        <p className="text-sm text-[#2D4437] leading-relaxed">
                          {item.description}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 5. PRESENTATIONS */}
            {activeTab === 'presentations' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
                <div className="border-b border-[#EAF2EC] pb-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Class Presentations
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Scheduled topics, student/group assignments, and presentation dates.
                  </p>
                </div>

                {dashboard.presentations.length === 0 ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    No presentations have been scheduled yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EAF2EC]">
                    {dashboard.presentations.map((pres) => (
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
                <div className="border-b border-[#EAF2EC] pb-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Study Materials (PDF Notes)
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Lecture slides, handouts, and lab manuals uploaded by faculty.
                  </p>
                </div>

                {downloadError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                    {downloadError}
                  </p>
                )}

                {dashboard.materials.length === 0 ? (
                  <p className="text-sm text-[#4C6858] py-4">
                    No PDF lecture notes have been uploaded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EAF2EC]">
                    {dashboard.materials.map((mat) => (
                      <div
                        key={mat.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#A66F52]">
                            {getSubjectLabel(mat.subjectId)} · {formatBytes(mat.fileSizeBytes)}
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
                          onClick={() => handleDownload(mat.id, mat.fileName)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Download PDF</span>
                        </button>
                      </div>
                    ))}
                  </div>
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

            {/* 8. SEMESTER INFORMATION */}
            {activeTab === 'semesters' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-6">
                <div className="border-b border-[#EAF2EC] pb-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    BSCS Eight-Semester Structure
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Active semesters display enrolled subjects and credit hours; upcoming semesters
                    await administrative activation.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {dashboard.semesters.map((sem) => {
                    const semSubjects = dashboard.subjects.filter(
                      (s) => s.semesterNumber === sem.number,
                    );
                    const active = sem.status === 'active';
                    return (
                      <div
                        key={sem.number}
                        className={`rounded-md border p-4 space-y-2 ${
                          active
                            ? 'bg-[#EAF2EC] border-[#236641]'
                            : 'bg-[#F8F7F0] border-[#D3E0D6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#174D32]">
                            SEMESTER 0{sem.number}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              active ? 'text-[#174D32]' : 'text-[#6B7E72]'
                            }`}
                          >
                            {active ? 'Active' : 'Coming Soon'}
                          </span>
                        </div>
                        <h3 className="font-serif text-base font-bold text-[#17281F]">
                          {sem.title}
                        </h3>
                        <p className="text-xs text-[#4C6858] leading-relaxed">
                          {sem.description}
                        </p>
                        {active && semSubjects.length > 0 && (
                          <div className="pt-2 border-t border-[#C6DACB] space-y-1">
                            {semSubjects.map((sub) => (
                              <p
                                key={sub.id}
                                className="text-xs text-[#17281F] flex items-center justify-between gap-2"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <BookOpen className="w-3 h-3 text-[#174D32]" aria-hidden="true" />
                                  {sub.name}
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-[#4C6858]">
                                  {sub.creditHours} CH
                                </span>
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

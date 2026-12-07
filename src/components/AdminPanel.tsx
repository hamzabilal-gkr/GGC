import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileText,
  History,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Presentation,
  Settings,
  Shield,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  apiRequest,
  formatBytes,
  formatDate,
  readFileAsDataUrl,
  setAuthToken,
} from '../lib/api.ts';
import { CollegeEmblem } from './CollegeEmblem.tsx';
import type {
  AdminDashboardPayload,
  AuthSessionUser,
  NoticeCategory,
  PublicSiteContent,
  StudentAdminRecord,
  Subject,
} from '../types.ts';
import type { AppRoute } from './Header.tsx';

type AdminTab =
  | 'overview'
  | 'students'
  | 'subjects'
  | 'attendance'
  | 'marks'
  | 'tasks'
  | 'materials'
  | 'notices'
  | 'semesters'
  | 'content'
  | 'audit';

interface AdminPanelProps {
  emblemImageUrl?: string;
  hasAdmin: boolean;
  adminEnvConfigured: boolean;
  backendAvailable?: boolean;
  user: AuthSessionUser | null;
  onAuthenticated: (user: AuthSessionUser) => void;
  onLogout: () => void;
  onPublicDataChanged: () => void;
  onNavigate: (route: AppRoute) => void;
}

interface ConfirmDeleteState {
  label: string;
  onConfirm: () => Promise<void>;
}

export function AdminPanel({
  emblemImageUrl,
  hasAdmin,
  adminEnvConfigured,
  backendAvailable = true,
  user,
  onAuthenticated,
  onLogout,
  onPublicDataChanged,
  onNavigate,
}: AdminPanelProps) {
  // First-run claim state
  const [setupPasscode, setSetupPasscode] = useState('');
  const [setupStudentCode, setSetupStudentCode] = useState('');

  // Login state
  const [loginPasscode, setLoginPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteState | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Student form state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [stRoll, setStRoll] = useState('');
  const [stName, setStName] = useState('');
  const [stSem, setStSem] = useState(1);
  const [stSection, setStSection] = useState('A');
  const [stEmail, setStEmail] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stPin, setStPin] = useState('');
  const [stConsentDir, setStConsentDir] = useState(false);
  const [stConsentAcad, setStConsentAcad] = useState(false);

  // Subject form state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subSem, setSubSem] = useState(1);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subCredits, setSubCredits] = useState(3);
  const [subInstructor, setSubInstructor] = useState('');
  const [subDesc, setSubDesc] = useState('');

  // Attendance form state
  const [attStudentId, setAttStudentId] = useState('');
  const [attSubjectId, setAttSubjectId] = useState('');
  const [attTotal, setAttTotal] = useState(20);
  const [attPresent, setAttPresent] = useState(18);

  // Marks form state
  const [mkStudentId, setMkStudentId] = useState('');
  const [mkSubjectId, setMkSubjectId] = useState('');
  const [mkMidObt, setMkMidObt] = useState(0);
  const [mkMidMax, setMkMidMax] = useState(25);
  const [mkFinObt, setMkFinObt] = useState(0);
  const [mkFinMax, setMkFinMax] = useState(50);
  const [mkAssObt, setMkAssObt] = useState(0);
  const [mkAssMax, setMkAssMax] = useState(10);
  const [mkPresObt, setMkPresObt] = useState(0);
  const [mkPresMax, setMkPresMax] = useState(5);
  const [mkQuizObt, setMkQuizObt] = useState(0);
  const [mkQuizMax, setMkQuizMax] = useState(10);

  // Assignments & Presentations
  const [assSubjectId, setAssSubjectId] = useState('');
  const [assTitle, setAssTitle] = useState('');
  const [assDue, setAssDue] = useState('');
  const [assMarks, setAssMarks] = useState(10);
  const [assDesc, setAssDesc] = useState('');

  const [presSubjectId, setPresSubjectId] = useState('');
  const [presTopic, setPresTopic] = useState('');
  const [presGroup, setPresGroup] = useState('');
  const [presDate, setPresDate] = useState('');
  const [presMarks, setPresMarks] = useState(10);
  const [presNotes, setPresNotes] = useState('');

  // PDF Materials
  const [matSubjectId, setMatSubjectId] = useState('');
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);

  // Notices
  const [notTitle, setNotTitle] = useState('');
  const [notCategory, setNotCategory] = useState<NoticeCategory>('College');
  const [notAudience, setNotAudience] = useState<'public' | 'bscs_portal'>('public');
  const [notBody, setNotBody] = useState('');
  const [notPinned, setNotPinned] = useState(false);

  // Security
  const [newStudentCode, setNewStudentCode] = useState('');

  // Site Content Draft
  const [contentDraft, setContentDraft] = useState<PublicSiteContent | null>(null);

  const isStaff = user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  const flashSuccess = (msg: string) => {
    setErrorMessage('');
    setStatusMessage(msg);
  };

  const flashError = (err: unknown) => {
    setStatusMessage('');
    setErrorMessage(err instanceof Error ? err.message : 'Operation failed.');
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<AdminDashboardPayload>('/api/admin/dashboard');
      setData(payload);
      setContentDraft(payload.siteContent);
      if (payload.subjects.length > 0) {
        const firstSubId = payload.subjects[0].id;
        setAttSubjectId((prev) => prev || firstSubId);
        setMkSubjectId((prev) => prev || firstSubId);
        setAssSubjectId((prev) => prev || firstSubId);
        setPresSubjectId((prev) => prev || firstSubId);
        setMatSubjectId((prev) => prev || firstSubId);
      }
      if (payload.students.length > 0) {
        const firstStId = payload.students[0].id;
        setAttStudentId((prev) => prev || firstStId);
        setMkStudentId((prev) => prev || firstStId);
      }
    } catch (err) {
      flashError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isStaff) {
      void loadDashboard();
    }
  }, [isStaff]);

  const handleFirstRunSetup = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthSessionUser }>(
        '/api/auth/setup-admin',
        {
          method: 'POST',
          body: JSON.stringify({
            passcode: setupPasscode,
            studentAccessCode: setupStudentCode,
          }),
        },
      );
      setAuthToken(res.token);
      setSetupPasscode('');
      onAuthenticated(res.user);
      onPublicDataChanged();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to initialize admin passcode.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleStaffLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthSessionUser }>(
        '/api/auth/staff-login',
        {
          method: 'POST',
          body: JSON.stringify({ passcode: loginPasscode }),
        },
      );
      setAuthToken(res.token);
      setLoginPasscode('');
      onAuthenticated(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await confirmDelete.onConfirm();
      setConfirmDelete(null);
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  // --- Auth Screens ---
  if (!isStaff) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12 bg-[#F8F7F0]">
        <div className="max-w-md w-full bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <CollegeEmblem imageUrl={emblemImageUrl} size={56} />
            <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
              Website Owner Administration
            </p>
            <h1 className="font-serif text-2xl font-bold text-[#174D32]">
              {!hasAdmin && !adminEnvConfigured
                ? 'Single Owner Setup'
                : 'Owner Admin Login'}
            </h1>
            <p className="text-xs text-[#4C6858]">
              Government Graduate College Ghakhar Mandi
            </p>
          </div>

          {!backendAvailable ? (
            <div className="bg-[#EAF2EC] border border-[#236641]/30 rounded-md p-4 text-xs text-[#174D32] space-y-2">
              <p className="font-semibold">Static Hosting Mode (Admin Editing Offline)</p>
              <p className="leading-relaxed">
                This site is currently running on static hosting (such as GitHub Pages) without a
                Node.js backend. Public pages remain live, while Admin Panel authentication and
                live online content editing require deploying the repository on a Node.js host
                (e.g. Render or Railway) or setting <code className="font-mono">VITE_API_BASE_URL</code>.
              </p>
            </div>
          ) : !hasAdmin && !adminEnvConfigured ? (
            <form onSubmit={handleFirstRunSetup} className="space-y-3.5">
              <p className="text-xs text-[#2D4437] bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-3 leading-relaxed">
                Set your single-owner Admin Passcode below. Once saved, this setup locks permanently
                and only this passcode can unlock the Admin Panel.
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#17281F] mb-1">
                  Admin Passcode (min. 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupPasscode}
                  onChange={(e) => setSetupPasscode(e.target.value)}
                  placeholder="Choose your private admin passcode"
                  className="w-full px-3 py-2 text-sm border border-[#C6DACB] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17281F] mb-1">
                  Initial Shared BSCS Student Access Code (Optional)
                </label>
                <input
                  type="password"
                  value={setupStudentCode}
                  onChange={(e) => setSetupStudentCode(e.target.value)}
                  placeholder="Min. 4 characters (can also set later)"
                  className="w-full px-3 py-2 text-sm border border-[#C6DACB] rounded-md"
                />
              </div>
              {authError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-2.5">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full py-2.5 px-4 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
              >
                {submittingAuth ? 'Saving...' : 'Set Admin Passcode'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleStaffLogin} className="space-y-4">
              {user?.role === 'student' && (
                <p className="text-xs text-[#A66F52] bg-[#F8F7F0] border border-[#D3E0D6] rounded-md p-3">
                  You are currently signed in with a student session. Enter your Admin Passcode
                  below to open the Admin Panel.
                </p>
              )}

              <div>
                <label
                  htmlFor="admin-passcode-input"
                  className="block text-xs font-semibold text-[#17281F] mb-1"
                >
                  Admin Passcode
                </label>
                <input
                  id="admin-passcode-input"
                  type="password"
                  required
                  value={loginPasscode}
                  onChange={(e) => setLoginPasscode(e.target.value)}
                  placeholder="Enter admin passcode"
                  className="w-full px-3 py-2 text-sm border border-[#C6DACB] rounded-md"
                />
              </div>

              {authError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-2.5">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full py-2.5 px-4 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>{submittingAuth ? 'Verifying...' : 'Sign In with Admin Passcode'}</span>
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#EAF2EC] text-center">
            <button
              type="button"
              onClick={() => onNavigate('portal')}
              className="text-xs font-semibold text-[#174D32] hover:underline"
            >
              ← Back to BSCS Student Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Admin Operations ---
  const handleSaveStudentCode = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/student-access-code', {
        method: 'POST',
        body: JSON.stringify({ accessCode: newStudentCode }),
      });
      setNewStudentCode('');
      flashSuccess('Shared BSCS Student Portal access code updated.');
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
    }
  };

  const handleUpdatePrivacy = async (
    directoryMode: 'consented_only' | 'names_only' | 'hidden',
    recordsMode: 'pin_or_consent' | 'pin_required' | 'overview_only',
  ) => {
    try {
      await apiRequest('/api/admin/privacy', {
        method: 'PUT',
        body: JSON.stringify({ directoryMode, recordsMode }),
      });
      flashSuccess('Student record privacy settings saved.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        rollNumber: stRoll,
        fullName: stName,
        semesterNumber: stSem,
        section: stSection,
        email: stEmail,
        phone: stPhone,
        pin: stPin,
        consentDirectory: stConsentDir,
        consentAcademicDisplay: stConsentAcad,
      };
      if (editingStudentId) {
        await apiRequest(`/api/admin/students/${editingStudentId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        flashSuccess(`Updated student record for ${stName}.`);
      } else {
        await apiRequest('/api/admin/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        flashSuccess(`Added student ${stName} (${stRoll}).`);
      }
      setEditingStudentId(null);
      setStRoll('');
      setStName('');
      setStEmail('');
      setStPhone('');
      setStPin('');
      setStConsentDir(false);
      setStConsentAcad(false);
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const startEditStudent = (st: StudentAdminRecord) => {
    setEditingStudentId(st.id);
    setStRoll(st.rollNumber);
    setStName(st.fullName);
    setStSem(st.semesterNumber);
    setStSection(st.section);
    setStEmail(st.email);
    setStPhone(st.phone);
    setStPin('');
    setStConsentDir(st.consentDirectory);
    setStConsentAcad(st.consentAcademicDisplay);
  };

  const handleSaveSubject = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        semesterNumber: subSem,
        code: subCode,
        name: subName,
        creditHours: subCredits,
        instructorName: subInstructor,
        description: subDesc,
      };
      if (editingSubjectId) {
        await apiRequest(`/api/admin/subjects/${editingSubjectId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        flashSuccess(`Updated subject ${subCode}.`);
      } else {
        await apiRequest('/api/admin/subjects', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        flashSuccess(`Added subject ${subCode}.`);
      }
      setEditingSubjectId(null);
      setSubCode('');
      setSubName('');
      setSubInstructor('');
      setSubDesc('');
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
    }
  };

  const startEditSubject = (sub: Subject) => {
    setEditingSubjectId(sub.id);
    setSubSem(sub.semesterNumber);
    setSubCode(sub.code);
    setSubName(sub.name);
    setSubCredits(sub.creditHours);
    setSubInstructor(sub.instructorName);
    setSubDesc(sub.description);
  };

  const handleSaveAttendance = async (e: FormEvent) => {
    e.preventDefault();
    if (attPresent > attTotal) {
      flashError(new Error('Present classes cannot exceed total classes held.'));
      return;
    }
    try {
      await apiRequest('/api/admin/attendance', {
        method: 'POST',
        body: JSON.stringify({
          studentId: attStudentId,
          subjectId: attSubjectId,
          totalClasses: attTotal,
          presentClasses: attPresent,
        }),
      });
      flashSuccess('Attendance record saved.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handleSaveMarks = async (e: FormEvent) => {
    e.preventDefault();
    if (
      mkMidObt > mkMidMax ||
      mkFinObt > mkFinMax ||
      mkAssObt > mkAssMax ||
      mkPresObt > mkPresMax ||
      mkQuizObt > mkQuizMax
    ) {
      flashError(new Error('Obtained marks cannot exceed maximum marks for any component.'));
      return;
    }
    try {
      await apiRequest('/api/admin/marks', {
        method: 'POST',
        body: JSON.stringify({
          studentId: mkStudentId,
          subjectId: mkSubjectId,
          midtermObtained: mkMidObt,
          midtermMax: mkMidMax,
          finalObtained: mkFinObt,
          finalMax: mkFinMax,
          assignmentsObtained: mkAssObt,
          assignmentsMax: mkAssMax,
          presentationsObtained: mkPresObt,
          presentationsMax: mkPresMax,
          quizzesObtained: mkQuizObt,
          quizzesMax: mkQuizMax,
        }),
      });
      flashSuccess('Student marks saved.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreateAssignment = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/assignments', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: assSubjectId,
          title: assTitle,
          dueDate: assDue,
          totalMarks: assMarks,
          description: assDesc,
        }),
      });
      setAssTitle('');
      setAssDue('');
      setAssDesc('');
      flashSuccess('Assignment published.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreatePresentation = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/presentations', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: presSubjectId,
          topic: presTopic,
          presenterOrGroup: presGroup,
          scheduledDate: presDate,
          maxMarks: presMarks,
          notes: presNotes,
        }),
      });
      setPresTopic('');
      setPresGroup('');
      setPresDate('');
      setPresNotes('');
      flashSuccess('Presentation schedule added.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handleUploadMaterial = async (e: FormEvent) => {
    e.preventDefault();
    if (!matFile) {
      flashError(new Error('Please choose a PDF file to upload.'));
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(matFile);
      await apiRequest('/api/admin/materials', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: matSubjectId,
          title: matTitle,
          description: matDesc,
          fileName: matFile.name,
          dataUrl,
        }),
      });
      setMatTitle('');
      setMatDesc('');
      setMatFile(null);
      flashSuccess('PDF study material uploaded.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handlePublishNotice = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/notices', {
        method: 'POST',
        body: JSON.stringify({
          title: notTitle,
          category: notCategory,
          audience: notAudience,
          body: notBody,
          isPinned: notPinned,
        }),
      });
      setNotTitle('');
      setNotBody('');
      setNotPinned(false);
      flashSuccess('Announcement published.');
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
    }
  };

  const handleToggleSemester = async (num: number, nextStatus: 'active' | 'coming_soon') => {
    const sem = data?.semesters.find((s) => s.number === num);
    if (!sem) return;
    try {
      await apiRequest(`/api/admin/semesters/${num}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: nextStatus,
          title: sem.title,
          academicSession: sem.academicSession,
          description: sem.description,
        }),
      });
      flashSuccess(`Semester 0${num} updated to ${nextStatus === 'active' ? 'Active' : 'Coming Soon'}.`);
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
    }
  };

  const handleUploadSiteImage = async (
    e: ChangeEvent<HTMLInputElement>,
    field: 'principalPhotoUrl' | 'emblemImageUrl',
  ) => {
    const file = e.target.files?.[0];
    if (!file || !contentDraft) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiRequest<{ url: string }>('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      setContentDraft({ ...contentDraft, [field]: res.url });
      flashSuccess('Image uploaded. Click "Save Website Content" to publish.');
    } catch (err) {
      flashError(err);
    }
  };

  const handleSaveSiteContent = async (e: FormEvent) => {
    e.preventDefault();
    if (!contentDraft) return;
    try {
      await apiRequest('/api/admin/site-content', {
        method: 'PUT',
        body: JSON.stringify(contentDraft),
      });
      flashSuccess('College website content and placeholders updated.');
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
    }
  };

  const adminTabs: { id: AdminTab; label: string; icon: typeof Users; adminOnly?: boolean }[] = [
    { id: 'overview', label: 'Security & Privacy', icon: Shield },
    { id: 'students', label: 'Students', icon: Users },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'attendance', label: 'Attendance', icon: CheckCircle2 },
    { id: 'marks', label: 'Marks & Results', icon: Award },
    { id: 'tasks', label: 'Assignments & Pres.', icon: ClipboardList },
    { id: 'materials', label: 'PDF Notes', icon: FileText },
    { id: 'notices', label: 'Announcements', icon: Megaphone },
    { id: 'semesters', label: 'Semesters (01–08)', icon: Layers, adminOnly: true },
    { id: 'content', label: 'Website Content', icon: Settings },
    { id: 'audit', label: 'Audit Log', icon: History },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Admin Header */}
      <div className="bg-white border border-[#D3E0D6] rounded-md px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A66F52]">
            Single-Owner Administration Console
          </p>
          <h1 className="font-serif text-2xl font-bold text-[#174D32]">
            GGC Ghakhar Mandi — BSCS Admin Panel
          </h1>
          <p className="text-xs text-[#4C6858]">
            Signed in as <span className="font-semibold text-[#17281F]">{user?.name}</span> (
            {user?.email})
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('portal')}
            className="px-3.5 py-2 rounded-md border border-[#174D32] text-[#174D32] hover:bg-[#EAF2EC] text-xs font-semibold"
          >
            View Student Portal
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#174D32] text-white hover:bg-[#236641] text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="bg-[#EAF2EC] border border-[#236641] rounded-md px-4 py-3 text-sm text-[#174D32] flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-700 flex items-center justify-between">
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white border border-[#D3E0D6] rounded-md p-10 text-center text-sm text-[#4C6858]">
          Loading administrative workspace...
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar */}
          <aside className="lg:col-span-3 bg-white border border-[#D3E0D6] rounded-md p-3 space-y-1">
            {adminTabs
              .filter((t) => !t.adminOnly || isAdmin)
              .map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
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

          {/* Main Admin Tab Area */}
          <div className="lg:col-span-9 space-y-6">
            {/* SECURITY & PRIVACY */}
            {tab === 'overview' && (
              <div className="space-y-6">
                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Shared BSCS Student Portal Access Code
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Status:{' '}
                    <span className="font-semibold text-[#174D32]">
                      {data.studentCodeConfigured
                        ? 'Configured & Active (Hashed on Server)'
                        : 'Not Yet Configured — Set below to open Student Portal'}
                    </span>
                  </p>
                  {isAdmin ? (
                    <form onSubmit={handleSaveStudentCode} className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={newStudentCode}
                        onChange={(e) => setNewStudentCode(e.target.value)}
                        placeholder="Enter new shared BSCS student access code (min 4 chars)"
                        className="flex-1 px-3 py-2 text-sm border border-[#C6DACB] rounded-md"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold whitespace-nowrap"
                      >
                        Save Access Code
                      </button>
                    </form>
                  ) : (
                    <p className="text-xs text-[#4C6858]">
                      Only an Administrator account can modify the shared Student Portal access code.
                    </p>
                  )}
                </section>

                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Student Record Privacy & Consent Controls
                  </h2>
                  <p className="text-xs text-[#4C6858] leading-relaxed">
                    Control what students see after entering the shared class code. Individual
                    marks and attendance remain private by default unless students verify with
                    their personal PIN or provide explicit consent.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Student Directory Visibility
                      </label>
                      <select
                        disabled={!isAdmin}
                        value={data.privacy.directoryMode}
                        onChange={(e) =>
                          void handleUpdatePrivacy(
                            e.target.value as 'consented_only' | 'names_only' | 'hidden',
                            data.privacy.recordsMode,
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                      >
                        <option value="consented_only">Consented Students Only (Default)</option>
                        <option value="names_only">All Roll Numbers & Names (No Email/Phone)</option>
                        <option value="hidden">Hidden from Shared Portal</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Individual Marks & Attendance Policy
                      </label>
                      <select
                        disabled={!isAdmin}
                        value={data.privacy.recordsMode}
                        onChange={(e) =>
                          void handleUpdatePrivacy(
                            data.privacy.directoryMode,
                            e.target.value as 'pin_or_consent' | 'pin_required' | 'overview_only',
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                      >
                        <option value="pin_or_consent">
                          Personal Roll+PIN Verification OR Student Consent
                        </option>
                        <option value="pin_required">Strictly Personal Roll+PIN Required</option>
                        <option value="overview_only">Class Averages Only</option>
                      </select>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* STUDENTS CRUD */}
            {tab === 'students' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveStudent}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-xl font-bold text-[#174D32]">
                      {editingStudentId ? 'Edit Student Record' : 'Add BSCS Student'}
                    </h2>
                    {editingStudentId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStudentId(null);
                          setStRoll('');
                          setStName('');
                          setStPin('');
                        }}
                        className="text-xs text-[#A66F52] underline"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={stRoll}
                      onChange={(e) => setStRoll(e.target.value)}
                      placeholder="Roll Number (e.g. BSCS-26-01)"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      required
                      value={stName}
                      onChange={(e) => setStName(e.target.value)}
                      placeholder="Full Name"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <div className="flex gap-2">
                      <select
                        value={stSem}
                        onChange={(e) => setStSem(Number(e.target.value))}
                        className="flex-1 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                      >
                        {data.semesters.map((s) => (
                          <option key={s.number} value={s.number}>
                            Sem 0{s.number}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={stSection}
                        onChange={(e) => setStSection(e.target.value)}
                        placeholder="Sec"
                        className="w-16 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                    <input
                      type="email"
                      value={stEmail}
                      onChange={(e) => setStEmail(e.target.value)}
                      placeholder="Email (Private, Admin Only)"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      value={stPhone}
                      onChange={(e) => setStPhone(e.target.value)}
                      placeholder="Phone (Private, Admin Only)"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="password"
                      value={stPin}
                      onChange={(e) => setStPin(e.target.value)}
                      placeholder={editingStudentId ? 'New Student PIN (optional)' : 'Student PIN (min 4 chars)'}
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                  </div>

                  <div className="flex flex-wrap gap-5 text-xs text-[#2D4437]">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stConsentDir}
                        onChange={(e) => setStConsentDir(e.target.checked)}
                        className="accent-[#174D32]"
                      />
                      <span>Student consents to appear in Portal Directory</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stConsentAcad}
                        onChange={(e) => setStConsentAcad(e.target.checked)}
                        className="accent-[#174D32]"
                      />
                      <span>Student consents to show academic marks/attendance in class list</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                  >
                    {editingStudentId ? 'Update Student' : 'Add Student Record'}
                  </button>
                </form>

                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4">
                  <h3 className="font-serif text-lg font-bold text-[#174D32]">
                    Enrolled Students ({data.students.length})
                  </h3>
                  {data.students.length === 0 ? (
                    <p className="text-sm text-[#4C6858]">No students added yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                            <th className="py-2 pr-3">Roll No.</th>
                            <th className="py-2 pr-3">Name</th>
                            <th className="py-2 pr-3">Sem / Sec</th>
                            <th className="py-2 pr-3">PIN / Consent</th>
                            <th className="py-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EAF2EC]">
                          {data.students.map((st) => (
                            <tr key={st.id}>
                              <td className="py-2.5 pr-3 font-mono text-xs text-[#174D32]">
                                {st.rollNumber}
                              </td>
                              <td className="py-2.5 pr-3 font-medium">{st.fullName}</td>
                              <td className="py-2.5 pr-3 text-xs text-[#4C6858]">
                                Sem 0{st.semesterNumber} · {st.section}
                              </td>
                              <td className="py-2.5 pr-3 text-xs text-[#4C6858]">
                                {st.hasPin ? 'PIN Set' : 'No PIN'} ·{' '}
                                {st.consentDirectory ? 'Dir OK' : 'Dir Private'}
                              </td>
                              <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => startEditStudent(st)}
                                  className="text-xs font-semibold text-[#174D32] hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      label: `student ${st.fullName} (${st.rollNumber}) and all linked attendance/marks`,
                                      onConfirm: () =>
                                        apiRequest(`/api/admin/students/${st.id}`, {
                                          method: 'DELETE',
                                        }),
                                    })
                                  }
                                  className="text-xs font-semibold text-red-700 hover:underline"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* SUBJECTS */}
            {tab === 'subjects' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveSubject}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-xl font-bold text-[#174D32]">
                      {editingSubjectId ? 'Edit Subject' : 'Add BSCS Subject'}
                    </h2>
                    {editingSubjectId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubjectId(null);
                          setSubCode('');
                          setSubName('');
                        }}
                        className="text-xs text-[#A66F52] underline"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={subSem}
                      onChange={(e) => setSubSem(Number(e.target.value))}
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                    >
                      {data.semesters.map((s) => (
                        <option key={s.number} value={s.number}>
                          Semester 0{s.number}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={subCode}
                      onChange={(e) => setSubCode(e.target.value)}
                      placeholder="Course Code (e.g. CS-101)"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="number"
                      min={1}
                      max={6}
                      required
                      value={subCredits}
                      onChange={(e) => setSubCredits(Number(e.target.value))}
                      placeholder="Credit Hours"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      required
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      placeholder="Subject Title"
                      className="sm:col-span-2 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      value={subInstructor}
                      onChange={(e) => setSubInstructor(e.target.value)}
                      placeholder="Instructor Name"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <textarea
                      rows={2}
                      value={subDesc}
                      onChange={(e) => setSubDesc(e.target.value)}
                      placeholder="Brief course outline..."
                      className="sm:col-span-3 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                  >
                    {editingSubjectId ? 'Update Subject' : 'Add Subject'}
                  </button>
                </form>

                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-3">
                  <h3 className="font-serif text-lg font-bold text-[#174D32]">
                    Subjects Catalog ({data.subjects.length})
                  </h3>
                  <div className="divide-y divide-[#EAF2EC]">
                    {data.subjects.map((sub) => (
                      <div
                        key={sub.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#17281F]">
                            <span className="font-mono text-xs text-[#174D32] mr-2">
                              Sem 0{sub.semesterNumber} · {sub.code}
                            </span>
                            {sub.name}
                          </p>
                          <p className="text-xs text-[#4C6858]">
                            {sub.creditHours} Cr. Hrs · {sub.instructorName}
                          </p>
                        </div>
                        <div className="space-x-3 text-xs shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditSubject(sub)}
                            className="font-semibold text-[#174D32] hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                label: `subject ${sub.code} (${sub.name})`,
                                onConfirm: () =>
                                  apiRequest(`/api/admin/subjects/${sub.id}`, {
                                    method: 'DELETE',
                                  }),
                              })
                            }
                            className="font-semibold text-red-700 hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* ATTENDANCE */}
            {tab === 'attendance' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveAttendance}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Record or Update Student Attendance
                  </h2>
                  {data.students.length === 0 ? (
                    <p className="text-sm text-[#4C6858]">
                      Add at least one student first before recording attendance.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <select
                          required
                          value={attStudentId}
                          onChange={(e) => setAttStudentId(e.target.value)}
                          className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                        >
                          {data.students.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.rollNumber} — {st.fullName}
                            </option>
                          ))}
                        </select>
                        <select
                          required
                          value={attSubjectId}
                          onChange={(e) => setAttSubjectId(e.target.value)}
                          className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                        >
                          {data.subjects.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.code} — {sub.name}
                            </option>
                          ))}
                        </select>
                        <div>
                          <label className="block text-[11px] text-[#4C6858] mb-0.5">
                            Total Classes
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            required
                            value={attTotal}
                            onChange={(e) => setAttTotal(Number(e.target.value))}
                            className="w-full px-3 py-1.5 text-sm border border-[#D3E0D6] rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#4C6858] mb-0.5">
                            Present Classes
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={attTotal}
                            required
                            value={attPresent}
                            onChange={(e) => setAttPresent(Number(e.target.value))}
                            className="w-full px-3 py-1.5 text-sm border border-[#D3E0D6] rounded-md"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                      >
                        Save Attendance
                      </button>
                    </>
                  )}
                </form>

                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-3">
                  <h3 className="font-serif text-lg font-bold text-[#174D32]">
                    Recorded Attendance ({data.attendance.length})
                  </h3>
                  {data.attendance.length === 0 ? (
                    <p className="text-sm text-[#4C6858]">No attendance records entered yet.</p>
                  ) : (
                    <div className="divide-y divide-[#EAF2EC] text-sm">
                      {data.attendance.map((att) => {
                        const st = data.students.find((s) => s.id === att.studentId);
                        const sub = data.subjects.find((s) => s.id === att.subjectId);
                        const pct =
                          att.totalClasses > 0
                            ? Math.round((att.presentClasses / att.totalClasses) * 1000) / 10
                            : 0;
                        return (
                          <div key={att.id} className="py-2.5 flex items-center justify-between gap-4">
                            <div>
                              <span className="font-medium text-[#17281F]">
                                {st ? `${st.rollNumber} — ${st.fullName}` : att.studentId}
                              </span>
                              <span className="text-xs text-[#4C6858] ml-2">
                                ({sub ? sub.code : att.subjectId})
                              </span>
                            </div>
                            <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
                              <span>
                                {att.presentClasses}/{att.totalClasses} ({pct}%)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    label: 'this attendance record',
                                    onConfirm: () =>
                                      apiRequest(`/api/admin/attendance/${att.id}`, {
                                        method: 'DELETE',
                                      }),
                                  })
                                }
                                className="text-red-700 hover:underline font-sans font-semibold"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* MARKS */}
            {tab === 'marks' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveMarks}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Upload or Update Student Marks
                  </h2>
                  {data.students.length === 0 ? (
                    <p className="text-sm text-[#4C6858]">
                      Add students before entering assessment marks.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select
                          required
                          value={mkStudentId}
                          onChange={(e) => setMkStudentId(e.target.value)}
                          className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                        >
                          {data.students.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.rollNumber} — {st.fullName}
                            </option>
                          ))}
                        </select>
                        <select
                          required
                          value={mkSubjectId}
                          onChange={(e) => setMkSubjectId(e.target.value)}
                          className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                        >
                          {data.subjects.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.code} — {sub.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                        <div className="space-y-1">
                          <p className="font-semibold text-[#17281F]">Midterm (Obt / Max)</p>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min={0}
                              value={mkMidObt}
                              onChange={(e) => setMkMidObt(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded"
                            />
                            <input
                              type="number"
                              min={0}
                              value={mkMidMax}
                              onChange={(e) => setMkMidMax(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded bg-[#F8F7F0]"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <p className="font-semibold text-[#17281F]">Final (Obt / Max)</p>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min={0}
                              value={mkFinObt}
                              onChange={(e) => setMkFinObt(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded"
                            />
                            <input
                              type="number"
                              min={0}
                              value={mkFinMax}
                              onChange={(e) => setMkFinMax(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded bg-[#F8F7F0]"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <p className="font-semibold text-[#17281F]">Assignments</p>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min={0}
                              value={mkAssObt}
                              onChange={(e) => setMkAssObt(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded"
                            />
                            <input
                              type="number"
                              min={0}
                              value={mkAssMax}
                              onChange={(e) => setMkAssMax(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded bg-[#F8F7F0]"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <p className="font-semibold text-[#17281F]">Presentations</p>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min={0}
                              value={mkPresObt}
                              onChange={(e) => setMkPresObt(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded"
                            />
                            <input
                              type="number"
                              min={0}
                              value={mkPresMax}
                              onChange={(e) => setMkPresMax(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded bg-[#F8F7F0]"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <p className="font-semibold text-[#17281F]">Quizzes</p>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              min={0}
                              value={mkQuizObt}
                              onChange={(e) => setMkQuizObt(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded"
                            />
                            <input
                              type="number"
                              min={0}
                              value={mkQuizMax}
                              onChange={(e) => setMkQuizMax(Number(e.target.value))}
                              className="w-1/2 px-2 py-1.5 border border-[#D3E0D6] rounded bg-[#F8F7F0]"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                      >
                        Save Marks Record
                      </button>
                    </>
                  )}
                </form>

                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-3">
                  <h3 className="font-serif text-lg font-bold text-[#174D32]">
                    Saved Marks ({data.marks.length})
                  </h3>
                  {data.marks.length === 0 ? (
                    <p className="text-sm text-[#4C6858]">No marks entered yet.</p>
                  ) : (
                    <div className="divide-y divide-[#EAF2EC] text-sm">
                      {data.marks.map((m) => {
                        const st = data.students.find((s) => s.id === m.studentId);
                        const sub = data.subjects.find((s) => s.id === m.subjectId);
                        const obt =
                          m.midtermObtained +
                          m.finalObtained +
                          m.assignmentsObtained +
                          m.presentationsObtained +
                          m.quizzesObtained;
                        const max =
                          m.midtermMax +
                          m.finalMax +
                          m.assignmentsMax +
                          m.presentationsMax +
                          m.quizzesMax;
                        return (
                          <div key={m.id} className="py-2.5 flex items-center justify-between gap-4">
                            <div>
                              <span className="font-medium">
                                {st ? `${st.rollNumber} — ${st.fullName}` : m.studentId}
                              </span>
                              <span className="text-xs text-[#4C6858] ml-2">
                                ({sub ? sub.code : m.subjectId})
                              </span>
                            </div>
                            <div className="flex items-center gap-4 text-xs">
                              <span className="font-mono tabular-nums font-bold text-[#174D32]">
                                {obt} / {max}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    label: 'this marks entry',
                                    onConfirm: () =>
                                      apiRequest(`/api/admin/marks/${m.id}`, {
                                        method: 'DELETE',
                                      }),
                                  })
                                }
                                className="text-red-700 font-semibold hover:underline"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ASSIGNMENTS & PRESENTATIONS */}
            {tab === 'tasks' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <form
                    onSubmit={handleCreateAssignment}
                    className="bg-white border border-[#D3E0D6] rounded-md p-5 space-y-3"
                  >
                    <h2 className="font-serif text-lg font-bold text-[#174D32]">
                      Add Assignment
                    </h2>
                    <select
                      required
                      value={assSubjectId}
                      onChange={(e) => setAssSubjectId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                    >
                      {data.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code} — {sub.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={assTitle}
                      onChange={(e) => setAssTitle(e.target.value)}
                      placeholder="Assignment Title"
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <div className="flex gap-2">
                      <input
                        type="date"
                        required
                        value={assDue}
                        onChange={(e) => setAssDue(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                      />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={assMarks}
                        onChange={(e) => setAssMarks(Number(e.target.value))}
                        placeholder="Marks"
                        className="w-24 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={assDesc}
                      onChange={(e) => setAssDesc(e.target.value)}
                      placeholder="Instructions..."
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-md bg-[#174D32] text-white text-sm font-semibold"
                    >
                      Publish Assignment
                    </button>
                  </form>

                  <div className="bg-white border border-[#D3E0D6] rounded-md p-5 space-y-2">
                    <h3 className="font-serif text-base font-bold text-[#174D32]">
                      Assignments ({data.assignments.length})
                    </h3>
                    {data.assignments.map((a) => (
                      <div
                        key={a.id}
                        className="py-2 border-b border-[#EAF2EC] flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#17281F]">{a.title}</p>
                          <p className="text-[#4C6858]">Due {a.dueDate}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `assignment "${a.title}"`,
                              onConfirm: () =>
                                apiRequest(`/api/admin/assignments/${a.id}`, {
                                  method: 'DELETE',
                                }),
                            })
                          }
                          className="text-red-700 font-semibold hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <form
                    onSubmit={handleCreatePresentation}
                    className="bg-white border border-[#D3E0D6] rounded-md p-5 space-y-3"
                  >
                    <h2 className="font-serif text-lg font-bold text-[#174D32]">
                      Add Presentation Record
                    </h2>
                    <select
                      required
                      value={presSubjectId}
                      onChange={(e) => setPresSubjectId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                    >
                      {data.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code} — {sub.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={presTopic}
                      onChange={(e) => setPresTopic(e.target.value)}
                      placeholder="Presentation Topic"
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      required
                      value={presGroup}
                      onChange={(e) => setPresGroup(e.target.value)}
                      placeholder="Presenter Name or Roll No. Group"
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <div className="flex gap-2">
                      <input
                        type="date"
                        required
                        value={presDate}
                        onChange={(e) => setPresDate(e.target.value)}
                        className="flex-1 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                      />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={presMarks}
                        onChange={(e) => setPresMarks(Number(e.target.value))}
                        className="w-24 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={presNotes}
                      onChange={(e) => setPresNotes(e.target.value)}
                      placeholder="Evaluation notes..."
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-md bg-[#174D32] text-white text-sm font-semibold"
                    >
                      Add Presentation
                    </button>
                  </form>

                  <div className="bg-white border border-[#D3E0D6] rounded-md p-5 space-y-2">
                    <h3 className="font-serif text-base font-bold text-[#174D32]">
                      Presentations ({data.presentations.length})
                    </h3>
                    {data.presentations.map((p) => (
                      <div
                        key={p.id}
                        className="py-2 border-b border-[#EAF2EC] flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#17281F]">{p.topic}</p>
                          <p className="text-[#4C6858]">
                            {p.presenterOrGroup} · {p.scheduledDate}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `presentation "${p.topic}"`,
                              onConfirm: () =>
                                apiRequest(`/api/admin/presentations/${p.id}`, {
                                  method: 'DELETE',
                                }),
                            })
                          }
                          className="text-red-700 font-semibold hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* PDF STUDY MATERIALS */}
            {tab === 'materials' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleUploadMaterial}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Upload PDF Lecture Notes
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      required
                      value={matSubjectId}
                      onChange={(e) => setMatSubjectId(e.target.value)}
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                    >
                      {data.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code} — {sub.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={matTitle}
                      onChange={(e) => setMatTitle(e.target.value)}
                      placeholder="Lecture / Handout Title"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      value={matDesc}
                      onChange={(e) => setMatDesc(e.target.value)}
                      placeholder="Short description (optional)"
                      className="sm:col-span-2 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Select PDF File (Max 10 MB)
                      </label>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        required
                        onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                        className="text-sm text-[#4C6858]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>Upload PDF Notes</span>
                  </button>
                </form>

                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-3">
                  <h3 className="font-serif text-lg font-bold text-[#174D32]">
                    Uploaded PDF Materials ({data.materials.length})
                  </h3>
                  {data.materials.length === 0 ? (
                    <p className="text-sm text-[#4C6858]">No PDF files uploaded yet.</p>
                  ) : (
                    <div className="divide-y divide-[#EAF2EC]">
                      {data.materials.map((m) => (
                        <div key={m.id} className="py-3 flex items-center justify-between text-sm">
                          <div>
                            <p className="font-semibold text-[#17281F]">{m.title}</p>
                            <p className="text-xs text-[#4C6858]">
                              {m.fileName} · {formatBytes(m.fileSizeBytes)} · Uploaded{' '}
                              {formatDate(m.uploadedAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                label: `PDF "${m.title}"`,
                                onConfirm: () =>
                                  apiRequest(`/api/admin/materials/${m.id}`, {
                                    method: 'DELETE',
                                  }),
                              })
                            }
                            className="text-xs font-semibold text-red-700 hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* NOTICES */}
            {tab === 'notices' && (
              <div className="space-y-6">
                <form
                  onSubmit={handlePublishNotice}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Publish Notice or Class Announcement
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={notTitle}
                      onChange={(e) => setNotTitle(e.target.value)}
                      placeholder="Announcement Title"
                      className="sm:col-span-3 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <select
                      value={notCategory}
                      onChange={(e) => setNotCategory(e.target.value as NoticeCategory)}
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                    >
                      <option value="College">College Notification</option>
                      <option value="UOG">UOG Notification</option>
                      <option value="Examination">Examination Update</option>
                      <option value="Holiday">Holiday Announcement</option>
                      <option value="Academic">Academic Notice</option>
                      <option value="BSCS Class">BSCS Class Notice</option>
                    </select>
                    <select
                      value={notAudience}
                      onChange={(e) =>
                        setNotAudience(e.target.value as 'public' | 'bscs_portal')
                      }
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md bg-white"
                    >
                      <option value="public">Public Website Notice Board</option>
                      <option value="bscs_portal">BSCS Student Portal Only</option>
                    </select>
                    <label className="inline-flex items-center gap-2 text-xs text-[#2D4437] px-2">
                      <input
                        type="checkbox"
                        checked={notPinned}
                        onChange={(e) => setNotPinned(e.target.checked)}
                        className="accent-[#174D32]"
                      />
                      <span>Pin Announcement</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={notBody}
                      onChange={(e) => setNotBody(e.target.value)}
                      placeholder="Full announcement text..."
                      className="sm:col-span-3 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                  >
                    Publish Announcement
                  </button>
                </form>

                <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-3">
                  <h3 className="font-serif text-lg font-bold text-[#174D32]">
                    Published Notices ({data.notices.length})
                  </h3>
                  <div className="divide-y divide-[#EAF2EC]">
                    {data.notices.map((n) => (
                      <div key={n.id} className="py-3 flex items-start justify-between gap-4">
                        <div className="space-y-0.5">
                          <p className="text-xs text-[#A66F52] font-semibold">
                            {n.category} · {n.audience === 'public' ? 'Public Board' : 'BSCS Portal'} ·{' '}
                            {formatDate(n.publishedAt)}
                          </p>
                          <p className="text-sm font-bold text-[#17281F]">{n.title}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `notice "${n.title}"`,
                              onConfirm: () =>
                                apiRequest(`/api/admin/notices/${n.id}`, { method: 'DELETE' }),
                            })
                          }
                          className="text-xs font-semibold text-red-700 hover:underline shrink-0"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* SEMESTERS (Admin only) */}
            {tab === 'semesters' && isAdmin && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    BSCS Eight-Semester Management
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Activate or mark upcoming BSCS semesters as Coming Soon without rebuilding the
                    application.
                  </p>
                </div>

                <div className="divide-y divide-[#EAF2EC]">
                  {data.semesters.map((sem) => {
                    const isActive = sem.status === 'active';
                    return (
                      <div
                        key={sem.number}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#17281F]">{sem.title}</p>
                          <p className="text-xs text-[#4C6858]">{sem.academicSession}</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`text-xs font-semibold ${
                              isActive ? 'text-[#174D32]' : 'text-[#6B7E72]'
                            }`}
                          >
                            {isActive ? 'Active' : 'Coming Soon'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleSemester(
                                sem.number,
                                isActive ? 'coming_soon' : 'active',
                              )
                            }
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                              isActive
                                ? 'border border-[#D3E0D6] text-[#2D4437] hover:bg-[#F8F7F0]'
                                : 'bg-[#174D32] text-white hover:bg-[#236641]'
                            }`}
                          >
                            {isActive ? 'Set Coming Soon' : 'Activate Semester'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* WEBSITE CONTENT & PLACEHOLDERS */}
            {tab === 'content' && contentDraft && (
              <form
                onSubmit={handleSaveSiteContent}
                className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-6"
              >
                <div className="border-b border-[#EAF2EC] pb-3">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Edit College Content & Official Verification
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Replace editable placeholders with verified college details, upload the official
                    prospectus emblem, or upload the Principal&apos;s photograph.
                  </p>
                </div>

                {/* Principal Section */}
                <div className="space-y-3 border-b border-[#EAF2EC] pb-5">
                  <h3 className="font-serif text-base font-bold text-[#174D32]">
                    Principal&apos;s Message & Photograph
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={contentDraft.principalName}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, principalName: e.target.value })
                      }
                      placeholder="Principal's Official Name"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      value={contentDraft.principalDesignation}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, principalDesignation: e.target.value })
                      }
                      placeholder="Designation"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <textarea
                      rows={3}
                      value={contentDraft.principalMessage}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, principalMessage: e.target.value })
                      }
                      className="sm:col-span-2 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <div>
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Upload Official Principal Photo (PNG/JPG/WEBP)
                      </label>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleUploadSiteImage(e, 'principalPhotoUrl')}
                        className="text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Upload Official Prospectus Emblem (PNG/JPG/WEBP)
                      </label>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleUploadSiteImage(e, 'emblemImageUrl')}
                        className="text-xs"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#2D4437]">
                    <input
                      type="checkbox"
                      checked={contentDraft.principalVerified}
                      onChange={(e) =>
                        setContentDraft({
                          ...contentDraft,
                          principalVerified: e.target.checked,
                        })
                      }
                      className="accent-[#174D32]"
                    />
                    <span>Mark Principal&apos;s name & message as officially verified</span>
                  </label>
                </div>

                {/* Contact & College Profile */}
                <div className="space-y-3 border-b border-[#EAF2EC] pb-5">
                  <h3 className="font-serif text-base font-bold text-[#174D32]">
                    Contact & Institution Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={contentDraft.telephone}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, telephone: e.target.value })
                      }
                      placeholder="Verified College Telephone"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      value={contentDraft.email}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, email: e.target.value })
                      }
                      placeholder="Official College Email"
                      className="px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <input
                      type="text"
                      value={contentDraft.officeHours}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, officeHours: e.target.value })
                      }
                      placeholder="Office Hours"
                      className="sm:col-span-2 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <textarea
                      rows={3}
                      value={contentDraft.collegeHistory}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, collegeHistory: e.target.value })
                      }
                      placeholder="College History"
                      className="sm:col-span-2 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#2D4437]">
                    <input
                      type="checkbox"
                      checked={contentDraft.telephoneVerified}
                      onChange={(e) =>
                        setContentDraft({
                          ...contentDraft,
                          telephoneVerified: e.target.checked,
                        })
                      }
                      className="accent-[#174D32]"
                    />
                    <span>Telephone number officially verified</span>
                  </label>
                </div>

                {/* Admissions & Rules */}
                <div className="space-y-4">
                  <h3 className="font-serif text-base font-bold text-[#174D32]">
                    Admissions & Rules Placeholders
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Admission Schedule
                      </label>
                      <textarea
                        rows={2}
                        value={contentDraft.admissions.schedule}
                        onChange={(e) =>
                          setContentDraft({
                            ...contentDraft,
                            admissions: {
                              ...contentDraft.admissions,
                              schedule: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Fee Structure</label>
                      <textarea
                        rows={2}
                        value={contentDraft.admissions.feeStructure}
                        onChange={(e) =>
                          setContentDraft({
                            ...contentDraft,
                            admissions: {
                              ...contentDraft.admissions,
                              feeStructure: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Eligibility Criteria
                      </label>
                      <textarea
                        rows={2}
                        value={contentDraft.admissions.eligibility}
                        onChange={(e) =>
                          setContentDraft({
                            ...contentDraft,
                            admissions: {
                              ...contentDraft.admissions,
                              eligibility: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Attendance Rules
                      </label>
                      <textarea
                        rows={2}
                        value={contentDraft.rules.attendance}
                        onChange={(e) =>
                          setContentDraft({
                            ...contentDraft,
                            rules: {
                              ...contentDraft.rules,
                              attendance: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-5 text-xs">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={contentDraft.admissions.verified}
                        onChange={(e) =>
                          setContentDraft({
                            ...contentDraft,
                            admissions: {
                              ...contentDraft.admissions,
                              verified: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#174D32]"
                      />
                      <span>Admissions Information Verified</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={contentDraft.rules.verified}
                        onChange={(e) =>
                          setContentDraft({
                            ...contentDraft,
                            rules: {
                              ...contentDraft.rules,
                              verified: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#174D32]"
                      />
                      <span>Rules & Regulations Verified</span>
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                >
                  Save Website Content
                </button>
              </form>
            )}

            {/* AUDIT LOG */}
            {tab === 'audit' && (
              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Academic & Administrative Audit Log
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Chronological record of who created, modified, or deleted academic records.
                  </p>
                </div>

                {data.auditLogs.length === 0 ? (
                  <p className="text-sm text-[#4C6858]">No audit entries recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                          <th className="py-2 pr-3 font-semibold">Timestamp</th>
                          <th className="py-2 pr-3 font-semibold">Actor</th>
                          <th className="py-2 pr-3 font-semibold">Action</th>
                          <th className="py-2 font-semibold">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAF2EC]">
                        {data.auditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="py-2.5 pr-3 font-mono text-xs text-[#4C6858] whitespace-nowrap">
                              {formatDate(log.timestamp)}
                            </td>
                            <td className="py-2.5 pr-3 text-xs">
                              <span className="font-semibold text-[#17281F]">{log.actorName}</span>
                              <span className="text-[#6B7E72] block">{log.actorEmail}</span>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-xs text-[#174D32] whitespace-nowrap">
                              {log.action}
                            </td>
                            <td className="py-2.5 text-xs text-[#2D4437]">{log.targetSummary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      ) : null}

      {/* Confirmation Modal Before Any Deletion */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#D3E0D6] rounded-md max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-2 text-red-700 font-semibold text-sm">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Confirm Deletion</span>
            </div>
            <p className="text-sm text-[#17281F] leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold">{confirmDelete.label}</span>? This action will be
              recorded in the audit log.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-md border border-[#D3E0D6] text-sm font-medium text-[#17281F]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void executeConfirmedDelete()}
                className="px-4 py-2 rounded-md bg-red-700 hover:bg-red-800 text-white text-sm font-semibold"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

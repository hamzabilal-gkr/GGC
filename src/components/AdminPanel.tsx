import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  History,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Settings,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { formatBytes, formatDate, readFileAsDataUrl } from '../lib/api.ts';
import {
  bulkImportStudents,
  createAssignmentRecord,
  createMaterialRecord,
  createNoticeRecord,
  createPresentationRecord,
  deleteAssignmentRecord,
  deleteAssignmentSubmission,
  deleteMarksRecord,
  deleteMaterialRecord,
  deleteNoticeRecord,
  deletePresentationRecord,
  deleteStudentRecord,
  deleteSubjectRecord,
  loadAdminDashboard,
  saveAttendanceSheetConfig,
  saveMarksRecord,
  saveSiteContentRecord,
  saveStudentRecord,
  saveSubjectRecord,
  signInAdminWithPasscode,
  updateSemesterStatus,
  updateStudentPortalAccessCode,
} from '../lib/firestoreApi.ts';
import { CollegeEmblem } from './CollegeEmblem.tsx';
import type {
  AdminDashboardPayload,
  AssignmentSubmissionMode,
  AuthSessionUser,
  NoticeCategory,
  PublicSiteContent,
  StudentAdminRecord,
  Subject,
} from '../types.ts';
import type { AppRoute } from './Header.tsx';

type AdminTab =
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
  authReady: boolean;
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

const DEFAULT_BSCS_ROSTER = [
  '1\tAzaam Ali',
  '2\tM. Sanan',
  '3\tAbdullah Khan',
  '4\tM. Hamza',
  '5\tM. Izzan',
  '6\tMusa Fiaz',
  '7\tM. Hashir',
  '8\tAmeer Hamza',
  '9\tZain ul Hassan',
  '10\tM. Hurr',
  '11\tM. Khalil Asghar',
  '12\tM. Talha',
  '13\tInamullah',
  '14\tSaad Hakeem',
  '15\tEsha Faisal',
  '16\tMalaika Mudassir',
  '17\tMaleeha Amjad',
  '18\tAiza Amjad',
  '19\tMishal Asif',
  '20\tSaba Bibi',
  '21\tZahra Irfan',
  '22\tNoor Fatima',
  '23\tMaham Shoukat',
  '24\tZenia Kanwal',
  '25\tAmina Azhar',
  '26\tMomina Hameed',
  '27\tHadia Noor',
  '28\tAyesha Afzal',
  '29\tMehak Amin',
  '30\tSamra Akram',
  '31\tUswa Nadeem',
  '32\tNoor-ul-ain',
  '33\tMajida Naseer',
  '34\tAleena Shehzadi',
  '35\tAbeer Fatima',
  '36\tMerab Sana',
  '37\tWasia Ahsan',
  '38\tAleena Yousaf',
  '39\tMehreen Arif',
  '40\tFatima Qaiser',
].join('\n');

function parseBulkStudentLines(raw: string): Array<{ rollNumber: string; fullName: string }> {
  const rows: Array<{ rollNumber: string; fullName: string }> = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let roll = '';
    let name = '';
    if (trimmed.includes('\t')) {
      const [first, ...rest] = trimmed.split('\t');
      roll = first.trim();
      name = rest.join(' ').trim();
    } else if (trimmed.includes(',')) {
      const [first, ...rest] = trimmed.split(',');
      roll = first.trim();
      name = rest.join(',').trim();
    } else {
      const m = trimmed.match(/^([^\s\-–—|:]+)\s*[\-–—|:.]?\s+(.+)$/);
      if (m) {
        roll = m[1].trim();
        name = m[2].trim();
      }
    }
    if (roll && name) {
      rows.push({ rollNumber: roll, fullName: name });
    }
  }
  return rows;
}

export function AdminPanel({
  emblemImageUrl,
  authReady,
  user,
  onAuthenticated,
  onLogout,
  onPublicDataChanged,
  onNavigate,
}: AdminPanelProps) {
  // Login state
  const [loginPasscode, setLoginPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('students');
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
  const [bulkText, setBulkText] = useState(DEFAULT_BSCS_ROSTER);
  const [bulkSem, setBulkSem] = useState(1);
  const [bulkSection, setBulkSection] = useState('A');
  const [bulkImporting, setBulkImporting] = useState(false);

  // Subject form state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subSem, setSubSem] = useState(1);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subCredits, setSubCredits] = useState(3);
  const [subInstructor, setSubInstructor] = useState('');
  const [subDesc, setSubDesc] = useState('');

  // Attendance Google Sheet link state
  const [attSheetUrl, setAttSheetUrl] = useState('');
  const [attSheetTitle, setAttSheetTitle] = useState('BSCS Attendance Sheet');
  const [savingAttSheet, setSavingAttSheet] = useState(false);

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
  const [assSubmissionMode, setAssSubmissionMode] = useState<AssignmentSubmissionMode>('online');
  const [submissionFilter, setSubmissionFilter] = useState<'all' | 'PF' | 'ICT'>('all');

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
  const [matExternalUrl, setMatExternalUrl] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);

  // Notices
  const [notTitle, setNotTitle] = useState('');
  const [notCategory, setNotCategory] = useState<NoticeCategory>('College');
  const [notAudience, setNotAudience] = useState<'public' | 'bscs_portal'>('public');
  const [notBody, setNotBody] = useState('');
  const [notPinned, setNotPinned] = useState(false);

  // Site Content Draft
  const [contentDraft, setContentDraft] = useState<PublicSiteContent | null>(null);
  const [currentStudentCode, setCurrentStudentCode] = useState('');
  const [newStudentCode, setNewStudentCode] = useState('');
  const [updatingStudentCode, setUpdatingStudentCode] = useState(false);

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
      const payload = await loadAdminDashboard();
      setData(payload);
      setContentDraft(payload.siteContent);
      setAttSheetUrl(payload.attendanceSheet.sheetUrl || '');
      setAttSheetTitle(payload.attendanceSheet.title || 'BSCS Attendance Sheet');
      if (payload.subjects.length > 0) {
        const firstSubId = payload.subjects[0].id;
        setMkSubjectId((prev) => prev || firstSubId);
        setAssSubjectId((prev) => prev || firstSubId);
        setPresSubjectId((prev) => prev || firstSubId);
        setMatSubjectId((prev) => prev || firstSubId);
      }
      if (payload.students.length > 0) {
        const firstStId = payload.students[0].id;
        setMkStudentId((prev) => prev || firstStId);
      }
    } catch (err) {
      flashError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadDashboard();
    }
  }, [authReady, isAdmin]);

  const handlePasscodeAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const nextUser = await signInAdminWithPasscode(loginPasscode);
      setLoginPasscode('');
      onAuthenticated(nextUser);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin sign-in failed.');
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

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 py-12 bg-[#F8F7F0] text-sm text-[#174D32]">
        Checking admin session...
      </div>
    );
  }

  // --- Auth Screen ---
  if (!isAdmin || !user) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12 bg-[#F8F7F0]">
        <div className="max-w-md w-full bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <CollegeEmblem imageUrl={emblemImageUrl} size={56} />
            <h1 className="font-serif text-2xl font-bold text-[#174D32]">
              Owner Admin Login
            </h1>
            <p className="text-xs text-[#4C6858]">
              Government Graduate College Ghakhar Mandi
            </p>
          </div>

          {user && user.role !== 'admin' && (
            <div className="text-xs text-[#A66F52] bg-[#F8F7F0] border border-[#D3E0D6] rounded-md p-3 space-y-2">
              <p>
                You are currently signed in with a student session. Enter the Owner Admin passcode
                below or sign out first.
              </p>
              <button
                type="button"
                onClick={onLogout}
                className="font-semibold text-[#174D32] underline"
              >
                Sign out student session
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handlePasscodeAdminLogin(e)} className="space-y-4">
            <div>
              <label
                htmlFor="admin-passcode-input"
                className="block text-xs font-semibold text-[#17281F] mb-1.5"
              >
                Owner Admin Passcode
              </label>
              <input
                id="admin-passcode-input"
                type="password"
                required
                value={loginPasscode}
                onChange={(e) => setLoginPasscode(e.target.value)}
                placeholder="Enter admin passcode"
                className="w-full px-3.5 py-2.5 text-sm border border-[#C6DACB] rounded-md bg-white focus:outline-none focus:border-[#174D32]"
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
              className="w-full py-2.5 px-4 rounded-md bg-[#174D32] hover:bg-[#236641] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{submittingAuth ? 'Verifying...' : 'Enter Admin Panel'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-[#EAF2EC] flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="font-semibold text-[#174D32] hover:underline"
            >
              ← Back to Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('portal')}
              className="font-semibold text-[#174D32] hover:underline"
            >
              Student Portal →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Admin Operations ---
  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveStudentRecord(user, {
        id: editingStudentId,
        rollNumber: stRoll,
        fullName: stName,
        semesterNumber: stSem,
        section: stSection,
      });
      flashSuccess(
        editingStudentId
          ? `Updated student record for ${stName}.`
          : `Added student ${stName} (${stRoll}).`,
      );
      setEditingStudentId(null);
      setStRoll('');
      setStName('');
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
  };

  const handleBulkImportStudents = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBulkStudentLines(bulkText);
    if (parsed.length === 0) {
      flashError(new Error('No valid roll number and name lines found.'));
      return;
    }
    setBulkImporting(true);
    try {
      const res = await bulkImportStudents(user, parsed, bulkSem, bulkSection);
      flashSuccess(
        res.skipped > 0
          ? `Imported ${res.added} student(s) (skipped ${res.skipped} duplicate roll number(s)).`
          : `Imported ${res.added} student(s) in roll-number order.`,
      );
      await loadDashboard();
    } catch (err) {
      flashError(err);
    } finally {
      setBulkImporting(false);
    }
  };

  const handleSaveSubject = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveSubjectRecord(user, {
        id: editingSubjectId,
        semesterNumber: subSem,
        code: subCode,
        name: subName,
        creditHours: subCredits,
        instructorName: subInstructor,
        description: subDesc,
      });
      flashSuccess(editingSubjectId ? `Updated subject ${subCode}.` : `Added subject ${subCode}.`);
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

  const handleSaveAttendanceSheet = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAttSheet(true);
    try {
      await saveAttendanceSheetConfig(user, {
        sheetUrl: attSheetUrl,
        title: attSheetTitle,
      });
      flashSuccess(
        attSheetUrl.trim()
          ? 'Google Sheet attendance link saved.'
          : 'Attendance sheet link removed.',
      );
      await loadDashboard();
    } catch (err) {
      flashError(err);
    } finally {
      setSavingAttSheet(false);
    }
  };

  const handleClearAttendanceSheet = async () => {
    setSavingAttSheet(true);
    try {
      await saveAttendanceSheetConfig(user, { sheetUrl: '', title: attSheetTitle });
      setAttSheetUrl('');
      flashSuccess('Attendance sheet link removed.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    } finally {
      setSavingAttSheet(false);
    }
  };

  const handleSaveMarks = async (e: FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const student = data.students.find((s) => s.id === mkStudentId);
    if (!student) {
      flashError(new Error('Please select a valid student.'));
      return;
    }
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
      await saveMarksRecord(user, student, mkSubjectId, {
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
      });
      flashSuccess('Student marks saved.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreateAssignment = async (e: FormEvent) => {
    e.preventDefault();
    const subject = data?.subjects.find((s) => s.id === assSubjectId);
    if (!subject) {
      flashError(new Error('Please select a subject.'));
      return;
    }
    try {
      await createAssignmentRecord(user, subject, {
        title: assTitle,
        dueDate: assDue,
        totalMarks: assMarks,
        description: assDesc,
        submissionMode: assSubmissionMode,
      });
      setAssTitle('');
      setAssDue('');
      setAssDesc('');
      setAssSubmissionMode('online');
      flashSuccess('Assignment published.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handleCreatePresentation = async (e: FormEvent) => {
    e.preventDefault();
    const subject = data?.subjects.find((s) => s.id === presSubjectId);
    if (!subject) {
      flashError(new Error('Please select a subject.'));
      return;
    }
    try {
      await createPresentationRecord(user, subject, {
        topic: presTopic,
        presenterOrGroup: presGroup,
        scheduledDate: presDate,
        maxMarks: presMarks,
        notes: presNotes,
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
    const subject = data?.subjects.find((s) => s.id === matSubjectId);
    if (!subject) {
      flashError(new Error('Please select a subject.'));
      return;
    }
    try {
      const dataUrl = matFile && !matExternalUrl.trim() ? await readFileAsDataUrl(matFile) : undefined;
      await createMaterialRecord(user, subject, {
        title: matTitle,
        description: matDesc,
        externalUrl: matExternalUrl,
        file: matFile,
        dataUrl,
      });
      setMatTitle('');
      setMatDesc('');
      setMatExternalUrl('');
      setMatFile(null);
      flashSuccess('Study material saved.');
      await loadDashboard();
    } catch (err) {
      flashError(err);
    }
  };

  const handlePublishNotice = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await createNoticeRecord(user, {
        title: notTitle,
        category: notCategory,
        audience: notAudience,
        body: notBody,
        isPinned: notPinned,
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
      await updateSemesterStatus(user, sem, nextStatus);
      flashSuccess(`Semester 0${num} updated to ${nextStatus === 'active' ? 'Active' : 'Coming Soon'}.`);
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
    }
  };

  const handleSaveSiteContent = async (e: FormEvent) => {
    e.preventDefault();
    if (!contentDraft) return;
    try {
      await saveSiteContentRecord(user, contentDraft);
      flashSuccess('College website content updated.');
      await loadDashboard();
      onPublicDataChanged();
    } catch (err) {
      flashError(err);
    }
  };

  const handleUpdateStudentCode = async (e: FormEvent) => {
    e.preventDefault();
    setUpdatingStudentCode(true);
    try {
      await updateStudentPortalAccessCode(user, currentStudentCode, newStudentCode);
      setCurrentStudentCode('');
      setNewStudentCode('');
      flashSuccess(
        'Student Portal access code updated. All active student devices have been signed out and must enter the new code.',
      );
      await loadDashboard();
    } catch (err) {
      flashError(err);
    } finally {
      setUpdatingStudentCode(false);
    }
  };

  const adminTabs: { id: AdminTab; label: string; icon: typeof Users }[] = [
    { id: 'students', label: 'Students', icon: Users },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'attendance', label: 'Attendance', icon: CheckCircle2 },
    { id: 'marks', label: 'Marks & Results', icon: Award },
    { id: 'tasks', label: 'Assignments & Pres.', icon: ClipboardList },
    { id: 'materials', label: 'PDF Notes', icon: FileText },
    { id: 'notices', label: 'Announcements', icon: Megaphone },
    { id: 'semesters', label: 'Semesters (01–08)', icon: Layers },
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
            Signed in as <span className="font-semibold text-[#17281F]">{user.name}</span> (
            {user.email})
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-3.5 py-2 rounded-md border border-[#D3E0D6] text-[#174D32] hover:bg-[#EAF2EC] text-xs font-semibold"
          >
            Home
          </button>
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
            {adminTabs.map((item) => {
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
                  </div>

                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                  >
                    {editingStudentId ? 'Update Student' : 'Add Student Record'}
                  </button>
                </form>

                <form
                  onSubmit={(e) => void handleBulkImportStudents(e)}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-[#174D32]">
                        Bulk Import Students (Roll No. & Name)
                      </h3>
                      <p className="text-xs text-[#4C6858]">
                        One student per line (Roll Number followed by Name). Existing roll numbers are automatically skipped.
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <select
                        value={bulkSem}
                        onChange={(e) => setBulkSem(Number(e.target.value))}
                        className="px-3 py-1.5 text-xs border border-[#D3E0D6] rounded-md bg-white"
                      >
                        {data.semesters.map((s) => (
                          <option key={s.number} value={s.number}>
                            Sem 0{s.number}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={bulkSection}
                        onChange={(e) => setBulkSection(e.target.value)}
                        placeholder="Sec"
                        className="w-16 px-2.5 py-1.5 text-xs border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                  </div>

                  <textarea
                    rows={6}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={'1\tAzaam Ali\n2\tM. Sanan'}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D3E0D6] rounded-md bg-[#FBFBF8] focus:outline-none focus:border-[#174D32]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[#4C6858]">
                      Ready: <span className="font-semibold text-[#17281F]">{parseBulkStudentLines(bulkText).length}</span> student(s)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setBulkText(DEFAULT_BSCS_ROSTER)}
                        className="px-3 py-2 rounded-md border border-[#D3E0D6] text-xs font-semibold text-[#174D32] hover:bg-[#EAF2EC]"
                      >
                        Load 40-Student List
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkText('')}
                        className="px-3 py-2 rounded-md border border-[#D3E0D6] text-xs font-semibold text-[#4C6858] hover:bg-[#F8F7F0]"
                      >
                        Clear
                      </button>
                      <button
                        type="submit"
                        disabled={bulkImporting || parseBulkStudentLines(bulkText).length === 0}
                        className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] disabled:opacity-50 text-white text-xs font-semibold"
                      >
                        {bulkImporting
                          ? 'Importing...'
                          : `Import ${parseBulkStudentLines(bulkText).length} Students`}
                      </button>
                    </div>
                  </div>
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
                                        deleteStudentRecord(
                                          user,
                                          st.id,
                                          `${st.rollNumber} — ${st.fullName}`,
                                        ),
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
                                  deleteSubjectRecord(user, sub.id, `${sub.code} — ${sub.name}`),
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
                  onSubmit={(e) => void handleSaveAttendanceSheet(e)}
                  className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
                >
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#174D32]">
                      Google Sheet Attendance Link
                    </h2>
                    <p className="text-xs text-[#4C6858] mt-1">
                      Paste your Google Sheet link here. Students opening the Attendance section in
                      the portal will click this link to open Google Sheets directly.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Sheet Title (Optional)
                      </label>
                      <input
                        type="text"
                        value={attSheetTitle}
                        onChange={(e) => setAttSheetTitle(e.target.value)}
                        placeholder="BSCS Attendance Sheet"
                        className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Google Sheet URL
                      </label>
                      <input
                        type="url"
                        required
                        value={attSheetUrl}
                        onChange={(e) => setAttSheetUrl(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={savingAttSheet}
                      className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] disabled:opacity-50 text-white text-sm font-semibold"
                    >
                      {savingAttSheet ? 'Saving...' : 'Save Attendance Link'}
                    </button>

                    {data.attendanceSheet.sheetUrl && (
                      <>
                        <a
                          href={data.attendanceSheet.sheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#174D32] text-[#174D32] hover:bg-[#EAF2EC] text-sm font-semibold"
                        >
                          <span>Open Current Sheet</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          disabled={savingAttSheet}
                          onClick={() => void handleClearAttendanceSheet()}
                          className="px-3 py-2 rounded-md border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                        >
                          Remove Link
                        </button>
                      </>
                    )}
                  </div>
                </form>

                {data.attendanceSheet.sheetUrl && (
                  <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-2">
                    <h3 className="font-serif text-lg font-bold text-[#174D32]">
                      Active Attendance Link
                    </h3>
                    <p className="text-sm font-medium text-[#17281F]">
                      {data.attendanceSheet.title}
                    </p>
                    <p className="text-xs text-[#4C6858] break-all">
                      {data.attendanceSheet.sheetUrl}
                    </p>
                  </section>
                )}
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
                                    onConfirm: () => deleteMarksRecord(user, m.id),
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
              <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <form
                    onSubmit={handleCreateAssignment}
                    className="bg-white border border-[#D3E0D6] rounded-md p-5 space-y-3"
                  >
                    <h2 className="font-serif text-lg font-bold text-[#174D32]">
                      Add Assignment
                    </h2>
                    <p className="text-[11px] text-[#4C6858]">
                      Choose Online to show a Submit button to students (auto-closes after due date), or Handwritten / Physical for announcements only.
                    </p>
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
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#17281F]">Submission Type</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setAssSubmissionMode('online')}
                          aria-pressed={assSubmissionMode === 'online'}
                          className={`px-3 py-2 rounded-md border text-xs font-semibold text-left transition-colors ${
                            assSubmissionMode === 'online'
                              ? 'border-[#174D32] bg-[#EAF2EC] text-[#174D32]'
                              : 'border-[#D3E0D6] bg-white text-[#4C6858] hover:bg-[#F8F7F0]'
                          }`}
                        >
                          Online (Drive Link)
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssSubmissionMode('manual')}
                          aria-pressed={assSubmissionMode === 'manual'}
                          className={`px-3 py-2 rounded-md border text-xs font-semibold text-left transition-colors ${
                            assSubmissionMode === 'manual'
                              ? 'border-[#A66F52] bg-[#FBF4EF] text-[#7D4F36]'
                              : 'border-[#D3E0D6] bg-white text-[#4C6858] hover:bg-[#F8F7F0]'
                          }`}
                        >
                          Handwritten / Physical
                        </button>
                      </div>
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
                        className="py-2 border-b border-[#EAF2EC] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <p className="font-semibold text-[#17281F]">{a.title}</p>
                          <p className="text-[#4C6858]">
                            Due {a.dueDate} ·{' '}
                            <span
                              className={
                                a.submissionMode === 'manual'
                                  ? 'text-[#7D4F36] font-semibold'
                                  : 'text-[#174D32] font-semibold'
                              }
                            >
                              {a.submissionMode === 'manual'
                                ? 'Handwritten (Physical)'
                                : 'Online Submission'}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              label: `assignment "${a.title}"`,
                              onConfirm: () => deleteAssignmentRecord(user, a.id, a.title),
                            })
                          }
                          className="text-red-700 font-semibold hover:underline shrink-0"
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
                    <p className="text-[11px] text-[#4C6858]">
                      Automatically deleted after the scheduled date passes.
                    </p>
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
                              onConfirm: () => deletePresentationRecord(user, p.id, p.topic),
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

              <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAF2EC] pb-3">
                  <div>
                    <h2 className="font-serif text-lg font-bold text-[#174D32]">
                      Submitted Student Assignments ({data.assignmentSubmissions.length})
                    </h2>
                    <p className="text-xs text-[#4C6858]">
                      PF and ICT assignment Drive links submitted by students.
                    </p>
                  </div>
                  <select
                    value={submissionFilter}
                    onChange={(e) =>
                      setSubmissionFilter(
                        e.target.value === 'PF' || e.target.value === 'ICT'
                          ? e.target.value
                          : 'all',
                      )
                    }
                    className="px-3 py-1.5 text-xs border border-[#D3E0D6] rounded-md bg-white"
                  >
                    <option value="all">All (PF &amp; ICT)</option>
                    <option value="PF">PF Only</option>
                    <option value="ICT">ICT Only</option>
                  </select>
                </div>

                {(() => {
                  const filtered = data.assignmentSubmissions.filter(
                    (s) => submissionFilter === 'all' || s.subject === submissionFilter,
                  );
                  if (filtered.length === 0) {
                    return (
                      <p className="text-sm text-[#4C6858]">
                        No student assignments submitted yet.
                      </p>
                    );
                  }
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                            <th className="py-2 pr-3 font-semibold">Roll No.</th>
                            <th className="py-2 pr-3 font-semibold">Name</th>
                            <th className="py-2 pr-3 font-semibold">Subject</th>
                            <th className="py-2 pr-3 font-semibold">Submitted</th>
                            <th className="py-2 text-right font-semibold">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EAF2EC]">
                          {filtered.map((subm) => (
                            <tr key={subm.id}>
                              <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-[#174D32]">
                                {subm.rollNumber}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-[#17281F]">
                                {subm.studentName}
                              </td>
                              <td className="py-2.5 pr-3 text-xs font-semibold text-[#A66F52]">
                                {subm.subject}
                              </td>
                              <td className="py-2.5 pr-3 text-xs text-[#4C6858] whitespace-nowrap">
                                {formatDate(subm.createdAt)}
                              </td>
                              <td className="py-2.5 text-right space-x-3 whitespace-nowrap">
                                {subm.driveLink && (
                                  <a
                                    href={subm.driveLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#174D32] hover:underline"
                                  >
                                    <span>Open Drive</span>
                                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      label: `submission by ${subm.studentName} (${subm.rollNumber} · ${subm.subject})`,
                                      onConfirm: () =>
                                        deleteAssignmentSubmission(
                                          user,
                                          subm.id,
                                          `${subm.rollNumber} ${subm.studentName} (${subm.subject})`,
                                        ),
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
                  );
                })()}
              </section>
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
                    Add PDF Lecture Notes
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    For large files (unlimited size, free forever), paste a Google Drive or direct
                    PDF link. You can also upload small PDFs under 650 KB directly.
                  </p>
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
                    <input
                      type="url"
                      value={matExternalUrl}
                      onChange={(e) => setMatExternalUrl(e.target.value)}
                      placeholder="Google Drive or PDF link (https://...)"
                      className="sm:col-span-2 px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#17281F] mb-1">
                        Or Upload Small PDF File (Max 650 KB)
                      </label>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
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
                    <span>Save Study Material</span>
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
                      {data.materials.map((m) => {
                        const sub = data.subjects.find((s) => s.id === m.subjectId);
                        return (
                          <div key={m.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                            <div>
                              <p className="text-[11px] font-mono font-semibold text-[#A66F52]">
                                {sub ? `${sub.code} — ${sub.name}` : 'General'}
                              </p>
                              <p className="font-semibold text-[#17281F]">{m.title}</p>
                              <p className="text-xs text-[#4C6858]">
                                {m.storageType === 'external_url'
                                  ? 'External Link'
                                  : `${m.fileName} · ${formatBytes(m.fileSizeBytes)}`}{' '}
                                · Uploaded {formatDate(m.uploadedAt)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  label: `PDF "${m.title}"`,
                                  onConfirm: () => deleteMaterialRecord(user, m),
                                })
                              }
                              className="text-xs font-semibold text-red-700 hover:underline shrink-0"
                            >
                              Delete
                            </button>
                          </div>
                        );
                      })}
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
                              onConfirm: () => deleteNoticeRecord(user, n.id, n.title),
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

            {/* SEMESTERS */}
            {tab === 'semesters' && (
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
              <div className="space-y-6">
              <form
                onSubmit={handleSaveSiteContent}
                className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-6"
              >
                <div className="border-b border-[#EAF2EC] pb-3">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Edit College Content & Official Verification
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Replace editable placeholders with verified college details.
                  </p>
                </div>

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
                    <input
                      type="text"
                      value={contentDraft.emblemImageUrl}
                      onChange={(e) =>
                        setContentDraft({ ...contentDraft, emblemImageUrl: e.target.value })
                      }
                      placeholder="Custom Emblem Image URL (leave blank for default crest)"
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

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-sm font-semibold"
                >
                  Save Website Content
                </button>
              </form>

              <form
                onSubmit={(e) => void handleUpdateStudentCode(e)}
                className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-4"
              >
                <div className="border-b border-[#EAF2EC] pb-3">
                  <h2 className="font-serif text-xl font-bold text-[#174D32]">
                    Change Student Portal Access Code
                  </h2>
                  <p className="text-xs text-[#4C6858]">
                    Update the shared access code for the BSCS Student Portal directly without sending a password-reset email. Your Admin session stays signed in.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="current-student-code"
                      className="block text-xs font-semibold text-[#17281F] mb-1"
                    >
                      Current Access Code
                    </label>
                    <input
                      id="current-student-code"
                      type="password"
                      required
                      minLength={6}
                      value={currentStudentCode}
                      onChange={(e) => setCurrentStudentCode(e.target.value)}
                      placeholder="Enter current code"
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-student-code"
                      className="block text-xs font-semibold text-[#17281F] mb-1"
                    >
                      New Access Code
                    </label>
                    <input
                      id="new-student-code"
                      type="password"
                      required
                      minLength={6}
                      value={newStudentCode}
                      onChange={(e) => setNewStudentCode(e.target.value)}
                      placeholder="Enter new code (min 6 chars)"
                      className="w-full px-3 py-2 text-sm border border-[#D3E0D6] rounded-md"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={updatingStudentCode}
                  className="px-5 py-2.5 rounded-md bg-[#174D32] hover:bg-[#236641] disabled:opacity-50 text-white text-sm font-semibold"
                >
                  {updatingStudentCode ? 'Updating Code...' : 'Update Student Access Code'}
                </button>
              </form>
              </div>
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

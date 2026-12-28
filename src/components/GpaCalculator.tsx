import { useEffect, useMemo, useState } from 'react';
import { Calculator, Lock, RotateCcw } from 'lucide-react';
import type { Subject } from '../types.ts';

type CalculatorMode = 'sgpa' | 'cgpa';

export type UogLetterGrade =
  | 'A+'
  | 'A'
  | 'B+'
  | 'B'
  | 'B-'
  | 'C+'
  | 'C'
  | 'D'
  | 'F'
  | 'W'
  | 'I';

interface UogGradeRow {
  grade: UogLetterGrade;
  rangeLabel: string;
  points: number | null;
  note?: string;
}

export const UOG_GRADING_SCALE: UogGradeRow[] = [
  { grade: 'A+', rangeLabel: '85–100%', points: 4.0 },
  { grade: 'A', rangeLabel: '80–84%', points: 3.7 },
  { grade: 'B+', rangeLabel: '75–79%', points: 3.4 },
  { grade: 'B', rangeLabel: '70–74%', points: 3.0 },
  { grade: 'B-', rangeLabel: '65–69%', points: 2.5 },
  { grade: 'C+', rangeLabel: '60–64%', points: 2.0 },
  { grade: 'C', rangeLabel: '55–59%', points: 1.5 },
  { grade: 'D', rangeLabel: '50–54%', points: 1.0 },
  { grade: 'F', rangeLabel: '0–49%', points: 0.0 },
  { grade: 'W', rangeLabel: '—', points: null, note: 'Withdrawal' },
  { grade: 'I', rangeLabel: '—', points: null, note: 'Incomplete' },
];

export const DEFAULT_SUBJECT_TOTAL_MARKS = 100;

export function getUogGradeFromPercentage(pct: number): {
  grade: UogLetterGrade;
  points: number;
} {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (clamped >= 85) return { grade: 'A+', points: 4.0 };
  if (clamped >= 80) return { grade: 'A', points: 3.7 };
  if (clamped >= 75) return { grade: 'B+', points: 3.4 };
  if (clamped >= 70) return { grade: 'B', points: 3.0 };
  if (clamped >= 65) return { grade: 'B-', points: 2.5 };
  if (clamped >= 60) return { grade: 'C+', points: 2.0 };
  if (clamped >= 55) return { grade: 'C', points: 1.5 };
  if (clamped >= 50) return { grade: 'D', points: 1.0 };
  return { grade: 'F', points: 0.0 };
}

interface SavedState {
  obtainedBySubjectId: Record<string, string>;
  totalBySubjectId: Record<string, string>;
}

const STORAGE_KEY = 'ggc_uog_gpa_calc_v3';

function loadSavedState(): SavedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        obtainedBySubjectId: {},
        totalBySubjectId: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    const obtainedBySubjectId =
      parsed.obtainedBySubjectId &&
      typeof parsed.obtainedBySubjectId === 'object' &&
      !Array.isArray(parsed.obtainedBySubjectId)
        ? parsed.obtainedBySubjectId
        : {};
    const totalBySubjectId =
      parsed.totalBySubjectId &&
      typeof parsed.totalBySubjectId === 'object' &&
      !Array.isArray(parsed.totalBySubjectId)
        ? parsed.totalBySubjectId
        : {};
    return { obtainedBySubjectId, totalBySubjectId };
  } catch {
    return {
      obtainedBySubjectId: {},
      totalBySubjectId: {},
    };
  }
}

interface GpaCalculatorProps {
  subjects?: Subject[];
}

export function GpaCalculator({ subjects = [] }: GpaCalculatorProps) {
  const [initial] = useState<SavedState>(() => loadSavedState());
  const [mode, setMode] = useState<CalculatorMode>('sgpa');
  const [obtainedBySubjectId, setObtainedBySubjectId] = useState<Record<string, string>>(
    initial.obtainedBySubjectId,
  );
  const [totalBySubjectId, setTotalBySubjectId] = useState<Record<string, string>>(
    initial.totalBySubjectId,
  );
  const [marksWarning, setMarksWarning] = useState('');

  useEffect(() => {
    try {
      const state: SavedState = { obtainedBySubjectId, totalBySubjectId };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }, [obtainedBySubjectId, totalBySubjectId]);

  const sortedSubjects = useMemo(
    () =>
      [...subjects].sort(
        (a, b) =>
          a.semesterNumber - b.semesterNumber || a.code.localeCompare(b.code),
      ),
    [subjects],
  );

  const getTotalMarksFor = (subjectId: string): number => {
    const raw = (totalBySubjectId[subjectId] ?? String(DEFAULT_SUBJECT_TOTAL_MARKS)).trim();
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return DEFAULT_SUBJECT_TOTAL_MARKS;
    return num;
  };

  const sgpaStats = useMemo(() => {
    let totalQualityPoints = 0;
    let countedCreditHours = 0;
    let totalMarksObtained = 0;
    let totalMarksPossible = 0;

    const details = sortedSubjects.map((sub) => {
      const ch = Math.max(1, Math.min(6, Number(sub.creditHours) || 3));
      const rawTotal = (totalBySubjectId[sub.id] ?? String(DEFAULT_SUBJECT_TOTAL_MARKS)).trim();
      const maxMarks = Number(rawTotal);
      const validMax = Number.isFinite(maxMarks) && maxMarks > 0;

      const rawObt = (obtainedBySubjectId[sub.id] ?? '').trim();
      if (rawObt === '' || !validMax) {
        return {
          id: sub.id,
          creditHours: ch,
          grade: null as UogLetterGrade | null,
          points: null as number | null,
          qualityPoints: null as number | null,
          included: false,
        };
      }
      const obt = Number(rawObt);
      if (!Number.isFinite(obt) || obt < 0 || obt > maxMarks) {
        return {
          id: sub.id,
          creditHours: ch,
          grade: null as UogLetterGrade | null,
          points: null as number | null,
          qualityPoints: null as number | null,
          included: false,
        };
      }
      const pct = (obt / maxMarks) * 100;
      const res = getUogGradeFromPercentage(pct);
      const qp = res.points * ch;
      totalQualityPoints += qp;
      countedCreditHours += ch;
      totalMarksObtained += obt;
      totalMarksPossible += maxMarks;
      return {
        id: sub.id,
        creditHours: ch,
        grade: res.grade,
        points: res.points,
        qualityPoints: qp,
        included: true,
      };
    });

    const sgpa = countedCreditHours > 0 ? totalQualityPoints / countedCreditHours : 0;
    return {
      details,
      totalQualityPoints,
      countedCreditHours,
      totalMarksObtained,
      totalMarksPossible,
      sgpa,
      countedSubjects: details.filter((d) => d.included).length,
    };
  }, [sortedSubjects, obtainedBySubjectId, totalBySubjectId]);

  const handleObtainedChange = (subjectId: string, rawValue: string) => {
    if (rawValue.trim() === '') {
      setMarksWarning('');
      setObtainedBySubjectId((prev) => ({ ...prev, [subjectId]: '' }));
      return;
    }
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return;

    const maxMarks = getTotalMarksFor(subjectId);
    if (num > maxMarks) {
      setMarksWarning(`Obtained marks cannot exceed ${maxMarks} for this subject.`);
      return;
    }
    if (num < 0) {
      setMarksWarning('Marks cannot be less than 0.');
      return;
    }

    setMarksWarning('');
    setObtainedBySubjectId((prev) => ({ ...prev, [subjectId]: rawValue }));
  };

  const handleTotalChange = (subjectId: string, rawValue: string) => {
    if (rawValue.trim() === '') {
      setMarksWarning('');
      setTotalBySubjectId((prev) => ({ ...prev, [subjectId]: '' }));
      return;
    }
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return;
    if (num < 0) {
      setMarksWarning('Total marks cannot be less than 0.');
      return;
    }
    if (num > 500) {
      setMarksWarning('Total marks cannot exceed 500.');
      return;
    }

    setMarksWarning('');
    setTotalBySubjectId((prev) => ({ ...prev, [subjectId]: rawValue }));

    const currentObt = (obtainedBySubjectId[subjectId] ?? '').trim();
    if (currentObt !== '' && num > 0 && Number(currentObt) > num) {
      setObtainedBySubjectId((prev) => ({ ...prev, [subjectId]: String(num) }));
    }
  };

  const resetSubjects = () => {
    setObtainedBySubjectId({});
    setTotalBySubjectId({});
    setMarksWarning('');
  };

  const handleSelectCgpa = () => {
    setMode('cgpa');
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EAF2EC] pb-4">
          <div className="space-y-1">
            <h2 className="font-serif text-xl font-bold text-[#174D32] flex items-center gap-2">
              <Calculator className="w-5 h-5" aria-hidden="true" />
              <span>UOG GPA Calculator</span>
            </h2>
            <p className="text-xs text-[#4C6858]">
              Credit hours are locked from the Admin Panel. Total marks default to 100 per subject
              and can be adjusted if needed.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Calculator Mode"
            className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:inline-flex sm:flex-nowrap w-full sm:w-auto gap-1 rounded-md border border-[#D3E0D6] bg-[#F8F7F0] p-1 max-w-full overflow-hidden shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sgpa'}
              onClick={() => setMode('sgpa')}
              className={`w-full sm:w-auto inline-flex items-center justify-center px-3 py-2 sm:py-1.5 rounded text-xs font-semibold leading-tight text-center transition-colors sm:whitespace-nowrap ${
                mode === 'sgpa'
                  ? 'bg-[#174D32] text-white'
                  : 'text-[#2D4437] hover:bg-[#EAF2EC]'
              }`}
            >
              Subject-wise GPA
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'cgpa'}
              onClick={handleSelectCgpa}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded text-xs font-semibold leading-tight text-center transition-colors sm:whitespace-nowrap ${
                mode === 'cgpa'
                  ? 'bg-[#7D4F36] text-white'
                  : 'text-[#6B7E72] bg-[#E8ECE9]/70 hover:bg-[#E1E7E3]'
              }`}
            >
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Cumulative GPA (CGPA)</span>
            </button>
          </div>
        </div>

        {mode === 'cgpa' ? (
          <div className="bg-[#FBF4EF] border border-[#A66F52]/40 rounded-md px-6 py-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-white border border-[#A66F52]/40 text-[#7D4F36] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="font-serif text-lg font-bold text-[#17281F]">
              Cumulative GPA (CGPA)
            </h3>
            <p className="text-sm text-[#7D4F36] font-medium">
              This feature will be available in Semester Two.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setMode('sgpa')}
                className="px-4 py-2 rounded-md bg-[#174D32] hover:bg-[#236641] text-white text-xs sm:text-sm font-semibold"
              >
                Back to Subject-wise GPA
              </button>
            </div>
          </div>
        ) : (
        <div className="space-y-5">
          {/* Live Summary Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-[#174D32] text-white rounded-md p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#B7D3C2] font-semibold">
                Semester GPA (SGPA)
              </p>
              <p className="font-serif text-3xl font-bold font-mono tabular-nums mt-1">
                {sgpaStats.sgpa.toFixed(2)}
                <span className="text-sm font-normal text-[#C8DDD0]"> / 4.00</span>
              </p>
            </div>
            <div className="bg-[#F8F7F0] border border-[#D3E0D6] rounded-md p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#4C6858] font-semibold">
                Total Marks Obtained
              </p>
              <p className="font-serif text-2xl font-bold font-mono tabular-nums text-[#17281F] mt-1">
                {sgpaStats.totalMarksObtained}
                <span className="text-xs font-sans font-normal text-[#4C6858] ml-1">
                  / {sgpaStats.totalMarksPossible}
                </span>
              </p>
            </div>
            <div className="bg-[#F8F7F0] border border-[#D3E0D6] rounded-md p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#4C6858] font-semibold">
                Counted Credit Hours
              </p>
              <p className="font-serif text-2xl font-bold font-mono tabular-nums text-[#17281F] mt-1">
                {sgpaStats.countedCreditHours}
                <span className="text-xs font-sans font-normal text-[#4C6858] ml-1.5">
                  ({sgpaStats.countedSubjects} subjects · QP {sgpaStats.totalQualityPoints.toFixed(2)})
                </span>
              </p>
            </div>
          </div>

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#4C6858]">
              Enter obtained marks and adjust total (&ldquo;Out of&rdquo;) marks if different from{' '}
              <strong className="text-[#17281F]">100</strong>.
            </p>

            <button
              type="button"
              onClick={resetSubjects}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#D3E0D6] text-[#4C6858] hover:bg-[#F8F7F0] text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          {marksWarning && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {marksWarning}
            </p>
          )}

          {/* Subject Rows — Single View (No Horizontal Scroll) */}
          {sortedSubjects.length === 0 ? (
            <p className="text-sm text-[#4C6858] py-4">
              No subjects have been added from the Admin Panel yet.
            </p>
          ) : (
            <>
              {/* Mobile / Compact View */}
              <div className="md:hidden divide-y divide-[#EAF2EC]">
                {sortedSubjects.map((sub, idx) => {
                  const detail = sgpaStats.details[idx];
                  const totalValue = totalBySubjectId[sub.id] ?? String(DEFAULT_SUBJECT_TOTAL_MARKS);
                  return (
                    <div key={sub.id} className="py-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#17281F] leading-snug">
                            {sub.name}
                          </p>
                          <p className="text-[11px] font-mono text-[#4C6858]">{sub.code}</p>
                        </div>
                        <span className="inline-block px-2 py-0.5 rounded bg-[#F8F7F0] border border-[#D3E0D6] font-mono tabular-nums text-[11px] font-semibold text-[#17281F] shrink-0">
                          {detail.creditHours} CH
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={getTotalMarksFor(sub.id)}
                            step="0.5"
                            value={obtainedBySubjectId[sub.id] ?? ''}
                            onChange={(e) => handleObtainedChange(sub.id, e.target.value)}
                            placeholder="Marks"
                            aria-label={`${sub.name} obtained marks`}
                            className="w-20 px-2 py-1.5 text-sm border border-[#D3E0D6] rounded-md bg-white font-mono tabular-nums focus:outline-none focus:border-[#174D32]"
                          />
                          <span className="text-xs font-semibold text-[#4C6858]">/</span>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            step="1"
                            value={totalValue}
                            onChange={(e) => handleTotalChange(sub.id, e.target.value)}
                            placeholder="100"
                            aria-label={`${sub.name} out of total marks`}
                            className="w-20 px-2 py-1.5 text-sm border border-[#D3E0D6] rounded-md bg-[#F8F7F0] font-mono tabular-nums focus:outline-none focus:border-[#174D32] focus:bg-white"
                          />
                        </div>

                        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                          <span>
                            <span className="text-[#6B7E72] font-sans">Grade: </span>
                            <strong
                              className={
                                detail.grade === 'F'
                                  ? 'text-red-700'
                                  : detail.grade
                                    ? 'text-[#174D32]'
                                    : 'text-[#8A9A90]'
                              }
                            >
                              {detail.grade ?? '—'}
                            </strong>
                          </span>
                          <span>
                            <span className="text-[#6B7E72] font-sans">GP: </span>
                            <span className="text-[#2D4437]">
                              {detail.points !== null ? detail.points.toFixed(2) : '—'}
                            </span>
                          </span>
                          <span>
                            <span className="text-[#6B7E72] font-sans">QP: </span>
                            <strong className="text-[#17281F]">
                              {detail.qualityPoints !== null ? detail.qualityPoints.toFixed(2) : '—'}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <table className="hidden md:table w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                    <th className="py-2 pr-3 font-semibold">Subject</th>
                    <th className="py-2 pr-3 font-semibold text-center w-24">Credit Hrs</th>
                    <th className="py-2 pr-3 font-semibold w-48">Marks / Out Of</th>
                    <th className="py-2 pr-3 font-semibold text-center w-20">Grade</th>
                    <th className="py-2 pr-3 font-semibold text-right w-20">Grade Pt.</th>
                    <th className="py-2 font-semibold text-right w-24">Quality Pts.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAF2EC]">
                  {sortedSubjects.map((sub, idx) => {
                    const detail = sgpaStats.details[idx];
                    const totalValue = totalBySubjectId[sub.id] ?? String(DEFAULT_SUBJECT_TOTAL_MARKS);
                    return (
                      <tr key={sub.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-[#17281F]">{sub.name}</p>
                          <p className="text-[11px] font-mono text-[#4C6858]">{sub.code}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-center">
                          <span className="inline-block px-2.5 py-1 rounded bg-[#F8F7F0] border border-[#D3E0D6] font-mono tabular-nums text-xs font-semibold text-[#17281F]">
                            {detail.creditHours} CH
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={getTotalMarksFor(sub.id)}
                              step="0.5"
                              value={obtainedBySubjectId[sub.id] ?? ''}
                              onChange={(e) => handleObtainedChange(sub.id, e.target.value)}
                              placeholder="Marks"
                              aria-label={`${sub.name} obtained marks`}
                              className="w-20 px-2 py-1.5 text-sm border border-[#D3E0D6] rounded-md bg-white font-mono tabular-nums focus:outline-none focus:border-[#174D32]"
                            />
                            <span className="text-xs font-semibold text-[#4C6858]">/</span>
                            <input
                              type="number"
                              min={1}
                              max={500}
                              step="1"
                              value={totalValue}
                              onChange={(e) => handleTotalChange(sub.id, e.target.value)}
                              placeholder="100"
                              aria-label={`${sub.name} out of total marks`}
                              className="w-20 px-2 py-1.5 text-sm border border-[#D3E0D6] rounded-md bg-[#F8F7F0] font-mono tabular-nums focus:outline-none focus:border-[#174D32] focus:bg-white"
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-center font-semibold">
                          {detail.grade ? (
                            <span
                              className={
                                detail.grade === 'F' ? 'text-red-700' : 'text-[#174D32]'
                              }
                            >
                              {detail.grade}
                            </span>
                          ) : (
                            <span className="text-[#8A9A90]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#2D4437]">
                          {detail.points !== null ? detail.points.toFixed(2) : '—'}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#17281F]">
                          {detail.qualityPoints !== null ? detail.qualityPoints.toFixed(2) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
        )}
      </section>

      {/* UOG Official Grading System Reference Table */}
      <section className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-3">
        <div>
          <h3 className="font-serif text-lg font-bold text-[#174D32]">
            UOG Grading System Reference
          </h3>
          <p className="text-xs text-[#4C6858]">
            Formula: GPA = Total Quality Points (Credit Hours &times; Grade Points) &divide; Total
            Counted Credit Hours. Grades W and I are excluded from GPA calculation.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full max-w-2xl text-left border-collapse text-xs sm:text-sm border border-[#D3E0D6]">
            <thead>
              <tr className="bg-[#F8F7F0] border-b border-[#D3E0D6] text-[#174D32]">
                <th className="py-2 px-3 font-semibold border-r border-[#D3E0D6]">
                  Marks Equivalent
                </th>
                <th className="py-2 px-3 font-semibold border-r border-[#D3E0D6] text-center">
                  Letter Grade
                </th>
                <th className="py-2 px-3 font-semibold text-center">
                  Grade Points (Numeric Value)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAF2EC]">
              {UOG_GRADING_SCALE.map((row) => (
                <tr key={row.grade}>
                  <td className="py-1.5 px-3 border-r border-[#EAF2EC] text-[#2D4437]">
                    {row.rangeLabel}
                  </td>
                  <td className="py-1.5 px-3 border-r border-[#EAF2EC] text-center font-semibold text-[#17281F]">
                    {row.grade}
                  </td>
                  <td className="py-1.5 px-3 text-center font-mono tabular-nums text-[#2D4437]">
                    {row.points !== null ? row.points.toFixed(2) : row.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

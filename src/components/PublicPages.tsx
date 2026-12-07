import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ExternalLink,
  GraduationCap,
  Lock,
  MapPin,
  Search,
  UserCheck,
} from 'lucide-react';
import { CollegeEmblem } from './CollegeEmblem.tsx';
import { formatDate, resolveAssetUrl } from '../lib/api.ts';
import type {
  NoticeCategory,
  NoticeItem,
  PublicSiteContent,
  SemesterInfo,
  Subject,
} from '../types.ts';
import type { AppRoute } from './Header.tsx';

interface PublicPageProps {
  siteContent: PublicSiteContent;
  semesters: SemesterInfo[];
  subjects: Subject[];
  notices: NoticeItem[];
  onNavigate: (route: AppRoute) => void;
}

const HERO_FALLBACK_IMAGE = '/src/assets/images/college_building_hero_1796674878445.jpg';

function PlaceholderNoticeBanner({ label }: { label: string }) {
  return (
    <div className="bg-[#EAF2EC] border border-[#236641]/30 rounded-md px-4 py-3 text-sm text-[#174D32]">
      <span className="font-semibold">Official Verification Pending:</span> {label}
    </div>
  );
}

export function HomePage({
  siteContent,
  semesters,
  subjects,
  notices,
  onNavigate,
}: PublicPageProps) {
  const activeSemester = semesters.find((s) => s.status === 'active') || semesters[0];
  const sem1Subjects = subjects.filter((s) => s.semesterNumber === (activeSemester?.number ?? 1));
  const latestNotices = notices.slice(0, 4);

  return (
    <div>
      {/* Hero Section with College Building */}
      <section className="relative bg-[#174D32] text-white overflow-hidden">
        <div className="relative min-h-[460px] lg:min-h-[540px] flex items-end">
          <img
            src={resolveAssetUrl(HERO_FALLBACK_IMAGE)}
            alt="Government Graduate College Ghakhar Mandi Campus Building"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#103824]/95 via-[#174D32]/70 to-[#174D32]/30"
            aria-hidden="true"
          />
          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="max-w-3xl space-y-4">
              <div className="flex items-center gap-3">
                <CollegeEmblem imageUrl={siteContent.emblemImageUrl} size={52} />
                <p className="text-xs sm:text-sm font-medium tracking-wide text-[#D6E6DB]">
                  {siteContent.affiliation}
                </p>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight">
                {siteContent.welcomeHeading}
              </h1>
              <p className="text-base sm:text-lg text-[#EBF4EE] leading-relaxed max-w-2xl">
                {siteContent.welcomeSummary}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('portal')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-white text-[#174D32] hover:bg-[#EAF2EC] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>Enter BSCS Student Portal</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('programs')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-white/70 text-white hover:bg-white/10 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Explore BS Computer Science</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Institutional Ribbon Strip */}
        <div className="bg-[#123D27] border-t border-[#236641]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#B7D3C2]">Primary Program</p>
              <p className="font-semibold text-white">BS Computer Science (4 Years)</p>
            </div>
            <div>
              <p className="text-xs text-[#B7D3C2]">Degree Affiliation</p>
              <p className="font-semibold text-white">University of Gujrat (UOG)</p>
            </div>
            <div>
              <p className="text-xs text-[#B7D3C2]">Active Academic Cohort</p>
              <p className="font-semibold text-white tabular-nums">
                Semester 0{activeSemester?.number ?? 1} Active · 8-Semester Plan
              </p>
            </div>
            <div>
              <p className="text-xs text-[#B7D3C2]">Campus Location</p>
              <p className="font-semibold text-white">Ghakhar Mandi, Gujranwala</p>
            </div>
          </div>
        </div>
      </section>

      {/* College Introduction & Principal's Message */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
              About the Institution
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#174D32]">
              Academic Tradition in Ghakhar Mandi
            </h2>
            <p className="text-base text-[#2D4437] leading-relaxed">
              {siteContent.collegeIntro}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#174D32] hover:text-[#A66F52] transition-colors"
              >
                <span>Read College History & Vision</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Principal's Message Card */}
          <div className="lg:col-span-7 bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row gap-6 items-start">
              <div className="w-36 h-44 shrink-0 rounded-md overflow-hidden border border-[#D3E0D6] bg-[#EAF2EC] flex flex-col items-center justify-center text-center p-3">
                {siteContent.principalPhotoUrl ? (
                  <img
                    src={resolveAssetUrl(siteContent.principalPhotoUrl)}
                    alt={siteContent.principalName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="space-y-2 text-[#174D32]">
                    <UserCheck className="w-8 h-8 mx-auto opacity-75" aria-hidden="true" />
                    <p className="text-xs font-medium leading-snug">
                      Official Principal Photograph
                    </p>
                    <p className="text-[11px] text-[#4C6858]">Upload via Admin Panel</p>
                  </div>
                )}
              </div>
              <div className="space-y-3 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
                    Principal&apos;s Message
                  </p>
                  {!siteContent.principalVerified && (
                    <span className="text-xs text-[#6B7E72]">Editable Placeholder</span>
                  )}
                </div>
                <h3 className="font-serif text-xl font-bold text-[#174D32]">
                  {siteContent.principalName}
                </h3>
                <p className="text-xs text-[#4C6858]">{siteContent.principalDesignation}</p>
                <p className="text-sm text-[#2D4437] leading-relaxed">
                  {siteContent.principalMessage}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Academic Programs + Latest Announcements */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Academic Programs */}
          <div className="lg:col-span-7 bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAF2EC] pb-4">
              <div>
                <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
                  Academic Programs
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#174D32] mt-1">
                  BS Computer Science (4-Year Degree)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('programs')}
                className="text-sm font-semibold text-[#174D32] hover:text-[#236641] whitespace-nowrap"
              >
                All 8 Semesters →
              </button>
            </div>

            <p className="text-sm text-[#2D4437] leading-relaxed">
              {activeSemester?.description}
            </p>

            <div className="divide-y divide-[#EAF2EC]">
              {sem1Subjects.map((sub) => (
                <div key={sub.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#17281F]">{sub.name}</p>
                    <p className="text-xs text-[#4C6858] mt-0.5">
                      <span className="font-mono">{sub.code}</span> · {sub.instructorName}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#174D32] font-medium shrink-0">
                    {sub.creditHours} Cr. Hrs
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Latest Announcements */}
          <div className="lg:col-span-5 bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-[#EAF2EC] pb-4">
              <div>
                <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
                  Official Updates
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#174D32] mt-1">
                  Latest Notices
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notices')}
                className="text-sm font-semibold text-[#174D32] hover:text-[#236641] whitespace-nowrap"
              >
                View All →
              </button>
            </div>

            {latestNotices.length === 0 ? (
              <p className="text-sm text-[#4C6858] py-4">
                No public notices have been published yet.
              </p>
            ) : (
              <div className="divide-y divide-[#EAF2EC]">
                {latestNotices.map((notice) => (
                  <article key={notice.id} className="py-3.5 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#4C6858]">
                      <span className="font-semibold text-[#A66F52]">{notice.category}</span>
                      <span aria-hidden="true">·</span>
                      <time>{formatDate(notice.publishedAt)}</time>
                    </div>
                    <h3 className="font-serif text-base font-semibold text-[#17281F]">
                      {notice.title}
                    </h3>
                    <p className="text-xs text-[#4C6858] line-clamp-2 leading-relaxed">
                      {notice.body}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Admissions Info & Quick Portal Access */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
                Admissions
              </p>
              <h2 className="font-serif text-2xl font-bold text-[#174D32]">
                BSCS Admissions & Eligibility
              </h2>
              <p className="text-sm text-[#2D4437] leading-relaxed">
                Review admission procedure, required academic documents, UOG eligibility framework,
                and editable fee schedule placeholders before visiting the Admission Office.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('admissions')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#174D32] text-white hover:bg-[#236641] text-sm font-semibold transition-colors"
              >
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
                <span>Admissions Information</span>
              </button>
            </div>
          </div>

          <div className="bg-[#174D32] text-white rounded-md p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#E2B79E]">
                Private Academic Space
              </p>
              <h2 className="font-serif text-2xl font-bold text-white">
                BSCS Student Portal
              </h2>
              <p className="text-sm text-[#E4EFE8] leading-relaxed">
                Access class announcements, PDF study materials, assignments, presentation
                schedules, attendance summaries, and subject-wise marks using your shared BSCS
                portal access code.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('portal')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-white text-[#174D32] hover:bg-[#EAF2EC] text-sm font-semibold transition-colors"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Open Student Portal</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#8CB79D] text-white hover:bg-[#236641] text-sm font-medium transition-colors"
              >
                <span>Owner Admin Login</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function AboutPage({ siteContent }: { siteContent: PublicSiteContent }) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <header className="space-y-2 border-b border-[#D3E0D6] pb-6">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
          Institution Profile
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#174D32]">
          About {siteContent.collegeName}
        </h1>
        <p className="text-sm text-[#4C6858]">{siteContent.affiliation}</p>
      </header>

      <section className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#174D32]">College Introduction</h2>
        <p className="text-base text-[#2D4437] leading-relaxed">{siteContent.collegeIntro}</p>
      </section>

      <section className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#174D32]">
          History of the Institution
        </h2>
        <p className="text-base text-[#2D4437] leading-relaxed">{siteContent.collegeHistory}</p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-6 space-y-3">
          <h2 className="font-serif text-xl font-bold text-[#174D32]">Mission</h2>
          <p className="text-sm text-[#2D4437] leading-relaxed">{siteContent.mission}</p>
        </div>
        <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-6 space-y-3">
          <h2 className="font-serif text-xl font-bold text-[#174D32]">Vision</h2>
          <p className="text-sm text-[#2D4437] leading-relaxed">{siteContent.vision}</p>
        </div>
      </section>

      <section className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#174D32]">
          Affiliation with University of Gujrat (UOG)
        </h2>
        <p className="text-base text-[#2D4437] leading-relaxed">
          {siteContent.uogAffiliationDetails}
        </p>
      </section>

      <section className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-bold text-[#174D32]">
            Principal&apos;s Message
          </h2>
          {!siteContent.principalVerified && (
            <span className="text-xs text-[#6B7E72]">Editable Placeholder</span>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          <div className="w-36 h-44 shrink-0 rounded-md overflow-hidden border border-[#D3E0D6] bg-[#EAF2EC] flex items-center justify-center text-center p-3">
            {siteContent.principalPhotoUrl ? (
              <img
                src={resolveAssetUrl(siteContent.principalPhotoUrl)}
                alt={siteContent.principalName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <p className="text-xs text-[#4C6858]">Official Principal Portrait Placeholder</p>
            )}
          </div>
          <div className="space-y-2">
            <h3 className="font-serif text-lg font-bold text-[#174D32]">
              {siteContent.principalName}
            </h3>
            <p className="text-xs text-[#4C6858]">{siteContent.principalDesignation}</p>
            <p className="text-sm text-[#2D4437] leading-relaxed">
              {siteContent.principalMessage}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#174D32]">Campus Photographs</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {siteContent.gallery.slice(0, 4).map((item) => (
            <figure
              key={item.id}
              className="bg-white border border-[#D3E0D6] rounded-md overflow-hidden"
            >
              <div className="aspect-[16/10] bg-[#EAF2EC]">
                <img
                  src={resolveAssetUrl(item.imageUrl)}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="p-4 text-xs text-[#4C6858]">
                <span className="font-semibold text-[#17281F]">{item.title}</span> — {item.caption}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ProgramsPage({
  semesters,
  subjects,
  onNavigate,
}: {
  semesters: SemesterInfo[];
  subjects: Subject[];
  onNavigate: (route: AppRoute) => void;
}) {
  const [selectedSem, setSelectedSem] = useState<number>(1);
  const currentSemester = semesters.find((s) => s.number === selectedSem) || semesters[0];
  const semSubjects = subjects.filter((s) => s.semesterNumber === selectedSem);
  const totalCredits = semSubjects.reduce((sum, s) => sum + s.creditHours, 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <header className="space-y-3 border-b border-[#D3E0D6] pb-6">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
          Academic Programs · University of Gujrat Affiliation
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#174D32]">
          BS Computer Science (BSCS)
        </h1>
        <div className="flex flex-wrap items-center gap-4 text-sm text-[#4C6858]">
          <span>Duration: 4 Years</span>
          <span aria-hidden="true">·</span>
          <span>Structure: 8 Regular Semesters</span>
          <span aria-hidden="true">·</span>
          <span>Currently Active: Semester 01</span>
        </div>
      </header>

      <section className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-3">
        <h2 className="font-serif text-xl font-bold text-[#174D32]">Program Introduction</h2>
        <p className="text-sm sm:text-base text-[#2D4437] leading-relaxed">
          The four-year BS Computer Science degree program prepares students in computing
          fundamentals, programming, mathematics, systems architecture, databases, and software
          engineering under the approved University of Gujrat (UOG) curriculum. The portal is
          structured for all eight semesters so future cohorts can be activated seamlessly by the
          college administration.
        </p>
      </section>

      {/* 8-Semester Selector Grid */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl font-bold text-[#174D32]">
            Eight-Semester Structure
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('portal')}
            className="text-sm font-semibold text-[#174D32] hover:text-[#A66F52]"
          >
            Access BSCS Student Portal →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {semesters.map((sem) => {
            const active = sem.number === selectedSem;
            const isOpen = sem.status === 'active';
            return (
              <button
                key={sem.number}
                type="button"
                onClick={() => setSelectedSem(sem.number)}
                className={`p-3 rounded-md border text-left transition-colors ${
                  active
                    ? 'bg-[#174D32] text-white border-[#174D32]'
                    : 'bg-white text-[#17281F] border-[#D3E0D6] hover:bg-[#EAF2EC]'
                }`}
              >
                <p className="text-xs font-mono tabular-nums font-semibold">
                  Sem 0{sem.number}
                </p>
                <p
                  className={`text-[11px] mt-1 ${
                    active
                      ? 'text-[#D6E6DB]'
                      : isOpen
                        ? 'text-[#236641] font-semibold'
                        : 'text-[#6B7E72]'
                  }`}
                >
                  {isOpen ? 'Active' : 'Coming Soon'}
                </p>
              </button>
            );
          })}
        </div>

        {/* Selected Semester Details */}
        {currentSemester && (
          <div className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAF2EC] pb-4">
              <div>
                <p className="text-xs text-[#A66F52] font-semibold">
                  {currentSemester.status === 'active' ? 'Active Semester' : 'Coming Soon'} ·{' '}
                  {currentSemester.academicSession}
                </p>
                <h3 className="font-serif text-2xl font-bold text-[#174D32] mt-1">
                  {currentSemester.title}
                </h3>
                <p className="text-sm text-[#4C6858] mt-1">{currentSemester.description}</p>
              </div>
              {currentSemester.status === 'active' && (
                <div className="text-right">
                  <p className="text-xs text-[#4C6858]">Total Credit Hours</p>
                  <p className="text-xl font-mono tabular-nums font-bold text-[#174D32]">
                    {totalCredits} Cr. Hrs
                  </p>
                </div>
              )}
            </div>

            {currentSemester.status === 'coming_soon' ? (
              <div className="bg-[#F8F7F0] border border-[#D3E0D6] rounded-md p-6 text-center space-y-2">
                <BookOpen className="w-7 h-7 text-[#174D32] mx-auto opacity-80" aria-hidden="true" />
                <h4 className="font-serif text-lg font-semibold text-[#174D32]">
                  Semester 0{currentSemester.number} — Coming Soon
                </h4>
                <p className="text-sm text-[#4C6858] max-w-xl mx-auto">
                  Course outlines, credit hours, and class materials for Semester 0
                  {currentSemester.number} will appear here as soon as the college administration
                  activates this semester in the Admin Panel.
                </p>
              </div>
            ) : semSubjects.length === 0 ? (
              <p className="text-sm text-[#4C6858]">
                No subjects have been added to Semester 0{currentSemester.number} yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#D3E0D6] text-xs text-[#4C6858]">
                      <th className="py-2.5 pr-4 font-semibold">Course Code</th>
                      <th className="py-2.5 pr-4 font-semibold">Subject Title</th>
                      <th className="py-2.5 pr-4 font-semibold">Instructor</th>
                      <th className="py-2.5 text-right font-semibold">Credit Hours</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAF2EC] text-sm">
                    {semSubjects.map((sub) => (
                      <tr key={sub.id}>
                        <td className="py-3.5 pr-4 font-mono text-xs text-[#174D32] whitespace-nowrap">
                          {sub.code}
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-[#17281F]">{sub.name}</p>
                          <p className="text-xs text-[#4C6858] mt-0.5">{sub.description}</p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-[#4C6858] whitespace-nowrap">
                          {sub.instructorName}
                        </td>
                        <td className="py-3.5 text-right font-mono tabular-nums font-medium text-[#174D32]">
                          {sub.creditHours}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function AdmissionsPage({ siteContent }: { siteContent: PublicSiteContent }) {
  const { admissions } = siteContent;
  const sections = [
    ['Admission Procedure', admissions.procedure],
    ['Eligibility Criteria', admissions.eligibility],
    ['Required Documents', admissions.requiredDocuments],
    ['Application Information', admissions.applicationInfo],
    ['Admission Schedule', admissions.schedule],
    ['Fee Structure', admissions.feeStructure],
    ['Important Admission Notices', admissions.importantNotices],
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <header className="space-y-2 border-b border-[#D3E0D6] pb-6">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
          Admissions Office
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#174D32]">
          Admissions Information
        </h1>
        <p className="text-sm text-[#4C6858]">
          {siteContent.collegeName} · {siteContent.affiliation}
        </p>
      </header>

      {!admissions.verified && (
        <PlaceholderNoticeBanner label="Admission dates, fee figures, and eligibility cutoffs below are editable placeholders until officially notified and verified by the College Admission Office." />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {sections.map(([title, content]) => (
          <section
            key={title}
            className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-2.5"
          >
            <h2 className="font-serif text-xl font-bold text-[#174D32]">{title}</h2>
            <p className="text-sm text-[#2D4437] leading-relaxed whitespace-pre-line">{content}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export function RulesPage({ siteContent }: { siteContent: PublicSiteContent }) {
  const { rules } = siteContent;
  const sections = [
    ['Attendance Requirements', rules.attendance],
    ['Classroom Discipline', rules.discipline],
    ['Examination Rules', rules.examinations],
    ['Assignment Submission', rules.assignments],
    ['Academic Conduct', rules.academicConduct],
    ['General College Regulations', rules.generalRegulations],
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <header className="space-y-2 border-b border-[#D3E0D6] pb-6">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
          Academic & Campus Discipline
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#174D32]">
          Rules & Regulations
        </h1>
        <p className="text-sm text-[#4C6858]">
          Applicable to BS Computer Science and general college students
        </p>
      </header>

      {!rules.verified && (
        <PlaceholderNoticeBanner label="The policy summaries below are structured placeholders awaiting official confirmation from the College Discipline Committee and University of Gujrat regulations." />
      )}

      <div className="space-y-5">
        {sections.map(([title, body], idx) => (
          <section
            key={title}
            className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-2"
          >
            <h2 className="font-serif text-xl font-bold text-[#174D32]">
              0{idx + 1}. {title}
            </h2>
            <p className="text-sm text-[#2D4437] leading-relaxed whitespace-pre-line">{body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export function NoticeBoardPage({ notices }: { notices: NoticeItem[] }) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | NoticeCategory>('All');
  const [queryText, setQueryText] = useState('');

  const categories: ('All' | NoticeCategory)[] = [
    'All',
    'College',
    'UOG',
    'Examination',
    'Holiday',
    'Academic',
  ];

  const filtered = notices.filter((n) => {
    const matchCat = categoryFilter === 'All' || n.category === categoryFilter;
    const q = queryText.trim().toLowerCase();
    const matchQ =
      !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <header className="space-y-2 border-b border-[#D3E0D6] pb-6">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
          Chronological Circulars
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#174D32]">
          College Notice Board
        </h1>
        <p className="text-sm text-[#4C6858]">
          College notifications, University of Gujrat (UOG) updates, examination notices, and
          holiday announcements.
        </p>
      </header>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-[#174D32] text-white'
                  : 'bg-white border border-[#D3E0D6] text-[#2D4437] hover:bg-[#EAF2EC]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="w-4 h-4 text-[#4C6858] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search notices..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D3E0D6] rounded-md focus:outline-none focus:border-[#174D32]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#D3E0D6] rounded-md p-8 text-center text-sm text-[#4C6858]">
          No notices match your current filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((notice) => (
            <article
              key={notice.id}
              className="bg-white border border-[#D3E0D6] rounded-md p-6 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#4C6858]">
                <span className="font-semibold text-[#A66F52]">{notice.category}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  {formatDate(notice.publishedAt)}
                </span>
                <span aria-hidden="true">·</span>
                <span>Issued by {notice.authorName}</span>
                {notice.isPinned && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#174D32]">Pinned</span>
                  </>
                )}
              </div>
              <h2 className="font-serif text-xl font-bold text-[#17281F]">{notice.title}</h2>
              <p className="text-sm text-[#2D4437] leading-relaxed whitespace-pre-line">
                {notice.body}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function ContactPage({ siteContent }: { siteContent: PublicSiteContent }) {
  const mapsSearchUrl =
    'https://www.google.com/maps/search/?api=1&query=Government+Graduate+College+Ghakhar+Mandi+Gujranwala+Punjab+Pakistan';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <header className="space-y-2 border-b border-[#D3E0D6] pb-6">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#A66F52]">
          College Office & Campus Map
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#174D32]">
          Contact Information
        </h1>
        <p className="text-sm text-[#4C6858]">
          {siteContent.collegeName} · {siteContent.address}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-6 bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-5">
          <h2 className="font-serif text-2xl font-bold text-[#174D32]">College Contact Details</h2>

          <div className="space-y-4 text-sm text-[#2D4437]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#4C6858]">
                Address
              </p>
              <p className="mt-1 font-medium text-[#17281F]">{siteContent.address}</p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#4C6858]">
                Telephone Number
              </p>
              <p className="mt-1 font-medium text-[#17281F]">
                <span>{siteContent.telephone}</span>
              </p>
              {!siteContent.telephoneVerified && (
                <p className="text-xs text-[#A66F52] mt-1">
                  Verify the official college telephone number in Admin Panel before publishing.
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#4C6858]">
                Official Email
              </p>
              <p className="mt-1 font-medium text-[#17281F]">{siteContent.email}</p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#4C6858]">
                Office Visiting Hours
              </p>
              <p className="mt-1">{siteContent.officeHours}</p>
            </div>
          </div>
        </div>

        <div className="md:col-span-6 bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-[#174D32] font-semibold text-sm">
              <MapPin className="w-5 h-5" aria-hidden="true" />
              <span>Google Maps Location</span>
            </div>
            <h2 className="font-serif text-2xl font-bold text-[#174D32]">
              Ghakhar Mandi Campus, Gujranwala
            </h2>
            <p className="text-sm text-[#2D4437] leading-relaxed">
              Situated in Ghakhar Mandi along the Grand Trunk (GT) Road corridor in District
              Gujranwala, Punjab, Pakistan. Open Google Maps for live driving directions from
              Gujranwala, Wazirabad, and nearby towns.
            </p>
            <div className="bg-white border border-[#D3E0D6] rounded-md p-4 text-xs font-mono text-[#174D32] space-y-1">
              <p>Town: Ghakhar Mandi (Tehsil Wazirabad / Gujranwala)</p>
              <p>Province: Punjab, Pakistan</p>
              <p>Approx. Coordinates: 32.3016° N, 74.1422° E</p>
            </div>
          </div>

          <a
            href={mapsSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#174D32] text-white hover:bg-[#236641] text-sm font-semibold transition-colors"
          >
            <span>Open Campus Location in Google Maps</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}

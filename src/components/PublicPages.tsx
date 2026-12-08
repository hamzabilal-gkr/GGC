import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Lock,
} from 'lucide-react';
import { formatDate, resolveAssetUrl } from '../lib/api.ts';
import type {
  NoticeItem,
  PublicSiteContent,
} from '../types.ts';
import type { AppRoute } from './Header.tsx';

interface HomePageProps {
  siteContent: PublicSiteContent;
  onNavigate: (route: AppRoute) => void;
}

const HERO_FALLBACK_IMAGE = '/src/assets/images/college_building_hero_1796674878445.jpg';

export function HomePage({
  siteContent,
  onNavigate,
}: HomePageProps) {
  return (
    <div>
      {/* Compact Hero Section with Small Campus Photo */}
      <section className="bg-[#174D32] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 sm:pt-8 sm:pb-10">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex-1 max-w-2xl space-y-3">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight">
                {siteContent.welcomeHeading}
              </h1>
              <p className="text-sm sm:text-base text-[#EBF4EE] leading-relaxed">
                {siteContent.welcomeSummary}
              </p>
              <div className="pt-1.5 flex flex-wrap items-center gap-3">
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
                  onClick={() => onNavigate('notices')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-white/70 text-white hover:bg-white/10 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>View Notice Board</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="shrink-0 w-full sm:w-64 md:w-72">
              <div className="rounded-lg overflow-hidden border border-white/25 shadow-md bg-[#103824]">
                <img
                  src={resolveAssetUrl(HERO_FALLBACK_IMAGE)}
                  alt="Government Graduate College Ghakhar Mandi Campus Building"
                  referrerPolicy="no-referrer"
                  className="w-full h-36 sm:h-40 object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* College Introduction Below the Campus Picture */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        <div className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-3">
          <h2 className="text-xl sm:text-2xl font-bold text-[#174D32]">
            College Introduction
          </h2>
          <p className="text-sm sm:text-base text-[#2D4437] leading-relaxed">
            {siteContent.collegeIntro}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-6 space-y-2.5">
            <h3 className="text-lg font-bold text-[#174D32]">Mission</h3>
            <p className="text-sm text-[#2D4437] leading-relaxed">{siteContent.mission}</p>
          </div>
          <div className="bg-[#EAF2EC] border border-[#C6DACB] rounded-md p-6 space-y-2.5">
            <h3 className="text-lg font-bold text-[#174D32]">Vision</h3>
            <p className="text-sm text-[#2D4437] leading-relaxed">{siteContent.vision}</p>
          </div>
        </div>

        <div className="bg-white border border-[#D3E0D6] rounded-md p-6 sm:p-8 space-y-3">
          <h2 className="text-xl font-bold text-[#174D32]">
            Affiliation with University of Gujrat (UOG)
          </h2>
          <p className="text-sm sm:text-base text-[#2D4437] leading-relaxed">
            {siteContent.uogAffiliationDetails}
          </p>
        </div>
      </section>
    </div>
  );
}

export function AboutPage({
  siteContent,
  onNavigate,
}: {
  siteContent: PublicSiteContent;
  onNavigate?: (route: AppRoute) => void;
}) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {onNavigate && (
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174D32] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </button>
      )}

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
    </div>
  );
}

export function NoticeBoardPage({
  notices,
  onNavigate,
}: {
  notices: NoticeItem[];
  onNavigate?: (route: AppRoute) => void;
}) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-10 space-y-5">
      {onNavigate && (
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174D32] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </button>
      )}

      <header className="space-y-1.5 border-b border-[#D3E0D6] pb-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#174D32]">
          College Notice Board
        </h1>
        <p className="text-sm text-[#4C6858]">
          College notifications, University of Gujrat (UOG) updates, examination notices, and
          holiday announcements.
        </p>
      </header>

      {notices.length === 0 ? (
        <div className="bg-white border border-[#D3E0D6] rounded-md p-8 text-center text-sm text-[#4C6858]">
          No notices have been published yet.
        </div>
      ) : (
        <div className="space-y-4">
          {notices.map((notice) => (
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
                {notice.isPinned && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#174D32]">Pinned</span>
                  </>
                )}
              </div>
              <h2 className="text-xl font-bold text-[#17281F]">{notice.title}</h2>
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

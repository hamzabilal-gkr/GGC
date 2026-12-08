import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Lock,
  Search,
} from 'lucide-react';
import { CollegeEmblem } from './CollegeEmblem.tsx';
import { formatDate, resolveAssetUrl } from '../lib/api.ts';
import type {
  NoticeCategory,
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 lg:py-14">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div className="flex-1 max-w-2xl space-y-4">
              <div className="flex items-center gap-3">
                <CollegeEmblem imageUrl={siteContent.emblemImageUrl} size={46} />
                <p className="text-xs sm:text-sm font-medium tracking-wide text-[#D6E6DB]">
                  {siteContent.affiliation}
                </p>
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight">
                {siteContent.welcomeHeading}
              </h1>
              <p className="text-sm sm:text-base text-[#EBF4EE] leading-relaxed">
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
                  className="w-full h-40 sm:h-44 object-cover"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Institutional Ribbon Strip */}
        <div className="bg-[#123D27] border-t border-[#236641]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#B7D3C2]">Degree Affiliation</p>
              <p className="font-semibold text-white">University of Gujrat (UOG)</p>
            </div>
            <div>
              <p className="text-xs text-[#B7D3C2]">Campus Location</p>
              <p className="font-semibold text-white">Ghakhar Mandi, Gujranwala</p>
            </div>
            <div>
              <p className="text-xs text-[#B7D3C2]">College Telephone</p>
              <p className="font-semibold text-white">{siteContent.telephone}</p>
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

import { useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { CollegeEmblem } from './CollegeEmblem.tsx';

export type AppRoute =
  | 'home'
  | 'about'
  | 'programs'
  | 'admissions'
  | 'rules'
  | 'notices'
  | 'contact'
  | 'portal'
  | 'admin';

interface HeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  emblemImageUrl?: string;
}

export function Header({ currentRoute, onNavigate, emblemImageUrl }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [campusMenuOpen, setCampusMenuOpen] = useState(false);

  const go = (route: AppRoute) => {
    onNavigate(route);
    setMobileOpen(false);
    setCampusMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 pb-0.5 border-b-2 ${
      active
        ? 'text-[#174D32] border-[#174D32]'
        : 'text-[#2D4437] border-transparent hover:text-[#174D32] hover:border-[#236641]/40'
    }`;

  const isCampusSubRoute =
    currentRoute === 'rules' || currentRoute === 'contact';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#D3E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title (Single-Line Wordmark) */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174D32] rounded"
        >
          <CollegeEmblem imageUrl={emblemImageUrl} size={36} />
          <span className="font-serif text-base sm:text-lg font-bold tracking-tight text-[#174D32] whitespace-nowrap shrink-0">
            GGC Ghakhar Mandi
          </span>
        </button>

        {/* Zone 2: 5 Concise Single-Line Navigation Links */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary Navigation">
          <button
            type="button"
            onClick={() => go('home')}
            className={navLinkClass(currentRoute === 'home')}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => go('about')}
            className={navLinkClass(currentRoute === 'about')}
          >
            About
          </button>
          <button
            type="button"
            onClick={() => go('programs')}
            className={navLinkClass(currentRoute === 'programs')}
          >
            Programs
          </button>
          <button
            type="button"
            onClick={() => go('admissions')}
            className={navLinkClass(currentRoute === 'admissions')}
          >
            Admissions
          </button>
          <button
            type="button"
            onClick={() => go('notices')}
            className={navLinkClass(currentRoute === 'notices')}
          >
            Notices
          </button>

          <div
            className="relative"
            onMouseLeave={() => setCampusMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => setCampusMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1 ${navLinkClass(isCampusSubRoute)}`}
              aria-expanded={campusMenuOpen}
            >
              <span>Campus</span>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            {campusMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-white border border-[#D3E0D6] rounded-md shadow-sm py-1.5 z-50">
                <button
                  type="button"
                  onClick={() => go('rules')}
                  className="w-full text-left px-4 py-2 text-sm text-[#17281F] hover:bg-[#EAF2EC] hover:text-[#174D32] transition-colors"
                >
                  Rules & Regulations
                </button>
                <button
                  type="button"
                  onClick={() => go('contact')}
                  className="w-full text-left px-4 py-2 text-sm text-[#17281F] hover:bg-[#EAF2EC] hover:text-[#174D32] transition-colors"
                >
                  Contact & Location
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: 1 Primary CTA Action + Mobile Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go('portal')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#174D32] hover:bg-[#236641] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174D32]"
          >
            Student Portal
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-md border border-[#D3E0D6] text-[#174D32] hover:bg-[#EAF2EC]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-[#D3E0D6] px-4 py-4 space-y-1">
          {(
            [
              ['home', 'Home'],
              ['about', 'About College'],
              ['programs', 'Academic Programs (BSCS)'],
              ['admissions', 'Admissions'],
              ['rules', 'Rules & Regulations'],
              ['notices', 'Notice Board'],
              ['contact', 'Contact'],
            ] as [AppRoute, string][]
          ).map(([route, label]) => (
            <button
              key={route}
              type="button"
              onClick={() => go(route)}
              className={`w-full text-left px-3 py-2.5 rounded-md text-sm font-medium ${
                currentRoute === route
                  ? 'bg-[#EAF2EC] text-[#174D32] font-semibold'
                  : 'text-[#17281F] hover:bg-[#F8F7F0]'
              }`}
            >
              {label}
            </button>
          ))}
          <div className="pt-3 mt-2 border-t border-[#D3E0D6] flex flex-col gap-2">
            <button
              type="button"
              onClick={() => go('portal')}
              className="w-full py-2.5 px-4 rounded-md bg-[#174D32] text-white text-sm font-semibold text-center"
            >
              BSCS Student Portal
            </button>
            <button
              type="button"
              onClick={() => go('admin')}
              className="w-full py-2.5 px-4 rounded-md border border-[#174D32] text-[#174D32] text-sm font-semibold text-center"
            >
              Owner Admin Panel
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

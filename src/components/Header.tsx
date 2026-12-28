import { resolveAssetUrl } from '../lib/api.ts';
import { CollegeEmblem } from './CollegeEmblem.tsx';

export type AppRoute =
  | 'home'
  | 'about'
  | 'notices'
  | 'portal'
  | 'admin';

interface HeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  emblemImageUrl?: string;
}

export function Header({ currentRoute, onNavigate, emblemImageUrl }: HeaderProps) {
  const go = (route: AppRoute) => {
    onNavigate(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 pb-0.5 border-b-2 ${
      active
        ? 'text-[#174D32] border-[#174D32]'
        : 'text-[#2D4437] border-transparent hover:text-[#174D32] hover:border-[#236641]/40'
    }`;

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
          <span className="text-base sm:text-lg font-bold tracking-tight text-[#174D32] whitespace-nowrap shrink-0">
            GGC Ghakhar Mandi
          </span>
        </button>

        {/* Zone 2: Concise Single-Line Navigation Links */}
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
        </nav>

        {/* Zone 3: Primary CTA Action + College Facebook Logo */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go('portal')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#174D32] hover:bg-[#236641] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174D32]"
          >
            Student Portal
          </button>

          <a
            href="https://www.uog.edu.pk/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="University of Gujrat Official Website"
            title="University of Gujrat (UOG)"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full overflow-hidden hover:opacity-90 transition-opacity duration-150 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174D32]"
          >
            <img
              src={resolveAssetUrl('/assets/aistudio/card_uog_1667423b.jpg')}
              alt="University of Gujrat (UOG)"
              width={36}
              height={36}
              className="w-9 h-9 rounded-full object-cover scale-[1.04]"
            />
          </a>

          <a
            href="https://www.facebook.com/profile.php?id=61565505551279"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Government Graduate College Ghakhar Mandi Facebook Page"
            title="Facebook"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white transition-colors duration-150 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1877F2]"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 fill-current"
              aria-hidden="true"
            >
              <path d="M13.5 22v-8.25h2.77l.41-3.22H13.5V8.48c0-.93.26-1.57 1.6-1.57h1.71V4.03c-.3-.04-1.31-.13-2.49-.13-2.46 0-4.15 1.5-4.15 4.26v2.37H7.38v3.22h2.79V22h3.33z" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}

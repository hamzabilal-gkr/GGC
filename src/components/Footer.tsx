import type { PublicSiteContent } from '../types.ts';
import type { AppRoute } from './Header.tsx';

interface FooterProps {
  siteContent: PublicSiteContent;
  onNavigate?: (route: AppRoute) => void;
}

export function Footer({ siteContent }: FooterProps) {
  return (
    <footer className="bg-[#174D32] text-white border-t border-[#236641]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-[#236641]">
          <div>
            <p className="text-[11px] text-[#B7D3C2]">Degree Affiliation</p>
            <p className="text-xs font-medium text-white">University of Gujrat (UOG)</p>
          </div>
          <div>
            <p className="text-[11px] text-[#B7D3C2]">Campus Location</p>
            <p className="text-xs font-medium text-white">Ghakhar Mandi, Gujranwala</p>
          </div>
          <div>
            <p className="text-[11px] text-[#B7D3C2]">College Telephone</p>
            <p className="text-xs font-medium text-white tabular-nums">{siteContent.telephone}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#C8DDD0]">
          <p className="text-[10px] leading-[17px]">
            © {new Date().getFullYear()} {siteContent.collegeName}. Affiliated with University of Gujrat (UOG).
          </p>
          <p className="text-[10px] leading-[16px] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>BS Computer Science Department · Academic Portal</span>
            <span className="hidden sm:inline text-[#4C7C60]" aria-hidden="true">|</span>
            <span>
              Built by{' '}
              <a
                href="mailto:hamzabilal.gkr@gmail.com"
                className="text-white hover:text-[#E6EFE9] underline underline-offset-2 transition-colors"
              >
                hamzabilal.gkr@gmail.com
              </a>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}

import { CollegeEmblem } from './CollegeEmblem.tsx';
import type { PublicSiteContent } from '../types.ts';
import type { AppRoute } from './Header.tsx';

interface FooterProps {
  siteContent: PublicSiteContent;
  onNavigate: (route: AppRoute) => void;
}

export function Footer({ siteContent, onNavigate }: FooterProps) {
  const go = (route: AppRoute) => {
    onNavigate(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-[#174D32] text-white border-t border-[#236641]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <CollegeEmblem imageUrl={siteContent.emblemImageUrl} size={46} />
              <div>
                <h2 className="font-serif text-lg font-semibold text-white">
                  {siteContent.collegeName}
                </h2>
                <p className="text-xs text-[#D6E6DB] mt-0.5">{siteContent.affiliation}</p>
              </div>
            </div>
            <p className="text-sm text-[#E4EFE8] leading-relaxed max-w-md">
              {siteContent.address}
            </p>
            <div className="text-xs text-[#D6E6DB] space-y-1">
              <p>
                Telephone: {siteContent.telephone}
                {!siteContent.telephoneVerified && ' (Verify before publishing)'}
              </p>
              <p>Office Hours: {siteContent.officeHours}</p>
            </div>
          </div>

          <div className="md:col-span-4">
            <h3 className="font-serif text-sm font-semibold text-white mb-4">
              College Directory
            </h3>
            <div className="grid grid-cols-2 gap-y-2.5 gap-x-6 text-sm text-[#E4EFE8]">
              <button type="button" onClick={() => go('home')} className="text-left hover:text-white">
                Home
              </button>
              <button type="button" onClick={() => go('about')} className="text-left hover:text-white">
                About College
              </button>
              <button type="button" onClick={() => go('programs')} className="text-left hover:text-white">
                Academic Programs
              </button>
              <button type="button" onClick={() => go('admissions')} className="text-left hover:text-white">
                Admissions
              </button>
              <button type="button" onClick={() => go('rules')} className="text-left hover:text-white">
                Rules & Regulations
              </button>
              <button type="button" onClick={() => go('notices')} className="text-left hover:text-white">
                Notice Board
              </button>
              <button type="button" onClick={() => go('contact')} className="text-left hover:text-white">
                Contact
              </button>
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="font-serif text-sm font-semibold text-white mb-4">
              Academic Portals
            </h3>
            <button
              type="button"
              onClick={() => go('portal')}
              className="w-full py-2.5 px-4 rounded-md bg-white text-[#174D32] hover:bg-[#EAF2EC] text-sm font-semibold text-center transition-colors"
            >
              BSCS Student Portal
            </button>
            <button
              type="button"
              onClick={() => go('admin')}
              className="w-full py-2.5 px-4 rounded-md border border-[#8CB79D] text-white hover:bg-[#236641] text-sm font-medium text-center transition-colors"
            >
              Owner Admin Login
            </button>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#236641] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#C8DDD0]">
          <p>
            © {new Date().getFullYear()} {siteContent.collegeName}. Affiliated with University of Gujrat (UOG).
          </p>
          <p>BS Computer Science Department · Academic Portal</p>
        </div>
      </div>
    </footer>
  );
}

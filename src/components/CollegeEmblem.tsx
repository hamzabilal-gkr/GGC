import { resolveAssetUrl } from '../lib/api.ts';

interface CollegeEmblemProps {
  imageUrl?: string;
  size?: number;
}

export function CollegeEmblem({ imageUrl, size = 44 }: CollegeEmblemProps) {
  if (imageUrl) {
    return (
      <img
        src={resolveAssetUrl(imageUrl)}
        alt="Government Graduate College Ghakhar Mandi Emblem"
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className="rounded-full object-cover border border-[#174D32]/30 bg-white shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label="Government Graduate College Ghakhar Mandi Traditional Crest"
      className="shrink-0"
    >
      <circle cx="32" cy="32" r="30" fill="#FFFFFF" stroke="#174D32" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="24" fill="#EAF2EC" stroke="#236641" strokeWidth="1" />
      <path
        d="M19 25.5C23.5 23.5 28.5 24 32 27C35.5 24 40.5 23.5 45 25.5V41.5C40.5 39.5 35.5 40 32 42.5C28.5 40 23.5 39.5 19 41.5V25.5Z"
        fill="#FFFFFF"
        stroke="#174D32"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <line x1="32" y1="27" x2="32" y2="42.5" stroke="#174D32" strokeWidth="1.5" />
      <path
        d="M32 13L33.4 16.8L37.4 16.8L34.2 19.1L35.4 22.9L32 20.6L28.6 22.9L29.8 19.1L26.6 16.8L30.6 16.8L32 13Z"
        fill="#A66F52"
      />
    </svg>
  );
}

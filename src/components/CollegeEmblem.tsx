import { resolveAssetUrl } from '../lib/api.ts';

interface CollegeEmblemProps {
  imageUrl?: string;
  size?: number;
}

const DEFAULT_EMBLEM_IMAGE = '/assets/aistudio/Card_5389094e.png';

export function CollegeEmblem({ imageUrl, size = 44 }: CollegeEmblemProps) {
  const src = resolveAssetUrl(imageUrl || DEFAULT_EMBLEM_IMAGE);

  return (
    <img
      src={src}
      alt="Government Graduate College Ghakhar Mandi Emblem"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className="rounded-full object-contain bg-white shrink-0"
      style={{ width: size, height: size }}
    />
  );
}

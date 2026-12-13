export const SMART_MALL_LOGO_SRC = '/assets/aistudio/file_00000000449c82119cebf32a736fd622_eb1080c8.png';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function AppLogo({ size = 'md', className = '' }: AppLogoProps) {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 rounded-lg p-0.5'
      : size === 'lg'
        ? 'w-11 h-11 rounded-xl p-0.5'
        : 'w-9 h-9 rounded-xl p-0.5';

  return (
    <span
      className={`inline-flex items-center justify-center bg-white border border-slate-200/80 shadow-sm overflow-hidden shrink-0 ${dims} ${className}`}
    >
      <img
        src={SMART_MALL_LOGO_SRC}
        alt="SMART MALL emblem"
        className="w-full h-full object-contain"
      />
    </span>
  );
}

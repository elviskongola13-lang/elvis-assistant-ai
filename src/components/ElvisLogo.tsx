interface ElvisLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-8 w-8', svg: 'h-5 w-5', text: 'text-base' },
  md: { box: 'h-9 w-9', svg: 'h-5 w-5', text: 'text-lg' },
  lg: { box: 'h-14 w-14', svg: 'h-8 w-8', text: 'text-2xl' },
};

export function ElvisLogo({ size = 'md', showWordmark = true, className = '' }: ElvisLogoProps) {
  const dims = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <div
        className={`${dims.box} relative flex items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-500 to-blue-500 shadow-lg shadow-indigo-500/20 ring-1 ring-white/20`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={dims.svg}
        >
          {/* Crisp geometric E-prism mark */}
          <path
            d="M8.5 7.5H23.5L20.5 11.75H12.75V14.25H19.5L17.25 17.75H12.75V20.25H23.5L20.5 24.5H8.5V7.5Z"
            fill="white"
          />
          <circle cx="23" cy="16" r="2" fill="white" fillOpacity="0.92" />
        </svg>
      </div>
      {showWordmark && (
        <span
          className={`${dims.text} font-display font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-white`}
        >
          ELVIS{' '}
          <span className="bg-gradient-to-r from-violet-500 via-indigo-400 to-blue-400 bg-clip-text text-transparent">
            AI
          </span>
        </span>
      )}
    </div>
  );
}

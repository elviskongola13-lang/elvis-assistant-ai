import { Home, MessageSquare, Image as ImageIcon, History, Settings } from 'lucide-react';
import type { ViewId } from '../types';

interface MobileBottomNavProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
}

const TABS: Array<{ id: ViewId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function MobileBottomNav({ activeView, onNavigate }: MobileBottomNavProps) {
  return (
    <nav
      className="lg:hidden shrink-0 border-t border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md pb-safe"
      aria-label="Quick navigation"
    >
      <div className="grid grid-cols-5 h-14">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.25 : 1.75} />
              <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

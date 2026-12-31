import {
  Home,
  MessageSquare,
  Image as ImageIcon,
  History,
  Settings,
  Info,
  Plus,
  X,
  Trash2,
  Crown,
  LogIn,
  LogOut,
} from 'lucide-react';
import { ElvisLogo } from './ElvisLogo';
import { useAuth } from './AuthProvider';
import type { Conversation, ViewId } from '../types';

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onNewChat: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'AI Chat', icon: MessageSquare },
  { id: 'images', label: 'Create Images', icon: ImageIcon },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About ELVIS AI', icon: Info },
];

export function Sidebar({
  activeView,
  onNavigate,
  onNewChat,
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  isOpen,
  onClose,
}: SidebarProps) {
  const recent = conversations.slice(0, 8);

  const handleNav = (view: ViewId) => {
    onNavigate(view);
    onClose();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[272px] flex flex-col bg-white dark:bg-[#0B1120] border-r border-slate-200 dark:border-slate-800/80 transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
        aria-label="Primary navigation"
      >
        {/* Brand header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-200/80 dark:border-slate-800/70 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex items-center rounded-lg focus-visible:outline-indigo-500"
            aria-label="Go to ELVIS AI Home"
          >
            <ElvisLogo size="sm" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* New Chat primary button */}
        <div className="p-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-medium shadow-md shadow-indigo-600/20 active:scale-[0.99] transition-all whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>New Chat</span>
          </button>
        </div>

        {/* Primary nav items */}
        <nav className="px-3 pb-3 space-y-1 shrink-0">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNav(id)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-indigo-600 dark:text-indigo-400' : ''}`} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Recent conversations */}
        <div className="flex-1 min-h-0 flex flex-col border-t border-slate-200/80 dark:border-slate-800/70">
          <div className="flex items-center justify-between px-4 pt-3 pb-1.5 shrink-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Recent conversations
            </span>
            {conversations.length > 0 && (
              <button
                type="button"
                onClick={() => handleNav('history')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
              >
                View all
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto elvis-scroll px-3 pb-4 space-y-0.5">
            {recent.length === 0 ? (
              <p className="px-2 py-3 text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
                Your saved conversations will appear here after you start chatting.
              </p>
            ) : (
              recent.map((conv) => {
                const isSelected = activeView === 'chat' && conv.id === activeConversationId;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center gap-1 rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/80'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onClose();
                      }}
                      className="flex-1 min-w-0 min-h-[40px] px-2.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-300 truncate"
                      title={conv.title}
                    >
                      {conv.title}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      className="min-h-[36px] min-w-[36px] mr-0.5 flex items-center justify-center rounded-md text-slate-400 opacity-70 lg:opacity-0 lg:group-hover:opacity-100 hover:text-rose-500 hover:bg-rose-500/10 transition-all"
                      aria-label={`Delete conversation ${conv.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Account & Plan */}
        <SidebarAccountSection />

        {/* Quiet footer */}
        <div className="px-4 py-3 border-t border-slate-200/80 dark:border-slate-800/70 text-[11px] text-slate-500 dark:text-slate-500 shrink-0 pb-safe">
          ELVIS AI · English &amp; Kiswahili
        </div>
      </aside>
    </>
  );
}

function SidebarAccountSection() {
  const { user, authReady, signingIn, signInWithGoogle, signOutUser, account } = useAuth();

  if (!authReady) {
    return null;
  }

  if (!user) {
    return (
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/70 shrink-0">
        <button
          type="button"
          onClick={() => {
            void signInWithGoogle();
          }}
          disabled={signingIn}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-indigo-400 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-50 transition-colors"
        >
          <LogIn className="h-4 w-4 shrink-0 text-indigo-500" />
          <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
        </button>
      </div>
    );
  }

  const initials = (user.displayName || user.email || 'U')
    .trim()
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="px-3 py-2.5 border-t border-slate-200/80 dark:border-slate-800/70 shrink-0 flex items-center gap-2.5">
      {user.photoURL ? (
        <img
          src={user.photoURL}
          alt={user.displayName || 'Account avatar'}
          referrerPolicy="no-referrer"
          className="h-9 w-9 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
        />
      ) : (
        <div className="h-9 w-9 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
          {initials}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
          {user.displayName || user.email}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums">
          {account.plan === 'pro' ? (
            <>
              <Crown className="h-3 w-3 text-violet-500 shrink-0" />
              <span>Pro · {account.remaining}/{account.limit}</span>
            </>
          ) : (
            <span>Free · {account.remaining}/{account.limit} left</span>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          void signOutUser();
        }}
        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}


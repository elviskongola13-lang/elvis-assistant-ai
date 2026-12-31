import { useMemo, useState } from 'react';
import { MessageSquare, Plus, Search, Trash2 } from 'lucide-react';
import { formatRelativeTime } from '../utils/storage';
import type { Conversation } from '../types';

interface HistoryViewProps {
  conversations: Conversation[];
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onClearAll: () => void;
  onNewChat: () => void;
}

export function HistoryView({
  conversations,
  onSelectConversation,
  onDeleteConversation,
  onClearAll,
  onNewChat,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [conversations, query]);

  return (
    <div className="flex-1 overflow-y-auto elvis-scroll elvis-ambient-canvas">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              History
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Revisit, search, or manage your saved conversations on this device.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNewChat}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-medium whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>New Chat</span>
            </button>
            {conversations.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 text-sm font-medium whitespace-nowrap transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                <span>Clear all</span>
              </button>
            )}
          </div>
        </header>

        {confirmClearAll && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-rose-900 dark:text-rose-100">
              Delete all {conversations.length} saved conversations? This cannot be undone.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClearAll(false);
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white"
              >
                Delete all
              </button>
            </div>
          </div>
        )}

        {/* Search input */}
        {conversations.length > 0 && (
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations..."
              aria-label="Search conversations"
              className="w-full min-h-[46px] pl-11 pr-4 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        )}

        {/* List */}
        {conversations.length === 0 ? (
          <div className="p-12 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700/80 text-center space-y-3">
            <MessageSquare className="h-9 w-9 mx-auto text-slate-400 dark:text-slate-500" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              No saved chats yet
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
              Start your first conversation with ELVIS AI and it will be saved here automatically.
            </p>
            <button
              type="button"
              onClick={onNewChat}
              className="mt-2 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Start Chatting</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 rounded-3xl border border-slate-200 dark:border-slate-800 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No conversations match &ldquo;{query}&rdquo;.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 overflow-hidden">
            {filtered.map((conv) => {
              const lastMsg = conv.messages[conv.messages.length - 1];
              const snippet = lastMsg?.content.replace(/\s+/g, ' ').trim() || '';
              return (
                <div
                  key={conv.id}
                  className="flex items-center gap-2 px-4 sm:px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className="flex-1 min-w-0 text-left space-y-1"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                        {conv.title}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                        {formatRelativeTime(conv.updatedAt)}
                      </span>
                    </div>
                    {snippet && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 truncate">
                        {snippet}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-500 tabular-nums">
                      {conv.messages.length} {conv.messages.length === 1 ? 'message' : 'messages'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteConversation(conv.id)}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                    aria-label={`Delete ${conv.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

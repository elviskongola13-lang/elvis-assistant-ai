/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { ElvisLogo } from './components/ElvisLogo';
import { Sidebar } from './components/Sidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { WelcomeView } from './components/WelcomeView';
import { ChatView } from './components/ChatView';
import { ImagesView } from './components/ImagesView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { AboutView } from './components/AboutView';
import { UpgradeModal } from './components/UpgradeModal';
import { fetchApiStatus, streamChat } from './utils/api';
import {
  createId,
  deriveTitle,
  loadConversations,
  loadImages,
  loadLanguage,
  loadTheme,
  loadVoiceSettings,
  saveConversations,
  saveImages,
  saveLanguage,
  saveTheme,
  saveVoiceSettings,
} from './utils/storage';
import type {
  ApiStatus,
  ChatMessage,
  Conversation,
  GeneratedImageItem,
  LanguagePreference,
  ThemeMode,
  ViewId,
  VoiceSettings,
} from './types';

const VIEW_TITLES: Record<ViewId, string> = {
  home: 'ELVIS AI',
  chat: 'AI Chat',
  images: 'Create Images',
  history: 'History',
  settings: 'Settings',
  about: 'About ELVIS AI',
};

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [language, setLanguage] = useState<LanguagePreference>(() => loadLanguage());
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => loadVoiceSettings());
  const [useSearch, setUseSearch] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [draftMessages, setDraftMessages] = useState<ChatMessage[]>([]);

  const [images, setImages] = useState<GeneratedImageItem[]>(() => loadImages());

  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  // Sync Tailwind v4 class-based dark mode + Android browser theme-color
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#060913' : '#f8fafc');
    }
  }, [theme]);

  useEffect(() => {
    saveLanguage(language);
  }, [language]);

  useEffect(() => {
    saveVoiceSettings(voiceSettings);
  }, [voiceSettings]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveImages(images);
  }, [images]);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const status = await fetchApiStatus();
      setApiStatus(status);
    } catch {
      setApiStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  // Cancel any in-flight stream on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;
  const activeMessages = activeConversation ? activeConversation.messages : draftMessages;

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightRef.current = false;
  }, []);

  const handleNewChat = useCallback(() => {
    stopGeneration();
    setIsGenerating(false);
    setActiveConversationId(null);
    setDraftMessages([]);
    setActiveView('chat');
  }, [stopGeneration]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      stopGeneration();
      setIsGenerating(false);
      setActiveConversationId(id);
      setDraftMessages([]);
      setActiveView('chat');
    },
    [stopGeneration],
  );

  const handleDeleteConversation = useCallback(
    (id: string) => {
      if (id === activeConversationId) {
        stopGeneration();
        setIsGenerating(false);
        setActiveConversationId(null);
        setDraftMessages([]);
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
    },
    [activeConversationId, stopGeneration],
  );

  const handleClearCurrentConversation = useCallback(() => {
    stopGeneration();
    setIsGenerating(false);
    if (activeConversationId) {
      setConversations((prev) => prev.filter((c) => c.id !== activeConversationId));
      setActiveConversationId(null);
    }
    setDraftMessages([]);
  }, [activeConversationId, stopGeneration]);

  const handleClearAllHistory = useCallback(() => {
    stopGeneration();
    setIsGenerating(false);
    setConversations([]);
    setActiveConversationId(null);
    setDraftMessages([]);
  }, [stopGeneration]);

  const handleAddImages = useCallback((items: GeneratedImageItem[]) => {
    setImages((prev) => [...items, ...prev]);
  }, []);

  const handleDeleteImage = useCallback((id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  }, []);

  const handleClearImages = useCallback(() => {
    setImages([]);
  }, []);

  const handleSendMessage = useCallback(
    async (text: string, forceNewConversation = false) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      // Prevent duplicate concurrent requests when sending rapidly
      if (!forceNewConversation && inFlightRef.current) {
        return;
      }

      // Stop any lingering stream before starting a fresh turn
      stopGeneration();
      inFlightRef.current = true;

      const now = Date.now();
      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        content: trimmed,
        createdAt: now,
      };
      const assistantMsgId = createId('msg');
      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: now + 1,
      };

      // Resolve target conversation ID synchronously
      const currentId = forceNewConversation ? null : activeConversationId;
      let targetId = currentId;
      let priorHistory: ChatMessage[] = [];

      if (targetId) {
        const existing = conversations.find((c) => c.id === targetId);
        priorHistory = existing ? existing.messages : [];
      } else {
        targetId = createId('conv');
        const newConv: Conversation = {
          id: targetId,
          title: deriveTitle(trimmed),
          messages: [userMsg, assistantPlaceholder],
          createdAt: now,
          updatedAt: now,
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(targetId);
        setDraftMessages([]);
      }

      if (currentId) {
        setConversations((prev) => {
          const updated = prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  messages: [...c.messages, userMsg, assistantPlaceholder],
                  updatedAt: now,
                }
              : c,
          );
          return updated.sort((a, b) => b.updatedAt - a.updatedAt);
        });
      }

      // Build clean context payload omitting failed/empty messages
      const apiHistory = [
        ...priorHistory
          .filter((m) => !m.error && m.content.trim().length > 0)
          .map((m) => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content: trimmed },
      ];

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsGenerating(true);

      let accumulated = '';

      try {
        await streamChat({
          messages: apiHistory,
          languageHint: language,
          useSearch,
          signal: controller.signal,
          onDelta(chunk) {
            accumulated += chunk;
            const snapshot = accumulated;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetId
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, content: snapshot } : m,
                      ),
                    }
                  : c,
              ),
            );
          },
          onSources(sources) {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, sources } : m,
                      ),
                    }
                  : c,
              ),
            );
          },
        });

        if (!controller.signal.aborted && accumulated.trim().length === 0) {
          throw new Error('No response text was received from Gemini. Please try again.');
        }
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'TimeoutError';
        if (controller.signal.aborted && !isTimeout) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: accumulated || 'Stopped before a response was received.',
                            stopped: true,
                          }
                        : m,
                    ),
                  }
                : c,
            ),
          );
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : 'Something went wrong while connecting to ELVIS AI.';
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? { ...m, content: msg, error: true }
                        : m,
                    ),
                  }
                : c,
            ),
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        inFlightRef.current = false;
        setIsGenerating(false);
      }
    },
    [activeConversationId, conversations, language, stopGeneration, useSearch],
  );

  const handleStartChatFromHome = useCallback(
    (initialPrompt?: string) => {
      stopGeneration();
      setIsGenerating(false);
      setActiveConversationId(null);
      setDraftMessages([]);
      setActiveView('chat');

      if (initialPrompt) {
        void handleSendMessage(initialPrompt, true);
      }
    },
    [handleSendMessage, stopGeneration],
  );

  return (
    <div className="h-full w-full flex bg-slate-50 dark:bg-[#060913] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Desktop & Drawer Sidebar */}
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        onNewChat={handleNewChat}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onDeleteConversation={handleDeleteConversation}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Compact Top Header (single row, 56px, respects 15% mobile cap) */}
        <header className="shrink-0 h-14 px-3 sm:px-5 flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#080D1A]/90 backdrop-blur-md pt-safe">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="lg:hidden flex items-center">
              <ElvisLogo size="sm" showWordmark={activeView === 'home'} />
            </div>

            <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white truncate">
              {activeView === 'home' ? (
                <span className="hidden lg:inline">Home</span>
              ) : (
                VIEW_TITLES[activeView]
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors shrink-0"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {activeView === 'home' && (
            <WelcomeView
              apiStatus={apiStatus}
              onStartChat={handleStartChatFromHome}
              onOpenImages={() => setActiveView('images')}
              onOpenSettings={() => setActiveView('settings')}
            />
          )}

          {activeView === 'chat' && (
            <ChatView
              messages={activeMessages}
              isGenerating={isGenerating}
              language={language}
              onLanguageChange={setLanguage}
              voiceSettings={voiceSettings}
              useSearch={useSearch}
              onUseSearchChange={setUseSearch}
              apiStatus={apiStatus}
              onSendMessage={(text) => {
                void handleSendMessage(text);
              }}
              onStopGenerating={stopGeneration}
              onNewChat={handleNewChat}
              onClearConversation={handleClearCurrentConversation}
              onOpenSettings={() => setActiveView('settings')}
            />
          )}

          {activeView === 'images' && (
            <ImagesView
              images={images}
              onAddImages={handleAddImages}
              onDeleteImage={handleDeleteImage}
              apiStatus={apiStatus}
              onOpenSettings={() => setActiveView('settings')}
              onOpenChat={() => setActiveView('chat')}
              onOpenUpgrade={() => setUpgradeModalOpen(true)}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              conversations={conversations}
              onSelectConversation={handleSelectConversation}
              onDeleteConversation={handleDeleteConversation}
              onClearAll={handleClearAllHistory}
              onNewChat={handleNewChat}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              theme={theme}
              onThemeChange={setTheme}
              language={language}
              onLanguageChange={setLanguage}
              voiceSettings={voiceSettings}
              onVoiceSettingsChange={setVoiceSettings}
              conversationCount={conversations.length}
              imageCount={images.length}
              onClearHistory={handleClearAllHistory}
              onClearImages={handleClearImages}
              apiStatus={apiStatus}
              statusLoading={statusLoading}
              onRefreshStatus={() => {
                void refreshStatus();
              }}
              onOpenAbout={() => setActiveView('about')}
              onOpenUpgrade={() => setUpgradeModalOpen(true)}
            />
          )}

          {activeView === 'about' && (
            <AboutView
              onStartChat={() => handleStartChatFromHome()}
              onOpenImages={() => setActiveView('images')}
            />
          )}
        </main>

        {/* Mobile Bottom Tab Navigation (hidden inside active chat to give Android keyboard full room) */}
        {activeView !== 'chat' && (
          <MobileBottomNav activeView={activeView} onNavigate={setActiveView} />
        )}
      </div>

      <UpgradeModal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
      />
    </div>
  );
}

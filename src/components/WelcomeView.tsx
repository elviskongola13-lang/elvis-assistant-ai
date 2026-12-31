import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Code2,
  Image as ImageIcon,
  Languages,
  MessageSquare,
  PenLine,
} from 'lucide-react';
import { ElvisLogo } from './ElvisLogo';
import type { ApiStatus } from '../types';

const HERO_IMAGE = '/src/assets/images/elvis_hero_abstract_1798531473376.jpg';

interface WelcomeViewProps {
  apiStatus: ApiStatus | null;
  onStartChat: (initialPrompt?: string) => void;
  onOpenImages: () => void;
  onOpenSettings: () => void;
}

const CAPABILITIES = [
  {
    title: 'English & Kiswahili',
    description: 'Translate naturally, write messages, or switch languages seamlessly mid-chat.',
    prompt: 'Tafsiri sentensi hii kwa Kiingereza na uieleze kwa urahisi: "Elimu ni ufunguo wa maisha."',
    icon: Languages,
  },
  {
    title: 'School Subjects & Math',
    description: 'Step-by-step explanations for algebra, physics, biology, history, and exams.',
    prompt: 'Solve 3x² - 12x + 9 = 0 step by step and explain how to check the roots.',
    icon: BookOpen,
  },
  {
    title: 'Stories, Articles & Messages',
    description: 'Draft essays, speeches, creative stories, or professional emails in seconds.',
    prompt: 'Write a short, inspiring story about a young student in Nairobi building a solar invention.',
    icon: PenLine,
  },
  {
    title: 'Programming & Coding',
    description: 'Write, review, and debug Python, JavaScript, TypeScript, HTML, and SQL.',
    prompt: 'Write a clean Python function that checks whether a word is a palindrome and explain each line.',
    icon: Code2,
  },
];

export function WelcomeView({
  apiStatus,
  onStartChat,
  onOpenImages,
  onOpenSettings,
}: WelcomeViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex-1 overflow-y-auto elvis-scroll elvis-ambient-canvas">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-14 space-y-10 sm:space-y-12">
        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-3xl bg-[#070B17] border border-slate-800/80 shadow-2xl shadow-black/30 animate-elvis-in">
          {/* Background artwork with measured scrim */}
          {!imgFailed ? (
            <img
              src={HERO_IMAGE}
              alt="Abstract dark navy, violet, and cobalt blue glass waves"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
            />
          ) : (
            <div
              className="absolute inset-0 bg-gradient-to-br from-[#070B17] via-indigo-950/80 to-violet-950/70"
              aria-hidden="true"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/80 to-[#060913]/45"
            aria-hidden="true"
          />

          <div className="relative z-10 px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16 max-w-2xl">
            <ElvisLogo size="lg" showWordmark={false} className="mb-6" />

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-white leading-[1.08] text-balance">
              ELVIS{' '}
              <span className="bg-gradient-to-r from-violet-400 via-indigo-300 to-blue-400 bg-clip-text text-transparent">
                AI
              </span>
            </h1>

            <p className="mt-3 font-display text-xl sm:text-2xl font-semibold text-slate-100 tracking-tight text-balance">
              Your Intelligent AI Assistant
            </p>

            <p className="mt-3 text-base sm:text-lg text-slate-300 leading-relaxed max-w-lg">
              Ask anything. Create anything. Built for fast, clear answers in English and Swahili on Android phones and desktop browsers.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onStartChat()}
                className="min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-500 to-blue-500 hover:from-violet-500 hover:via-indigo-400 hover:to-blue-400 text-white text-sm sm:text-base font-semibold shadow-lg shadow-indigo-500/25 active:scale-[0.99] transition-all whitespace-nowrap"
              >
                <MessageSquare className="h-4 w-4 shrink-0" />
                <span>Start Chatting</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenImages}
                className="min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-white text-sm sm:text-base font-medium backdrop-blur-sm active:scale-[0.99] transition-all whitespace-nowrap"
              >
                <ImageIcon className="h-4 w-4 shrink-0" />
                <span>Create an Image</span>
              </button>
            </div>

            {apiStatus && !apiStatus.configured && (
              <div className="mt-6 pt-5 border-t border-white/10 text-xs sm:text-sm text-amber-200/95 leading-relaxed">
                Gemini API key is not configured yet on the server.{' '}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="font-semibold underline underline-offset-2 text-white hover:text-indigo-200"
                >
                  Check API status in Settings
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Capability Starter Grid */}
        <section aria-labelledby="capabilities-heading" className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2
                id="capabilities-heading"
                className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                Explore what you can do
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Select any topic below to start a conversation immediately.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CAPABILITIES.map(({ title, description, prompt, icon: Icon }) => (
              <button
                key={title}
                type="button"
                onClick={() => onStartChat(prompt)}
                className="group text-left p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 transition-all duration-200 flex flex-col gap-3 min-h-[120px]"
              >
                <div className="flex items-center justify-between">
                  <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

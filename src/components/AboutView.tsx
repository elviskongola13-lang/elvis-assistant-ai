import { useState } from 'react';
import { ArrowRight, Download, Globe, MessageSquare, ShieldCheck, Smartphone } from 'lucide-react';
import { ElvisLogo } from './ElvisLogo';

const SCULPTURE_IMAGE = '/src/assets/images/elvis_about_sculpture_1798531473354.jpg';

interface AboutViewProps {
  onStartChat: () => void;
  onOpenImages: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Globe,
    title: 'Fluent in English & Kiswahili',
    description:
      'Ask questions, practice vocabulary, draft messages, or translate naturally between English and Swahili.',
  },
  {
    icon: Smartphone,
    title: 'Built for Android & desktop',
    description:
      'Fast, touch-friendly controls, mobile keyboard support, and smooth responsive layouts without needing a computer.',
  },
  {
    icon: ShieldCheck,
    title: 'Server-side AI connection',
    description:
      'Requests route securely through the backend server using environment variables, keeping API credentials out of browser code.',
  },
];

export function AboutView({ onStartChat, onOpenImages }: AboutViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex-1 overflow-y-auto elvis-scroll elvis-ambient-canvas">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-stretch">
          <div className="md:col-span-7 p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <ElvisLogo size="md" />
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight text-balance">
                About ELVIS AI
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                ELVIS AI is a modern intelligent assistant designed to help students, developers, writers, and curious minds get clear answers and create faster — straight from an Android phone or desktop browser.
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                From explaining school subjects and solving math step by step to writing stories, debugging code, and translating between English and Kiswahili, every response streams live from the Gemini API with conversation context preserved throughout your chat.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={onStartChat}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-semibold whitespace-nowrap"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Start Chatting</span>
              </button>
              <button
                type="button"
                onClick={onOpenImages}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium whitespace-nowrap transition-colors"
              >
                <span>Open Create Images</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="md:col-span-5 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800/80 bg-[#070B17] min-h-[260px]">
            {!imgFailed ? (
              <img
                src={SCULPTURE_IMAGE}
                alt="Sculpted smoked obsidian glass prism refracting soft blue and violet light"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-900 via-indigo-950 to-violet-950 flex items-center justify-center p-8">
                <ElvisLogo size="lg" showWordmark={false} />
              </div>
            )}
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
            <article
              key={title}
              className="p-5 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-2.5"
            >
              <div className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Icon className="h-[18px] w-[18px]" />
              </div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {description}
              </p>
            </article>
          ))}
        </section>

        <section className="p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Native Android Studio Project (ZIP)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Complete Kotlin &amp; Jetpack Compose source project for Android 14+ (<span className="font-mono text-xs">com.elvisai.chat</span>), optimized for Samsung Galaxy A06 (4GB RAM / 64GB storage) with no secret API keys bundled. This is the source ZIP (not a compiled APK) — open it in Android Studio to build your signed release APK.
            </p>
          </div>
          <a
            href="/downloads/ELVIS-AI-Android-Project.zip"
            download="ELVIS-AI-Android-Project.zip"
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>Download Project ZIP</span>
          </a>
        </section>
      </div>
    </div>
  );
}

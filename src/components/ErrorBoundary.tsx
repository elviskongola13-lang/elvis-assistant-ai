import React, { Component, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'An unexpected error occurred in ELVIS AI.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) readable = parsed.error;
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ELVIS AI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#060913] text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full p-6 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 space-y-4 text-center">
            <AlertTriangle className="h-9 w-9 text-amber-500 mx-auto" />
            <h1 className="font-display text-xl font-bold">Something went wrong</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload ELVIS AI</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

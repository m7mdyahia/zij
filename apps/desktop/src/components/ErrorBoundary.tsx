import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { DEFAULT_PREFERENCES, persistPreferencesLocal } from '../services/preferences';
import { saveDiskPreferences } from '../services/zijBridge';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Zij UI ErrorBoundary caught error:', error, info);
  }

  handleReload = (): void => {
    this.setState({ error: null });
    window.location.reload();
  };

  handleResetPrefs = (): void => {
    persistPreferencesLocal(DEFAULT_PREFERENCES);
    void saveDiskPreferences(DEFAULT_PREFERENCES).finally(() => {
      this.setState({ error: null });
      window.location.reload();
    });
  };

  render(): React.ReactNode {
    if (!this.state.error) {
      return this.props.children;
    }
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-rose-500/30 bg-slate-900/90 p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-3 text-rose-300">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="text-lg font-semibold">
              Something went wrong in Zij UI / حدث خطأ غير متوقع
            </h1>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            The interface encountered an unexpected rendering error. Your calculation engine and saved files remain intact.
          </p>
          <pre
            dir="ltr"
            className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-rose-200 overflow-x-auto max-h-40"
          >
            {this.state.error.message}
          </pre>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-medium text-amber-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload View / إعادة التحميل
            </button>
            <button
              type="button"
              onClick={this.handleResetPrefs}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 cursor-pointer"
            >
              Reset Preferences &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

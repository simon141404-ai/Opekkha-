import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { OpekkhaMark } from './components/OpekkhaMark';
import { migrateLegacyHashUrl } from './utils/routing';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Application boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
          <OpekkhaMark variant="emblem" size={72} plate />
          <h1 className="text-2xl font-bold">দুঃখিত, একটি অপ্রত্যাশিত ত্রুটি ঘটেছে</h1>
          <p className="text-sm opacity-75">অনুগ্রহ করে পৃষ্ঠাটি পুনরায় লোড করুন।</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-[#286B4B] px-5 py-2 text-sm font-semibold text-white"
          >
            পুনরায় লোড করুন
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Old `/#/article/…` bookmarks get rewritten to `/article/…` before the first render.
migrateLegacyHashUrl();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

// Hand over from the HTML boot splash once React has painted its first frame,
// holding it long enough for the wordmark intro to finish instead of cutting it.
const bootSplash = document.getElementById('opekkha-boot');
if (bootSplash) {
  const INTRO_MS = 520;
  const remaining = Math.max(0, INTRO_MS - performance.now());
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        bootSplash.classList.add('okb-out');
        window.setTimeout(() => bootSplash.remove(), 600);
      }, remaining);
    });
  });
}

if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration skipped in restricted preview contexts
    });
  });
}

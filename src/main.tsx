import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  errorMessage: string | null;
}

class RootErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      errorMessage: error instanceof Error ? error.message : 'Unexpected page rendering error.',
    };
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7F0] p-6">
          <div className="max-w-md w-full bg-white border border-[#D3E0D6] rounded-md p-6 text-center space-y-3">
            <h1 className="font-serif text-xl font-bold text-[#174D32]">
              Government Graduate College Ghakhar Mandi
            </h1>
            <p className="text-sm text-[#4C6858]">{this.state.errorMessage}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>,
);

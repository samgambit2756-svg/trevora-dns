import { Component, type ErrorInfo, type ReactNode } from 'react';
import { getReadableErrorMessage } from '../lib/firestoreError';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: getReadableErrorMessage(error),
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled application error:', error, info);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.hash = '';
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060A17] text-[#E6ECFF] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0B1124] border border-slate-700/40 rounded-xl p-8">
            <p className="text-xs font-medium text-[#9980FF] mb-2">TREVORA DNS</p>
            <h1 className="text-xl font-semibold text-white mb-3">
              Something interrupted this view
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap"
            >
              Return to workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    isPermissionError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'Terjadi kesalahan pada aplikasi.';
    let isPermissionError = false;

    try {
      const parsed = JSON.parse(message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        message = parsed.error;
        isPermissionError = message.toLowerCase().includes('permission') || message.toLowerCase().includes('insufficient');
      }
    } catch {
      isPermissionError = message.toLowerCase().includes('permission');
    }

    return {
      hasError: true,
      errorMessage: message,
      isPermissionError,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '', isPermissionError: false });
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-bold text-slate-900">
                {this.state.isPermissionError ? 'Akses Data Ditolak' : 'Terjadi Kendala Sistem'}
              </h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              {this.state.isPermissionError
                ? 'Akun Anda tidak memiliki izin untuk mengakses data tersebut, atau sesi login perlu diperbarui.'
                : 'Aplikasi mengalami kendala saat memproses permintaan Anda. Silakan muat ulang halaman.'}
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono text-slate-600 break-words">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

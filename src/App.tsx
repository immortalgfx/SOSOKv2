import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import type { Profile } from '@/lib/supabase';
import { AuthProvider, useAuth } from '@/lib/auth';
import { SettingsProvider } from '@/context/SettingsContext';
import AuthScreen from '@/components/AuthScreen';
import ChatList from '@/components/ChatList';
import ChatScreen from '@/components/ChatScreen';
import ProfileScreen from '@/components/ProfileScreen';
import StudioScreen from '@/components/StudioScreen';

type View =
  | { screen: 'list' }
  | { screen: 'chat'; partner: Profile }
  | { screen: 'profile' }
  | { screen: 'studio' };

function Messenger() {
  const { session, profile, loading } = useAuth();
  const [view, setView] = useState<View>({ screen: 'list' });

  if (loading) {
    return (
      <div className="min-h-dvh bg-neutral-950 flex items-center justify-center">
        <p className="text-violet-400 font-bold">SOSOK</p>
      </div>
    );
  }

  if (!session || !profile) return <AuthScreen />;

  if (view.screen === 'chat') {
    return (
      <ChatScreen
        partner={view.partner}
        onBack={() => setView({ screen: 'list' })}
      />
    );
  }

  if (view.screen === 'studio') {
    return <StudioScreen onBack={() => setView({ screen: 'list' })} />;
  }

  if (view.screen === 'profile') {
    return <ProfileScreen onBack={() => setView({ screen: 'list' })} />;
  }

  return (
    <ChatList
      onOpenChat={(partner) => setView({ screen: 'chat', partner })}
      onOpenProfile={() => setView({ screen: 'profile' })}
      onOpenStudio={() => setView({ screen: 'studio' })}
    />
  );
}

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SOSOK render error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-dvh bg-neutral-950 flex items-center justify-center px-6">
          <div className="max-w-sm text-center">
            <h1 className="text-2xl font-bold text-white mb-3">SOSOK</h1>
            <p className="text-neutral-400 text-sm leading-6 mb-6">
              Приложение не смогло запуститься из-за внутренней ошибки.
              Попробуйте перезагрузить страницу.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="bg-violet-500 hover:bg-violet-400 text-neutral-950 font-semibold rounded-xl px-6 py-3 transition-colors"
            >
              Перезагрузить
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <SettingsProvider>
        <AuthProvider>
          <main className="min-h-dvh w-full bg-neutral-950 text-white">
            <div className="w-full max-w-md min-h-dvh mx-auto bg-neutral-950">
              <Messenger />
            </div>
          </main>
        </AuthProvider>
      </SettingsProvider>
    </ErrorBoundary>
  );
}

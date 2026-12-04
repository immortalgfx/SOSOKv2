import { useState } from 'react';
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
        <p className="text-teal-400 font-bold">SOSOK</p>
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

export default function App() {
  return (
    <SettingsProvider>
      <AuthProvider>
        <main className="min-h-dvh w-full bg-neutral-950 text-white">
          <div className="w-full max-w-md min-h-dvh mx-auto bg-neutral-950">
            <Messenger />
          </div>
        </main>
      </AuthProvider>
    </SettingsProvider>
  );
}

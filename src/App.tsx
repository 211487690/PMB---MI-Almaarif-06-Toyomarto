/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { ApplicantDashboard } from './components/ApplicantDashboard';
import { ForcePasswordChangeView } from './components/ForcePasswordChangeView';
import { LoginView } from './components/LoginView';
import { PanitiaDashboard } from './components/PanitiaDashboard';
import { PublicPortal } from './components/PublicPortal';
import { api } from './lib/api';
import type { AuthUser, SchoolSettings } from './types/spmb';

type ViewMode = 'PUBLIC' | 'LOGIN' | 'APP';

export default function App() {
  const [view, setView] = useState<ViewMode>('PUBLIC');
  const [loginTab, setLoginTab] = useState<'PESERTA' | 'PANITIA'>('PESERTA');
  const [prefillUsername, setPrefillUsername] = useState<string>('');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getSchoolSettings().catch(() => null),
      api.getMe().catch(() => ({ authenticated: false })),
    ])
      .then(([settings, meRes]) => {
        if (settings) setSchoolSettings(settings);
        if (meRes && meRes.authenticated && 'user' in meRes && meRes.user) {
          setAuthUser(meRes.user);
          setView('APP');
        }
      })
      .finally(() => {
        setCheckingSession(false);
      });
  }, []);

  async function handleLogout() {
    await api.logout();
    setAuthUser(null);
    setView('PUBLIC');
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#D5DFEE] flex items-center justify-center text-base font-medium text-[#0F1E36]">
        Memuat sistem PMB MI Almaarif 06 Toyomarto...
      </div>
    );
  }

  if (view === 'APP' && authUser) {
    if (authUser.mustChangePassword) {
      return (
        <ForcePasswordChangeView
          schoolSettings={schoolSettings}
          user={authUser}
          onPasswordChanged={() =>
            setAuthUser((prev) => (prev ? { ...prev, mustChangePassword: false } : null))
          }
          onLogout={handleLogout}
        />
      );
    }

    if (authUser.role === 'PANITIA') {
      return (
        <PanitiaDashboard
          schoolSettings={schoolSettings}
          onSettingsUpdated={(updated) => setSchoolSettings(updated)}
          user={authUser}
          onLogout={handleLogout}
        />
      );
    }

    return (
      <ApplicantDashboard
        schoolSettings={schoolSettings}
        user={authUser}
        onLogout={handleLogout}
      />
    );
  }

  if (view === 'LOGIN') {
    return (
      <LoginView
        schoolSettings={schoolSettings}
        initialTab={loginTab}
        prefillUsername={prefillUsername}
        onBackPublic={() => setView('PUBLIC')}
        onAuthenticated={(user) => {
          setAuthUser(user);
          setView('APP');
        }}
      />
    );
  }

  return (
    <PublicPortal
      schoolSettings={schoolSettings}
      onNavigateLogin={(username, tab) => {
        setPrefillUsername(username || '');
        setLoginTab(tab || 'PESERTA');
        setView('LOGIN');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
    />
  );
}

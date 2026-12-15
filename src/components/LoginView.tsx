import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, UserCheck } from 'lucide-react';
import { api } from '../lib/api';
import type { AuthUser, SchoolSettings } from '../types/spmb';
import { ConfirmationCard } from './ConfirmationCard';
import { SchoolLogo } from './SchoolLogo';

interface LoginViewProps {
  schoolSettings: SchoolSettings | null;
  initialTab?: 'PESERTA' | 'PANITIA';
  prefillUsername?: string;
  onBackPublic: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function LoginView({
  schoolSettings,
  initialTab = 'PESERTA',
  prefillUsername = '',
  onBackPublic,
  onAuthenticated,
}: LoginViewProps) {
  const [tab, setTab] = useState<'PESERTA' | 'PANITIA'>(initialTab);
  const [username, setUsername] = useState(prefillUsername);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (prefillUsername) {
      setUsername(prefillUsername);
    }
  }, [prefillUsername]);

  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!username.trim() || !password) {
      setErrorMsg('Username dan kata sandi wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.login({
        username: username.trim(),
        password,
        portalType: tab,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#DCE8E0]">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3.5 min-w-0">
            <SchoolLogo settings={schoolSettings} className="w-12 h-12 rounded-xl" />
            <span className="text-lg font-bold tracking-tight whitespace-nowrap truncate">
              {schoolName}
            </span>
          </div>
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-2 text-sm font-medium text-emerald-100 hover:text-white whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-8 shadow-md">
          <div className="flex items-center gap-4 mb-6 pb-5 border-b border-[#D4E4DA]">
            <SchoolLogo settings={schoolSettings} className="w-16 h-16 rounded-2xl" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#047857]">
                Portal Resmi PMB
              </p>
              <p className="text-base font-bold text-[#14221B]">{schoolName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#E4F0E9] rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setTab('PESERTA');
                setErrorMsg(null);
              }}
              className={`flex-1 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === 'PESERTA'
                  ? 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-sm'
                  : 'text-[#4B5E53] hover:text-[#14221B]'
              }`}
            >
              Masuk Peserta
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('PANITIA');
                setErrorMsg(null);
              }}
              className={`flex-1 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === 'PANITIA'
                  ? 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-sm'
                  : 'text-[#4B5E53] hover:text-[#14221B]'
              }`}
            >
              Masuk Panitia
            </button>
          </div>

          <div className="mb-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#047857]">
              {tab === 'PESERTA' ? <UserCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>
                {tab === 'PESERTA' ? 'Tahap 2 · Portal Calon Murid' : 'Portal Verifikasi Panitia'}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-[#14221B] mt-1">
              {tab === 'PESERTA' ? 'Masuk Akun Pendaftar' : 'Masuk Panitia PMB'}
            </h1>
            <p className="text-sm text-[#4B5E53] mt-1">
              {tab === 'PESERTA'
                ? 'Gunakan Nomor Pendaftaran (PMB-2027-XXXX) dan kata sandi Anda.'
                : 'Masukkan username dan kata sandi akun panitia yang terdaftar.'}
            </p>
          </div>

          {errorMsg && (
            <ConfirmationCard
              tone="error"
              title="Login Gagal"
              description={errorMsg}
              onClose={() => setErrorMsg(null)}
              className="mb-5"
            />
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-medium text-[#14221B] mb-1.5"
              >
                {tab === 'PESERTA' ? 'Username / Nomor Pendaftaran' : 'Username Panitia'}
              </label>
              <input
                id="login-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={tab === 'PESERTA' ? 'PMB-2027-0001' : 'Masukkan username panitia'}
                className={`w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669] ${
                  tab === 'PESERTA' ? 'font-mono uppercase' : ''
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-[#14221B] mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-4 pr-11 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#4B5E53] hover:text-[#14221B] rounded-lg"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 disabled:opacity-60 rounded-xl transition-all shadow-sm"
            >
              {loading ? 'Memeriksa Akun...' : 'Masuk ke Portal'}
            </button>
          </form>
        </div>
      </main>

      <footer className="sticky bottom-0 z-20 border-t border-[#0B5A42] bg-[#052E23] py-4 px-6 text-center text-sm text-emerald-100">
        <span className="font-medium text-white">Developer by Panitia PMB 2027/2028</span>
      </footer>
    </div>
  );
}

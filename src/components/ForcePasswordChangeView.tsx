import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { api } from '../lib/api';
import type { AuthUser, SchoolSettings } from '../types/spmb';
import { ConfirmationCard } from './ConfirmationCard';
import { SchoolLogo } from './SchoolLogo';

interface ForcePasswordChangeViewProps {
  schoolSettings: SchoolSettings | null;
  user: AuthUser;
  onPasswordChanged: () => void;
  onLogout: () => void;
}

export function ForcePasswordChangeView({
  schoolSettings,
  user,
  onPasswordChanged,
  onLogout,
}: ForcePasswordChangeViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setErrorMsg('Kata sandi baru minimal 8 karakter dan harus mengandung huruf serta angka.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      await api.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      onPasswordChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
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
            onClick={onLogout}
            className="inline-flex items-center gap-2 text-sm font-medium text-emerald-100 hover:text-white shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-8 shadow-md">
          <div className="flex items-center gap-4 mb-5 pb-4 border-b border-[#D4E4DA]">
            <SchoolLogo settings={schoolSettings} className="w-14 h-14 rounded-2xl" />
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <KeyRound className="w-4 h-4" />
                <span>Wajib Ganti Kata Sandi Login Pertama</span>
              </div>
              <h1 className="text-xl font-bold text-[#14221B] mt-0.5">Perbarui Kata Sandi Akun</h1>
            </div>
          </div>

          <p className="text-sm text-[#4B5E53] leading-relaxed">
            Selamat datang, <strong className="text-[#14221B]">{user.fullName}</strong> (
            <span className="font-mono font-semibold text-[#064E3B]">{user.username}</span>).
            Silakan ganti kata sandi sementara Anda sebelum mengisi biodata PMB.
          </p>

          {errorMsg && (
            <ConfirmationCard
              tone="error"
              title="Gagal Memperbarui Kata Sandi"
              description={errorMsg}
              onClose={() => setErrorMsg(null)}
              className="mt-4"
            />
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#14221B] mb-1.5">
                Kata Sandi Sementara Saat Ini
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#14221B] mb-1.5">
                Kata Sandi Baru (Min. 8 karakter, huruf & angka)
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#14221B] mb-1.5">
                Konfirmasi Kata Sandi Baru
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 disabled:opacity-60 rounded-xl transition-all shadow-sm"
            >
              {loading ? 'Menyimpan Kata Sandi...' : 'Simpan Kata Sandi & Masuk Dasbor'}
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

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  Printer,
} from 'lucide-react';
import { api, type RegistrationSuccessPayload } from '../lib/api';
import { fetchPublicPortalFromFirestore } from '../lib/firebaseSync';
import type { AnnouncementItem, SchoolSettings } from '../types/spmb';
import { ConfirmationCard } from './ConfirmationCard';
import { SchoolLogo } from './SchoolLogo';

interface PublicPortalProps {
  schoolSettings: SchoolSettings | null;
  onNavigateLogin: (prefillUsername?: string, tab?: 'PESERTA' | 'PANITIA') => void;
}

const HERO_IMG = '/assets/aistudio/Cheerful_Schoolyard_Learning_Group_95a2083b.png';
const CLASSROOM_IMG = '/assets/aistudio/Cheerful_Schoolyard_Learning_Group_95a2083b.png';

export function PublicPortal({ schoolSettings, onNavigateLogin }: PublicPortalProps) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);

  const [fullName, setFullName] = useState('');
  const [birthPlace, setBirthPlace] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [nik, setNik] = useState('');
  const [address, setAddress] = useState('');
  const [previousSchool, setPreviousSchool] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [accountCreated, setAccountCreated] = useState<RegistrationSuccessPayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [classroomImgFailed, setClassroomImgFailed] = useState(false);

  useEffect(() => {
    Promise.all([
      api.getAnnouncements().catch(() => []),
      fetchPublicPortalFromFirestore().catch(() => null),
    ])
      .then(([localList, cloudData]) => {
        if (localList.length > 0) {
          setAnnouncements(localList);
        } else if (cloudData && cloudData.announcements.length > 0) {
          setAnnouncements(cloudData.announcements);
        } else {
          setAnnouncements([]);
        }
      })
      .finally(() => setLoadingAnnouncements(false));
  }, []);

  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';
  const schoolAddress =
    schoolSettings?.address || 'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153';
  const nikClean = nik.replace(/\D/g, '').slice(0, 16);

  async function handleSubmitStageOne(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (
      !fullName.trim() ||
      !birthPlace.trim() ||
      !birthDate.trim() ||
      !nikClean ||
      !address.trim() ||
      !previousSchool.trim() ||
      !whatsapp.trim()
    ) {
      setErrorMsg('Semua kolom pendaftaran awal wajib diisi lengkap.');
      return;
    }

    if (!/^\d{16}$/.test(nikClean)) {
      setErrorMsg('NIK calon murid harus tepat 16 digit angka.');
      return;
    }

    const phoneDigits = whatsapp.replace(/\D/g, '');
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      setErrorMsg('Nomor WhatsApp aktif harus terdiri dari 9 sampai 15 digit angka.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.registerStageOne({
        fullName: fullName.trim(),
        birthPlace: birthPlace.trim(),
        birthDate: birthDate.trim(),
        nik: nikClean,
        address: address.trim(),
        previousSchool: previousSchool.trim(),
        whatsapp: whatsapp.trim(),
      });
      setAccountCreated(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyAccount() {
    if (!accountCreated) return;
    const text = [
      `INFORMASI AKUN PMB ${schoolName.toUpperCase()} 2027/2028`,
      `Nama Calon Murid : ${accountCreated.fullName}`,
      `Nomor Pendaftaran: ${accountCreated.registrationNumber}`,
      `Username Login   : ${accountCreated.username}`,
      `Kata Sandi Awal  : ${accountCreated.password}`,
      'Catatan: Kata sandi hanya ditampilkan satu kali dan wajib segera diganti saat login pertama.',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  if (accountCreated) {
    return (
      <div className="min-h-screen flex flex-col bg-[#DCE8E0]">
        <header className="no-print sticky top-0 z-30 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-md">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
            <div className="flex items-center gap-3.5 min-w-0">
              <SchoolLogo settings={schoolSettings} className="w-12 h-12 rounded-xl" />
              <span className="text-lg font-bold tracking-tight whitespace-nowrap truncate">
                {schoolName}
              </span>
            </div>
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-emerald-100">
              <button
                type="button"
                onClick={() => setAccountCreated(null)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Beranda PMB
              </button>
            </nav>
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => onNavigateLogin(accountCreated.username, 'PESERTA')}
                className="px-4 py-2 text-sm font-semibold text-[#064E3B] bg-white hover:bg-emerald-50 rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-sm"
              >
                Masuk Portal Peserta
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-10 space-y-6">
          <ConfirmationCard
            tone="success"
            title="Pendaftaran Awal Berhasil & Akun Peserta Diterbitkan"
            description="Catat atau cetak informasi akun di bawah ini. Kata sandi sementara hanya ditampilkan satu kali."
          />

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-8 md:p-10 shadow-md"
          >
            <div className="flex items-start gap-5 pb-6 border-b border-[#D4E4DA]">
              <SchoolLogo settings={schoolSettings} className="w-20 h-20 rounded-2xl" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#047857]">
                  Tahap 1 Selesai · Kartu Akun Resmi PMB
                </p>
                <h1 className="text-2xl md:text-3xl font-bold text-[#14221B] mt-1">
                  Informasi Akun Calon Murid
                </h1>
                <p className="text-sm text-[#4B5E53] mt-1">{schoolName}</p>
              </div>
            </div>

            <div className="mt-6 bg-gradient-to-br from-[#EDF7F1] to-[#DFF0E6] border border-[#B5CEBE] rounded-xl p-6">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <dt className="text-sm font-medium text-[#4B5E53]">Nama Calon Murid</dt>
                  <dd className="text-base font-semibold text-[#14221B] mt-1">
                    {accountCreated.fullName}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-[#4B5E53]">Nomor Pendaftaran</dt>
                  <dd className="text-lg font-mono font-bold text-[#047857] tabular-nums mt-1">
                    {accountCreated.registrationNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-[#4B5E53]">Username Masuk</dt>
                  <dd className="text-xl font-mono font-bold text-[#14221B] tabular-nums mt-1">
                    {accountCreated.username}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-[#4B5E53]">
                    Kata Sandi Sementara (Sekali Tampil)
                  </dt>
                  <dd className="text-xl font-mono font-bold text-amber-800 tabular-nums mt-1 select-all">
                    {accountCreated.password}
                  </dd>
                </div>
              </dl>
            </div>

            <ConfirmationCard
              tone="warning"
              title="Wajib Ganti Kata Sandi Saat Login Pertama"
              description="Kata sandi sementara hanya ditampilkan satu kali di halaman ini. Setelah masuk ke dasbor peserta, sistem akan meminta Anda membuat kata sandi pribadi baru."
              className="mt-6"
            >
              <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-900">
                <KeyRound className="w-4 h-4" />
                <span>Simpan salinan kartu akun ini sebelum melanjutkan.</span>
              </div>
            </ConfirmationCard>

            <div className="no-print mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCopyAccount}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#B5CEBE] bg-white hover:bg-[#EDF7F1] text-[#14221B] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#047857]" />
                    <span>Informasi Akun Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Salin Informasi Akun</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#B5CEBE] bg-white hover:bg-[#EDF7F1] text-[#14221B] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Informasi Akun</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateLogin(accountCreated.username, 'PESERTA')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl transition-all ml-auto whitespace-nowrap shrink-0 shadow-sm"
              >
                <span>Masuk & Lengkapi Biodata</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        </main>

        <footer className="no-print sticky bottom-0 z-20 border-t border-[#0B5A42] bg-[#052E23] py-4 px-6 text-center text-sm text-emerald-100">
          <span>
            {schoolName} · <strong className="text-white">Developer by Panitia PMB 2027/2028</strong>
          </span>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#DCE8E0]">
      {/* Static Gradient Header (3-Zone Top Bar) */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-md">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-3.5 text-lg font-bold tracking-tight text-white whitespace-nowrap min-w-0"
          >
            <SchoolLogo settings={schoolSettings} className="w-12 h-12 rounded-xl" />
            <span className="truncate">{schoolName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-emerald-100">
            <button
              type="button"
              onClick={() => scrollToSection('alur')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Alur PMB
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('daftar-awal')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Daftar Awal
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pengumuman')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pengumuman
            </button>
            <button
              type="button"
              onClick={() => onNavigateLogin(undefined, 'PESERTA')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Masuk Portal
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('daftar-awal')}
              className="px-4 py-2 text-sm font-semibold text-[#064E3B] bg-white hover:bg-emerald-50 rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              Daftar Sekarang
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-6xl mx-auto px-6 pt-10 pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-8 md:p-10 shadow-md">
              <div>
                <div className="flex items-center gap-5 mb-6">
                  <SchoolLogo settings={schoolSettings} className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl" />
                  <div className="text-sm text-[#4B5E53] space-y-1">
                    <p className="font-bold uppercase tracking-wider text-xs text-[#047857]">
                      PMB Resmi Madrasah Ibtidaiyah
                    </p>
                    <p className="font-semibold text-[#14221B]">Tahun Pelajaran 2027/2028</p>
                  </div>
                </div>

                <h1 className="text-3xl sm:text-4xl font-bold text-[#14221B] leading-[1.2] tracking-tight text-balance">
                  Penerimaan Murid Baru {schoolName}
                </h1>

                <p className="mt-4 text-base text-[#4B5E53] leading-relaxed">
                  {schoolSettings?.subtitle ||
                    'Sistem pendaftaran PMB dua tahap yang tertib dan transparan.'}{' '}
                  Isi data awal untuk mendapatkan akun resmi, lengkapi biodata serta unggah berkas,
                  lalu lakukan finalisasi pendaftaran.
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-[#D4E4DA] flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollToSection('daftar-awal')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl transition-all whitespace-nowrap shrink-0 shadow-sm"
                >
                  <span>Mulai Pendaftaran Awal</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateLogin(undefined, 'PESERTA')}
                  className="px-4 py-3 text-sm font-semibold text-[#064E3B] bg-[#E8F2EC] hover:bg-[#D7EAE0] border border-[#B5CEBE] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Masuk Akun Peserta
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#B5CEBE] bg-white min-h-[340px] relative shadow-md">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMG}
                  alt={`Suasana belajar bersama peserta didik ${schoolName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-center text-[#064E3B]">
                  {schoolName}
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#052E23]/92 via-[#052E23]/65 to-transparent p-6 text-white">
                <p className="text-sm font-medium text-emerald-100">{schoolAddress}</p>
                <p className="text-base font-semibold mt-0.5">
                  Membentuk generasi berakhlakul karimah, cerdas, dan mandiri.
                </p>
              </div>
            </div>
          </div>

          {/* 4-Column Operational Summary Strip */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-xl px-5 py-4 shadow-sm">
              <p className="text-sm text-[#4B5E53]">Tahun Pelajaran</p>
              <p className="text-lg font-bold text-[#14221B] tabular-nums mt-0.5">2027 / 2028</p>
            </div>
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-xl px-5 py-4 shadow-sm">
              <p className="text-sm text-[#4B5E53]">Format Nomor Daftar</p>
              <p className="text-lg font-mono font-bold text-[#047857] tabular-nums mt-0.5">
                PMB-2027-XXXX
              </p>
            </div>
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-xl px-5 py-4 shadow-sm">
              <p className="text-sm text-[#4B5E53]">Metode Pendaftaran</p>
              <p className="text-lg font-bold text-[#14221B] mt-0.5">Dua Tahap Terpadu</p>
            </div>
            <div className="bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white rounded-xl px-5 py-4 shadow-md">
              <p className="text-sm text-emerald-100">Akses Panitia PMB</p>
              <button
                type="button"
                onClick={() => onNavigateLogin(undefined, 'PANITIA')}
                className="text-base font-semibold text-white hover:underline mt-0.5 text-left"
              >
                Masuk Dasbor Panitia →
              </button>
            </div>
          </div>
        </section>

        {/* Alur Pendaftaran Dua Tahap */}
        <section id="alur" className="max-w-6xl mx-auto px-6 py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#B5CEBE] bg-white shadow-md">
              {!classroomImgFailed ? (
                <img
                  src={CLASSROOM_IMG}
                  alt={`Kegiatan belajar kolaboratif ${schoolName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setClassroomImgFailed(true)}
                  className="w-full aspect-[3/2] object-cover object-top"
                />
              ) : (
                <div className="w-full aspect-[3/2] bg-[#EDF7F1] flex items-center justify-center text-sm text-[#4B5E53]">
                  Alur Pendidikan PMB 2027/2028
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wider text-[#064E3B]">
                  Mekanisme Pendaftaran
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#14221B] mt-1 text-balance">
                  Tiga Langkah Pendaftaran Calon Murid
                </h2>
              </div>

              <div className="divide-y divide-[#D4E4DA] border border-[#B5CEBE] bg-[#F6FAF7] rounded-2xl px-6 shadow-sm">
                <div className="py-5">
                  <h3 className="text-base font-semibold text-[#14221B]">
                    01. Pendaftaran Awal & Pembuatan Akun Otomatis
                  </h3>
                  <p className="text-sm text-[#4B5E53] mt-1 leading-relaxed">
                    Isi 7 data pokok calon murid (NIK wajib 16 digit). Sistem otomatis menerbitkan
                    nomor pendaftaran <span className="font-mono font-semibold text-[#047857]">PMB-2027-XXXX</span>{' '}
                    sebagai username dan kata sandi acak yang ditampilkan satu kali.
                  </p>
                </div>
                <div className="py-5">
                  <h3 className="text-base font-semibold text-[#14221B]">
                    02. Masuk Dasbor & Lengkapi Biodata (Bagian A–H)
                  </h3>
                  <p className="text-sm text-[#4B5E53] mt-1 leading-relaxed">
                    Masuk menggunakan nomor pendaftaran dan ganti kata sandi sementara. Lengkapi data
                    pribadi, orang tua/wali, alamat, pendidikan asal, kesehatan, dan unggah dokumen
                    persyaratan. Gunakan Simpan Sementara kapan saja.
                  </p>
                </div>
                <div className="py-5">
                  <h3 className="text-base font-semibold text-[#14221B]">
                    03. Finalisasi Data, Verifikasi Panitia & Seleksi
                  </h3>
                  <p className="text-sm text-[#4B5E53] mt-1 leading-relaxed">
                    Pratinjau seluruh data, centang pernyataan kebenaran, lalu kirim formulir final.
                    Panitia akan memverifikasi berkas dan menetapkan hasil seleksi.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Formulir Tahap 1: Pendaftaran Awal */}
        <section id="daftar-awal" className="max-w-6xl mx-auto px-6 py-10">
          <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-8 md:p-10 shadow-md">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-wider text-[#047857]">
                Tahap 1 · Formulir Publik
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#14221B] mt-1">
                Pendaftaran Awal Calon Murid
              </h2>
              <p className="text-sm text-[#4B5E53] mt-2 leading-relaxed">
                Seluruh kolom wajib diisi sesuai Kartu Keluarga. Satu NIK hanya dapat didaftarkan
                satu kali pada sistem PMB.
              </p>
            </div>

            {errorMsg && (
              <ConfirmationCard
                tone="error"
                title="Pendaftaran Belum Dapat Diproses"
                description={errorMsg}
                onClose={() => setErrorMsg(null)}
                className="mt-6"
              />
            )}

            <form onSubmit={handleSubmitStageOne} className="mt-8 space-y-6" noValidate>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                  <label
                    htmlFor="reg-fullname"
                    className="block text-sm font-medium text-[#14221B] mb-1.5"
                  >
                    1. Nama Lengkap Calon Murid <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Sesuai Akta Kelahiran / Kartu Keluarga"
                    className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-birthplace"
                    className="block text-sm font-medium text-[#14221B] mb-1.5"
                  >
                    2. Tempat Lahir <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id="reg-birthplace"
                    type="text"
                    required
                    value={birthPlace}
                    onChange={(e) => setBirthPlace(e.target.value)}
                    placeholder="Contoh: Malang"
                    className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-birthdate"
                    className="block text-sm font-medium text-[#14221B] mb-1.5"
                  >
                    3. Tanggal Lahir <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id="reg-birthdate"
                    type="date"
                    required
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669] tabular-nums"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="reg-nik"
                      className="block text-sm font-medium text-[#14221B]"
                    >
                      4. NIK Calon Murid (16 Digit) <span className="text-rose-700">*</span>
                    </label>
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        nikClean.length === 16 ? 'text-[#047857] font-semibold' : 'text-[#4B5E53]'
                      }`}
                    >
                      {nikClean.length}/16 digit
                    </span>
                  </div>
                  <input
                    id="reg-nik"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    required
                    value={nikClean}
                    onChange={(e) => setNik(e.target.value.replace(/\D/g, '').slice(0, 16))}
                    placeholder="3507xxxxxxxxxxxx"
                    className="w-full px-4 py-3 text-base font-mono tabular-nums bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-whatsapp"
                    className="block text-sm font-medium text-[#14221B] mb-1.5"
                  >
                    7. Nomor WhatsApp Orang Tua/Wali <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id="reg-whatsapp"
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-4 py-3 text-base font-mono tabular-nums bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="reg-school"
                    className="block text-sm font-medium text-[#14221B] mb-1.5"
                  >
                    6. Asal Sekolah (TK / RA / PAUD) <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id="reg-school"
                    type="text"
                    required
                    value={previousSchool}
                    onChange={(e) => setPreviousSchool(e.target.value)}
                    placeholder="Contoh: RA Muslimat NU 06 Toyomarto"
                    className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="reg-address"
                    className="block text-sm font-medium text-[#14221B] mb-1.5"
                  >
                    5. Alamat Lengkap <span className="text-rose-700">*</span>
                  </label>
                  <textarea
                    id="reg-address"
                    rows={3}
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Jalan / Dusun, RT/RW, Desa/Kelurahan, Kecamatan"
                    className="w-full px-4 py-3 text-base bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#D4E4DA] flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-[#4B5E53]">
                  Nomor pendaftaran dan kata sandi sementara langsung dibuat setelah pendaftaran
                  dikirim.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 disabled:opacity-60 rounded-xl transition-all whitespace-nowrap shrink-0 shadow-sm"
                >
                  <span>{submitting ? 'Memproses Pendaftaran...' : 'Kirim Pendaftaran Awal'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Pengumuman Panitia */}
        <section id="pengumuman" className="max-w-6xl mx-auto px-6 py-10 pb-14">
          <div className="mb-6">
            <p className="text-sm font-semibold uppercase tracking-wider text-[#064E3B]">
              Papan Informasi Resmi
            </p>
            <h2 className="text-2xl font-bold text-[#14221B] mt-1">
              Pengumuman Panitia PMB 2027/2028
            </h2>
          </div>

          {loadingAnnouncements ? (
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 text-sm text-[#4B5E53]">
              Memuat informasi pengumuman...
            </div>
          ) : announcements.length === 0 ? (
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 text-sm text-[#4B5E53]">
              Belum ada pengumuman aktif saat ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {announcements.map((item) => (
                <article
                  key={item.id}
                  className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 flex flex-col justify-between shadow-sm"
                >
                  <div>
                    <div className="text-xs text-[#4B5E53] flex items-center gap-2">
                      <span className="font-semibold text-[#047857]">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-[#14221B] mt-2">{item.title}</h3>
                    <p className="text-sm text-[#4B5E53] mt-2 leading-relaxed whitespace-pre-line">
                      {item.content}
                    </p>
                  </div>
                  <p className="text-xs text-[#4B5E53] mt-4 pt-3 border-t border-[#D4E4DA]">
                    Diterbitkan oleh {item.createdByName}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Static Bottom Footer */}
      <footer className="sticky bottom-0 z-20 border-t border-[#0B5A42] bg-[#052E23] py-3.5 px-6 text-emerald-100">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm">
          <span className="font-medium text-white">{schoolName} · PMB 2027/2028</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigateLogin(undefined, 'PANITIA')}
              className="text-emerald-200 hover:text-white hover:underline font-medium"
            >
              Portal Panitia
            </button>
            <span className="font-semibold text-white">Developer by Panitia PMB 2027/2028</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

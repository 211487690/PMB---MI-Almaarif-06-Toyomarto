import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Printer,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, type ChecklistEvaluation } from '../lib/api';
import {
  DOCUMENT_SLOTS,
  STATUS_META,
  type AnnouncementItem,
  type ApplicantRecord,
  type AuthUser,
  type CompleteBiodata,
  type DocumentType,
  type SchoolSettings,
  type UploadedDocument,
} from '../types/spmb';
import { BiodataFormSections } from './BiodataFormSections';
import { ConfirmationCard, type ConfirmationTone } from './ConfirmationCard';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { PrintableRegistrationProof } from './PrintableRegistrationProof';
import { SchoolLogo } from './SchoolLogo';
import { StatusIndicator } from './StatusBadge';

interface ApplicantDashboardProps {
  schoolSettings: SchoolSettings | null;
  user: AuthUser;
  onLogout: () => void;
}

type ActiveTab = 'ringkasan' | 'biodata' | 'dokumen' | 'finalisasi' | 'cetak' | 'password';

export function ApplicantDashboard({
  schoolSettings,
  user,
  onLogout,
}: ApplicantDashboardProps) {
  const [tab, setTab] = useState<ActiveTab>('ringkasan');
  const [biodataSection, setBiodataSection] = useState<string>('pribadi');

  const [applicant, setApplicant] = useState<ApplicantRecord | null>(null);
  const [draftBiodata, setDraftBiodata] = useState<CompleteBiodata | null>(null);
  const [checklist, setChecklist] = useState<ChecklistEvaluation | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedbackCard, setFeedbackCard] = useState<{
    tone: ConfirmationTone;
    title: string;
    description: string;
  } | null>(null);

  const [savingBiodata, setSavingBiodata] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<DocumentType | null>(null);
  const [previewDoc, setPreviewDoc] = useState<UploadedDocument | null>(null);
  const [declarationChecked, setDeclarationChecked] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');

  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPesertaDashboard();
      setApplicant(res.applicant);
      setDraftBiodata(res.applicant.biodata);
      setChecklist(res.checklist);
      setAnnouncements(res.announcements);
      setDeclarationChecked(res.applicant.declarationAccepted);
    } catch (err) {
      setFeedbackCard({
        tone: 'error',
        title: 'Gagal Memuat Dasbor',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat mengambil data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleSaveBiodata(nextSection?: string) {
    if (!draftBiodata) return;
    setSavingBiodata(true);
    try {
      const res = await api.saveBiodataDraft(draftBiodata);
      setApplicant(res.applicant);
      setDraftBiodata(res.applicant.biodata);
      setChecklist(res.checklist);
      if (nextSection) {
        setBiodataSection(nextSection);
      }
    } catch (err) {
      setFeedbackCard({
        tone: 'error',
        title: 'Gagal Menyimpan Biodata',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.',
      });
    } finally {
      setSavingBiodata(false);
    }
  }

  async function handleUploadFile(docType: DocumentType, file: File | undefined) {
    if (!file) return;
    setUploadingSlot(docType);
    try {
      const res = await api.uploadDocument(docType, file);
      setApplicant(res.applicant);
      setChecklist(res.checklist);
      const slotMeta = DOCUMENT_SLOTS.find((s) => s.type === docType);
      setFeedbackCard({
        tone: 'success',
        title: 'Konfirmasi Unggah Dokumen Berhasil',
        description: `Berkas ${slotMeta?.label || docType} (${file.name}) telah berhasil disimpan dan terverifikasi formatnya.`,
      });
    } catch (err) {
      setFeedbackCard({
        tone: 'error',
        title: 'Gagal Mengunggah Dokumen',
        description: err instanceof Error ? err.message : 'Format atau ukuran berkas tidak sesuai.',
      });
    } finally {
      setUploadingSlot(null);
    }
  }

  async function handleDeleteDoc(docType: DocumentType) {
    try {
      const res = await api.deleteDocument(docType);
      setApplicant(res.applicant);
      setChecklist(res.checklist);
      setFeedbackCard({
        tone: 'info',
        title: 'Dokumen Dihapus',
        description: 'Berkas telah dihapus dari daftar persyaratan Anda.',
      });
    } catch (err) {
      setFeedbackCard({
        tone: 'error',
        title: 'Gagal Menghapus Dokumen',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus.',
      });
    }
  }

  async function handleFinalize() {
    if (!declarationChecked) {
      setFeedbackCard({
        tone: 'warning',
        title: 'Pernyataan Kebenaran Wajib Dicentang',
        description: 'Silakan centang pernyataan kebenaran data sebelum mengirim formulir final.',
      });
      return;
    }
    setFinalizing(true);
    try {
      const res = await api.finalizeRegistration(true);
      setApplicant(res.applicant);
      setDraftBiodata(res.applicant.biodata);
      setChecklist(res.checklist);
      setTab('ringkasan');
      setFeedbackCard({
        tone: 'success',
        title: 'Konfirmasi Finalisasi Berhasil',
        description:
          'Formulir pendaftaran PMB Anda telah resmi diajukan dan dikunci untuk diperiksa Panitia PMB.',
      });
    } catch (err) {
      setFeedbackCard({
        tone: 'error',
        title: 'Finalisasi Belum Dapat Diproses',
        description: err instanceof Error ? err.message : 'Periksa kembali kelengkapan data Anda.',
      });
    } finally {
      setFinalizing(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.changePassword({
        currentPassword: pwdCurrent,
        newPassword: pwdNew,
        confirmPassword: pwdConfirm,
      });
      setPwdCurrent('');
      setPwdNew('');
      setPwdConfirm('');
      setFeedbackCard({
        tone: 'success',
        title: 'Kata Sandi Diperbarui',
        description: 'Kata sandi akun peserta Anda telah berhasil diganti.',
      });
    } catch (err) {
      setFeedbackCard({
        tone: 'error',
        title: 'Gagal Mengganti Kata Sandi',
        description: err instanceof Error ? err.message : 'Periksa kata sandi saat ini Anda.',
      });
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#DCE8E0] flex items-center justify-center p-6 text-base text-[#4B5E53]">
        Memuat dasbor peserta PMB...
      </div>
    );
  }

  if (!applicant || !checklist || !draftBiodata) {
    return (
      <div className="min-h-screen bg-[#DCE8E0] flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-base text-rose-800">Data peserta tidak tersedia.</p>
        <button
          type="button"
          onClick={onLogout}
          className="px-5 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white rounded-xl"
        >
          Keluar
        </button>
      </div>
    );
  }

  const docMap = new Map(applicant.documents.map((d) => [d.docType, d]));
  const statusInfo = STATUS_META[applicant.status];
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (checklist.completionPercentage / 100) * circumference;

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'ringkasan', label: 'Ringkasan & Statistik', icon: LayoutDashboard },
    { id: 'biodata', label: 'Lengkapi Biodata (A–G)', icon: FileText },
    { id: 'dokumen', label: 'Dokumen Persyaratan (H)', icon: Upload },
    { id: 'finalisasi', label: 'Pratinjau & Finalisasi', icon: ClipboardCheck },
    { id: 'cetak', label: 'Cetak Bukti Daftar', icon: Printer },
    { id: 'password', label: 'Keamanan Akun', icon: KeyRound },
  ];

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden print:h-auto print:overflow-visible flex flex-col bg-[#DCE8E0]">
      {/* Static Gradient Header */}
      <header className="no-print shrink-0 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-md z-30">
        <div className="w-full px-6 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <SchoolLogo settings={schoolSettings} className="w-12 h-12 rounded-xl" />
            <span className="text-base font-bold tracking-tight truncate">{schoolName}</span>
            <span className="hidden sm:inline text-emerald-200/70">/</span>
            <span className="hidden sm:inline text-sm font-mono font-semibold text-emerald-100 tabular-nums whitespace-nowrap">
              {applicant.registrationNumber}
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-sm text-emerald-100">
              Peserta: <strong className="text-white">{applicant.fullName}</strong>
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-white/15 hover:bg-white/25 text-white rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Static Sidebar + Scrollable Viewport */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Static Left Sidebar with Functioning Scrollbar */}
        <aside className="no-print w-full lg:w-72 shrink-0 bg-gradient-to-b from-[#053B2C] via-[#064E3B] to-[#047857] text-white lg:h-full overflow-y-auto sidebar-scroll p-5 space-y-5">
          <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
            <div className="flex items-center gap-3 mb-3 pb-3 border-b border-white/15">
              <SchoolLogo settings={schoolSettings} className="w-14 h-14 rounded-xl" />
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-emerald-200 font-semibold">
                  PMB 2027/2028
                </p>
                <p className="text-sm font-mono font-bold text-white tabular-nums truncate">
                  {applicant.registrationNumber}
                </p>
              </div>
            </div>
            <p className="text-sm font-semibold text-white">{applicant.fullName}</p>
            <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between text-xs">
              <span className="text-emerald-100">Kelengkapan</span>
              <span className="font-mono font-bold tabular-nums text-white">
                {checklist.completionPercentage}%
              </span>
            </div>
            <div className="mt-2 h-2 bg-black/30 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-300 to-white transition-all duration-300"
                style={{ width: `${checklist.completionPercentage}%` }}
              />
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setFeedbackCard(null);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-xl transition-all text-left ${
                    active
                      ? 'bg-white text-[#064E3B] font-semibold shadow-sm'
                      : 'text-emerald-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Scrollable Main Content */}
        <main className="flex-1 min-w-0 lg:h-full overflow-y-auto print:overflow-visible p-6 md:p-8 space-y-6">
          {feedbackCard && (
            <div className="no-print">
              <ConfirmationCard
                tone={feedbackCard.tone}
                title={feedbackCard.title}
                description={feedbackCard.description}
                onClose={() => setFeedbackCard(null)}
              />
            </div>
          )}

          {applicant.status === 'PERLU_PERBAIKAN' && applicant.revisionNote && tab !== 'cetak' && (
            <div className="no-print">
              <ConfirmationCard
                tone="warning"
                title="Formulir Dikembalikan Panitia untuk Perbaikan"
                description={`${applicant.revisionNote} — Silakan perbaiki biodata atau dokumen, lalu kirim ulang melalui menu Pratinjau & Finalisasi.`}
              />
            </div>
          )}

          {/* TAB 1: RINGKASAN, STATISTIK & DIAGRAM PESERTA */}
          {tab === 'ringkasan' && (
            <div className="space-y-6">
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#D4E4DA]">
                  <div>
                    <p className="text-sm text-[#4B5E53]">Status Pendaftaran Saat Ini</p>
                    <div className="mt-1">
                      <StatusIndicator status={applicant.status} />
                    </div>
                    <p className="text-sm text-[#4B5E53] mt-2 max-w-xl">
                      {statusInfo.description}
                    </p>
                    {applicant.committeeNote &&
                      applicant.status !== 'DRAFT' &&
                      applicant.status !== 'PERLU_PERBAIKAN' && (
                        <p className="text-sm text-[#14221B] mt-3 bg-[#E8F2EC] border border-[#B5CEBE] rounded-xl px-4 py-2.5">
                          Catatan Panitia: {applicant.committeeNote}
                        </p>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {!applicant.isLocked && (
                      <button
                        type="button"
                        onClick={() => setTab('biodata')}
                        className="px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl whitespace-nowrap shadow-sm"
                      >
                        Lengkapi Biodata
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab('cetak')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#B5CEBE] bg-white hover:bg-[#EDF7F1] text-[#14221B] rounded-xl whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Cetak Bukti Pendaftaran</span>
                    </button>
                  </div>
                </div>

                {/* Visual Progress Diagram + KPI Metrics */}
                <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-4 flex items-center gap-4 bg-[#EDF7F1] border border-[#B5CEBE] rounded-xl p-4">
                    <div className="relative w-24 h-24 shrink-0">
                      <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
                        <circle
                          cx="55"
                          cy="55"
                          r={radius}
                          fill="none"
                          stroke="#D4E4DA"
                          strokeWidth="12"
                        />
                        <circle
                          cx="55"
                          cy="55"
                          r={radius}
                          fill="none"
                          stroke="#059669"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-lg font-bold font-mono tabular-nums text-[#064E3B]">
                          {checklist.completionPercentage}%
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#14221B]">Diagram Progres</p>
                      <p className="text-xs text-[#4B5E53] mt-0.5">
                        {checklist.canFinalize
                          ? 'Siap difinalisasi'
                          : `${checklist.missingSummary.length} bagian perlu dilengkapi`}
                      </p>
                    </div>
                  </div>

                  <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-[#EDF7F1] border border-[#B5CEBE] rounded-xl p-4">
                      <p className="text-xs text-[#4B5E53]">Nomor Pendaftaran</p>
                      <p className="text-base font-mono font-bold text-[#047857] tabular-nums mt-1">
                        {applicant.registrationNumber}
                      </p>
                    </div>
                    <div className="bg-[#EDF7F1] border border-[#B5CEBE] rounded-xl p-4">
                      <p className="text-xs text-[#4B5E53]">Bagian Formulir Lengkap</p>
                      <p className="text-base font-mono font-bold text-[#14221B] tabular-nums mt-1">
                        {checklist.sections.filter((s) => s.completed).length} /{' '}
                        {checklist.sections.length} Bagian
                      </p>
                    </div>
                    <div className="bg-[#EDF7F1] border border-[#B5CEBE] rounded-xl p-4">
                      <p className="text-xs text-[#4B5E53]">Dokumen Wajib</p>
                      <p className="text-base font-mono font-bold text-[#14221B] tabular-nums mt-1">
                        {checklist.requiredDocsUploaded} / {checklist.requiredDocsTotal} Berkas
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Checklist Diagram & Dokumen */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-semibold text-[#14221B]">
                      Diagram Kelengkapan Bagian A–H
                    </h2>
                    {!applicant.isLocked && (
                      <button
                        type="button"
                        onClick={() => setTab('biodata')}
                        className="text-xs font-semibold text-[#047857] hover:underline"
                      >
                        Isi Formulir →
                      </button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {checklist.sections.map((sec) => {
                      const pct =
                        sec.totalCount > 0 ? Math.round((sec.filledCount / sec.totalCount) * 100) : 0;
                      return (
                        <div key={sec.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <button
                              type="button"
                              onClick={() => {
                                if (sec.key === 'dokumen') setTab('dokumen');
                                else {
                                  setBiodataSection(sec.key);
                                  setTab('biodata');
                                }
                              }}
                              className="text-left text-[#14221B] hover:text-[#047857] font-medium truncate"
                            >
                              {sec.code}. {sec.label}
                            </button>
                            <span className="font-mono text-xs tabular-nums text-[#4B5E53] shrink-0">
                              {sec.filledCount}/{sec.totalCount} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[#D4E4DA] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                sec.completed
                                  ? 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669]'
                                  : 'bg-amber-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-semibold text-[#14221B]">
                      Checklist Dokumen Persyaratan
                    </h2>
                    {!applicant.isLocked && (
                      <button
                        type="button"
                        onClick={() => setTab('dokumen')}
                        className="text-xs font-semibold text-[#047857] hover:underline"
                      >
                        Unggah Berkas →
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-[#D4E4DA]">
                    {DOCUMENT_SLOTS.map((slot) => {
                      const uploaded = docMap.get(slot.type);
                      return (
                        <div
                          key={slot.type}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-medium text-[#14221B]">{slot.label}</p>
                            <p className="text-xs text-[#4B5E53]">
                              {slot.required ? 'Wajib' : 'Opsional'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-xs font-semibold ${
                                uploaded ? 'text-[#047857]' : 'text-[#4B5E53]'
                              }`}
                            >
                              {uploaded ? 'Sudah Diunggah' : 'Belum Ada'}
                            </span>
                            <CheckCircle2
                              className={`w-4 h-4 ${
                                uploaded ? 'text-[#059669]' : 'text-slate-300'
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Riwayat Perubahan Status */}
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                <h2 className="text-base font-semibold text-[#14221B] mb-4">
                  Riwayat Perubahan Status & Verifikasi
                </h2>
                {!applicant.statusHistory || applicant.statusHistory.length === 0 ? (
                  <p className="text-sm text-[#4B5E53]">Belum ada riwayat perubahan status.</p>
                ) : (
                  <div className="divide-y divide-[#D4E4DA]">
                    {applicant.statusHistory.map((item) => (
                      <div
                        key={item.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <StatusIndicator status={item.toStatus} compact />
                            <span className="text-xs text-[#4B5E53]">
                              oleh {item.changedByName} ({item.changedByRole})
                            </span>
                          </div>
                          {item.note && <p className="text-sm text-[#14221B] mt-1">{item.note}</p>}
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[#4B5E53] shrink-0">
                          {new Date(item.createdAt).toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pengumuman Panitia */}
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                <h2 className="text-base font-semibold text-[#14221B] mb-4">
                  Informasi & Pengumuman Panitia
                </h2>
                {announcements.length === 0 ? (
                  <p className="text-sm text-[#4B5E53]">Tidak ada pengumuman terbaru.</p>
                ) : (
                  <div className="divide-y divide-[#D4E4DA]">
                    {announcements.map((ann) => (
                      <div key={ann.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="text-xs text-[#4B5E53] flex items-center gap-2">
                          <span className="font-semibold text-[#047857]">{ann.category}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {new Date(ann.createdAt).toLocaleDateString('id-ID')}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[#14221B] mt-1">{ann.title}</h3>
                        <p className="text-sm text-[#4B5E53] mt-1 leading-relaxed whitespace-pre-line">
                          {ann.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: BIODATA A-G */}
          {tab === 'biodata' && (
            <BiodataFormSections
              biodata={draftBiodata}
              sectionsChecklist={checklist.sections}
              isLocked={applicant.isLocked}
              saving={savingBiodata}
              activeSection={biodataSection}
              onSelectSection={setBiodataSection}
              onChange={setDraftBiodata}
              onSaveDraft={handleSaveBiodata}
            />
          )}

          {/* TAB 3: UPLOAD DOKUMEN (H) */}
          {tab === 'dokumen' && (
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 space-y-6 shadow-sm">
              <div className="border-b border-[#D4E4DA] pb-4">
                <h2 className="text-xl font-bold text-[#14221B]">
                  H. Upload Dokumen Persyaratan
                </h2>
                <p className="text-sm text-[#4B5E53] mt-1">
                  Unggah hasil pindai atau foto berkas yang terbaca jelas (format PDF, JPG, atau PNG,
                  maksimal 5 MB per berkas).
                </p>
              </div>

              {applicant.isLocked && (
                <div className="border border-[#B5CEBE] bg-[#EDF7F1] rounded-xl p-4 flex items-center gap-3 text-sm text-[#14221B]">
                  <Lock className="w-4 h-4 text-[#047857] shrink-0" />
                  <span>Dokumen terkunci setelah finalisasi pendaftaran.</span>
                </div>
              )}

              <div className="divide-y divide-[#D4E4DA]">
                {DOCUMENT_SLOTS.map((slot) => {
                  const uploaded = docMap.get(slot.type);
                  const isBusy = uploadingSlot === slot.type;
                  return (
                    <div
                      key={slot.type}
                      className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-[#14221B]">{slot.label}</h3>
                          <span className="text-xs text-[#4B5E53]">
                            · {slot.required ? 'Wajib' : 'Opsional'}
                          </span>
                        </div>
                        <p className="text-sm text-[#4B5E53]">{slot.description}</p>
                        {uploaded && (
                          <p className="text-xs font-semibold text-[#047857] pt-1">
                            Terunggah: {uploaded.originalName} (
                            <span className="font-mono tabular-nums">
                              {(uploaded.fileSize / 1024).toFixed(0)} KB
                            </span>
                            )
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {uploaded && (
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(uploaded)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#B5CEBE] bg-white hover:bg-[#EDF7F1] text-[#14221B] rounded-xl"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat</span>
                          </button>
                        )}

                        {!applicant.isLocked && (
                          <>
                            <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl cursor-pointer shadow-sm">
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {isBusy
                                  ? 'Mengunggah...'
                                  : uploaded
                                  ? 'Ganti Berkas'
                                  : 'Pilih & Unggah'}
                              </span>
                              <input
                                type="file"
                                accept={slot.acceptedFormats}
                                disabled={isBusy}
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  handleUploadFile(slot.type, f);
                                }}
                              />
                            </label>

                            {uploaded && (
                              <button
                                type="button"
                                onClick={() => handleDeleteDoc(slot.type)}
                                className="p-2 text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl"
                                aria-label={`Hapus ${slot.label}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: FINALISASI */}
          {tab === 'finalisasi' && (
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
              <div className="border-b border-[#D4E4DA] pb-4 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#047857]">
                    Tahap 3 · Pratinjau Seluruh Data
                  </p>
                  <h2 className="text-2xl font-bold text-[#14221B] mt-1">
                    Pratinjau & Finalisasi Pendaftaran
                  </h2>
                  <p className="text-sm text-[#4B5E53] mt-1">
                    Periksa kembali seluruh data biodata dan dokumen sebelum mengirim formulir final.
                  </p>
                </div>
                <StatusIndicator status={applicant.status} />
              </div>

              {!checklist.canFinalize && !applicant.isLocked && (
                <ConfirmationCard
                  tone="warning"
                  title="Data Belum Lengkap 100%"
                  description="Lengkapi bagian berikut sebelum melakukan finalisasi:"
                >
                  <ul className="list-disc pl-5 text-xs space-y-1 text-amber-950">
                    {checklist.missingSummary.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </ConfirmationCard>
              )}

              <div className="space-y-5">
                {[
                  {
                    key: 'pribadi',
                    title: 'A. Data Pribadi Calon Murid',
                    rows: [
                      ['Nama Lengkap', applicant.biodata.pribadi.namaLengkap],
                      ['Nama Panggilan', applicant.biodata.pribadi.namaPanggilan],
                      ['NIK', applicant.biodata.pribadi.nik],
                      ['No. KK', applicant.biodata.pribadi.noKk],
                      [
                        'Jenis Kelamin',
                        applicant.biodata.pribadi.jenisKelamin === 'L'
                          ? 'Laki-laki'
                          : applicant.biodata.pribadi.jenisKelamin === 'P'
                          ? 'Perempuan'
                          : '-',
                      ],
                      [
                        'Tempat, Tanggal Lahir',
                        `${applicant.biodata.pribadi.tempatLahir}, ${applicant.biodata.pribadi.tanggalLahir}`,
                      ],
                    ],
                  },
                  {
                    key: 'ayah',
                    title: 'B. Data Ayah',
                    rows: [
                      ['Nama Ayah', applicant.biodata.ayah.namaLengkap],
                      ['Status', applicant.biodata.ayah.statusHidup],
                      ['Pekerjaan', applicant.biodata.ayah.pekerjaan],
                      ['No. HP/WA', applicant.biodata.ayah.noHp],
                    ],
                  },
                  {
                    key: 'ibu',
                    title: 'C. Data Ibu',
                    rows: [
                      ['Nama Ibu', applicant.biodata.ibu.namaLengkap],
                      ['Status', applicant.biodata.ibu.statusHidup],
                      ['Pekerjaan', applicant.biodata.ibu.pekerjaan],
                      ['No. HP/WA', applicant.biodata.ibu.noHp],
                    ],
                  },
                  {
                    key: 'alamat',
                    title: 'E. Data Alamat',
                    rows: [
                      ['Alamat Jalan/Dusun', applicant.biodata.alamat.alamatJalan],
                      ['RT/RW', applicant.biodata.alamat.rtRw],
                      [
                        'Desa / Kecamatan',
                        `${applicant.biodata.alamat.desaKelurahan}, ${applicant.biodata.alamat.kecamatan}`,
                      ],
                      ['Tinggal Bersama', applicant.biodata.alamat.tinggalBersama],
                    ],
                  },
                  {
                    key: 'pendidikan',
                    title: 'F. Data Pendidikan',
                    rows: [
                      ['Asal Sekolah', applicant.biodata.pendidikan.asalSekolah],
                      ['Status Sekolah', applicant.biodata.pendidikan.statusSekolahAsal],
                      ['Tahun Lulus', applicant.biodata.pendidikan.tahunLulus],
                    ],
                  },
                  {
                    key: 'kesehatan',
                    title: 'G. Data Kesehatan & Kebutuhan Khusus',
                    rows: [
                      ['Golongan Darah', applicant.biodata.kesehatan.golonganDarah],
                      [
                        'Tinggi / Berat Badan',
                        `${applicant.biodata.kesehatan.tinggiBadanCm || '-'} cm / ${
                          applicant.biodata.kesehatan.beratBadanKg || '-'
                        } kg`,
                      ],
                      ['Kebutuhan Khusus', applicant.biodata.kesehatan.kebutuhanKhusus],
                    ],
                  },
                ].map((block) => (
                  <div key={block.key} className="border border-[#B5CEBE] bg-white rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold text-[#14221B]">{block.title}</h3>
                      {!applicant.isLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            setBiodataSection(block.key);
                            setTab('biodata');
                          }}
                          className="text-xs font-semibold text-[#047857] hover:underline"
                        >
                          Edit Bagian Ini
                        </button>
                      )}
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                      {block.rows.map(([label, val]) => (
                        <div
                          key={label}
                          className="py-1 border-b border-[#EDF7F1] flex justify-between gap-4"
                        >
                          <dt className="text-[#4B5E53]">{label}</dt>
                          <dd className="font-medium text-[#14221B] text-right">{val || '-'}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}

                <div className="border border-[#B5CEBE] bg-white rounded-xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-[#14221B]">
                      H. Dokumen Persyaratan yang Diunggah
                    </h3>
                    {!applicant.isLocked && (
                      <button
                        type="button"
                        onClick={() => setTab('dokumen')}
                        className="text-xs font-semibold text-[#047857] hover:underline"
                      >
                        Kelola Dokumen
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-[#EDF7F1]">
                    {DOCUMENT_SLOTS.map((slot) => {
                      const doc = docMap.get(slot.type);
                      return (
                        <div
                          key={slot.type}
                          className="py-2.5 flex items-center justify-between gap-4 text-sm"
                        >
                          <span className="font-medium text-[#14221B]">{slot.label}</span>
                          {doc ? (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex items-center gap-1.5 font-semibold text-[#047857] hover:underline"
                            >
                              <Eye className="w-4 h-4" />
                              <span>{doc.originalName}</span>
                            </button>
                          ) : (
                            <span className="text-[#4B5E53]">Belum diunggah</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {!applicant.isLocked ? (
                <div className="pt-6 border-t border-[#D4E4DA] space-y-4">
                  <label className="flex items-start gap-3 p-4 rounded-xl border border-[#B5CEBE] bg-[#EDF7F1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={declarationChecked}
                      onChange={(e) => setDeclarationChecked(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#059669]"
                    />
                    <span className="text-sm text-[#14221B] leading-relaxed">
                      Saya menyatakan dengan sebenar-benarnya bahwa seluruh data biodata dan dokumen
                      persyaratan yang diisikan adalah benar, sah, dan dapat dipertanggungjawabkan.
                      Setelah dikirim, formulir akan dikunci untuk proses verifikasi panitia.
                    </span>
                  </label>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!checklist.canFinalize || !declarationChecked || finalizing}
                      onClick={handleFinalize}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 disabled:opacity-50 rounded-xl transition-all shadow-sm"
                    >
                      <Send className="w-4 h-4" />
                      <span>
                        {finalizing
                          ? 'Mengirim Formulir Final...'
                          : applicant.status === 'PERLU_PERBAIKAN'
                          ? 'Kirim Ulang Finalisasi Perbaikan'
                          : 'Kirim Formulir Final (Finalisasi)'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <ConfirmationCard
                  tone="info"
                  title={`Formulir Terkunci (${statusInfo.label})`}
                  description="Formulir Anda telah difinalisasi dan sedang dalam penanganan Panitia PMB."
                />
              )}
            </div>
          )}

          {/* TAB 5: CETAK BUKTI PENDAFTARAN */}
          {tab === 'cetak' && (
            <PrintableRegistrationProof
              schoolSettings={schoolSettings}
              applicant={applicant}
              onBack={() => setTab('ringkasan')}
            />
          )}

          {/* TAB 6: KEAMANAN AKUN */}
          {tab === 'password' && (
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 max-w-xl shadow-sm">
              <h2 className="text-xl font-bold text-[#14221B]">Perbarui Kata Sandi Akun</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Username login Anda tetap menggunakan nomor pendaftaran{' '}
                <span className="font-mono font-semibold text-[#064E3B]">{user.username}</span>.
              </p>

              <form onSubmit={handleChangePassword} className="mt-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#14221B] mb-1.5">
                    Kata Sandi Saat Ini
                  </label>
                  <input
                    type="password"
                    required
                    value={pwdCurrent}
                    onChange={(e) => setPwdCurrent(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#14221B] mb-1.5">
                    Kata Sandi Baru (Min. 8 karakter, huruf & angka)
                  </label>
                  <input
                    type="password"
                    required
                    value={pwdNew}
                    onChange={(e) => setPwdNew(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#14221B] mb-1.5">
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <input
                    type="password"
                    required
                    value={pwdConfirm}
                    onChange={(e) => setPwdConfirm(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl shadow-sm"
                >
                  Simpan Kata Sandi Baru
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Static Footer */}
      <footer className="no-print shrink-0 border-t border-[#0B5A42] bg-[#052E23] py-3.5 px-6 text-center text-xs sm:text-sm text-emerald-100">
        <span>
          {schoolName} · <strong className="text-white">Developer by Panitia PMB 2027/2028</strong>
        </span>
      </footer>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

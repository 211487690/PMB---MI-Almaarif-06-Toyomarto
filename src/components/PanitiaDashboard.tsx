import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  KeyRound,
  LogOut,
  Megaphone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api, type ChecklistEvaluation } from '../lib/api';
import { exportApplicantsToExcel, exportApplicantsToLandscapePdf } from '../lib/exporters';
import {
  DOCUMENT_SLOTS,
  STATUS_META,
  type ActivityLogItem,
  type AnnouncementItem,
  type ApplicantRecord,
  type AuthUser,
  type SchoolSettings,
  type UploadedDocument,
} from '../types/spmb';
import { ConfirmationCard, type ConfirmationTone } from './ConfirmationCard';
import { DashboardCharts } from './DashboardCharts';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { SchoolLogo } from './SchoolLogo';
import { StatusIndicator } from './StatusBadge';

interface PanitiaDashboardProps {
  schoolSettings: SchoolSettings | null;
  onSettingsUpdated: (settings: SchoolSettings) => void;
  user: AuthUser;
  onLogout: () => void;
}

type PanitiaTab =
  | 'statistik'
  | 'pendaftar'
  | 'pengumuman'
  | 'logo'
  | 'backup'
  | 'log'
  | 'password';

type FilterScope =
  | 'ALL'
  | 'BELUM_LENGKAP'
  | 'DIAJUKAN'
  | 'PERLU_PERBAIKAN'
  | 'TERVERIFIKASI'
  | 'SELEKSI';

export function PanitiaDashboard({
  schoolSettings,
  onSettingsUpdated,
  user,
  onLogout,
}: PanitiaDashboardProps) {
  const [tab, setTab] = useState<PanitiaTab>('statistik');
  const [applicants, setApplicants] = useState<ApplicantRecord[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    belumLengkap: 0,
    diajukan: 0,
    perluPerbaikan: 0,
    terverifikasi: 0,
    diterima: 0,
    cadangan: 0,
    tidakDiterima: 0,
  });
  const [loading, setLoading] = useState(true);

  // Animated Confirmation Card state
  const [confirmCard, setConfirmCard] = useState<{
    tone: ConfirmationTone;
    title: string;
    description: string;
    extraLines?: string[];
  } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<FilterScope>('ALL');

  // Detail inspection state
  const [selectedDetail, setSelectedDetail] = useState<{
    applicant: ApplicantRecord;
    checklist: ChecklistEvaluation;
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<UploadedDocument | null>(null);

  // Landscape Print Preview Modal state
  const [showLandscapePrint, setShowLandscapePrint] = useState(false);

  // Backup & Restore state
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);

  // Create / Edit / Delete Applicant CRUD states
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    birthPlace: '',
    birthDate: '',
    nik: '',
    address: '',
    previousSchool: '',
    whatsapp: '',
  });
  const [editingApplicant, setEditingApplicant] = useState<ApplicantRecord | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    birthPlace: '',
    birthDate: '',
    nik: '',
    address: '',
    previousSchool: '',
    whatsapp: '',
  });
  const [pendingDeleteApplicant, setPendingDeleteApplicant] = useState<ApplicantRecord | null>(null);

  // Action forms inside detail view
  const [returnNote, setReturnNote] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [decisionNote, setDecisionNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Announcements CRUD state
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState('Informasi');
  const [annContent, setAnnContent] = useState('');
  const [editingAnn, setEditingAnn] = useState<AnnouncementItem | null>(null);
  const [annBusy, setAnnBusy] = useState(false);

  // School Logo & Branding state
  const [schoolForm, setSchoolForm] = useState({
    schoolName: schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto',
    subtitle:
      schoolSettings?.subtitle ||
      'Sistem Penerimaan Murid Baru (PMB) Tahun Pelajaran 2027/2028',
    address:
      schoolSettings?.address ||
      'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153',
  });
  const [logoUploading, setLogoUploading] = useState(false);

  // Logs & Password state
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');

  useEffect(() => {
    if (schoolSettings) {
      setSchoolForm({
        schoolName: schoolSettings.schoolName,
        subtitle: schoolSettings.subtitle,
        address: schoolSettings.address,
      });
    }
  }, [schoolSettings]);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('print-landscape');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('print-landscape');
    };
  }, []);

  const loadApplicants = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPanitiaApplicants();
      setApplicants(res.applicants);
      setStats(res.stats);
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Memuat Data Pendaftar',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat memuat data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAnnouncements = useCallback(async () => {
    try {
      const list = await api.getPanitiaAnnouncements();
      setAnnouncements(list);
    } catch {
      setAnnouncements([]);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const list = await api.getPanitiaLogs();
      setLogs(list);
    } catch {
      setLogs([]);
    }
  }, []);

  useEffect(() => {
    loadApplicants();
  }, [loadApplicants]);

  useEffect(() => {
    if (tab === 'pengumuman') loadAnnouncements();
    if (tab === 'log') loadLogs();
  }, [tab, loadAnnouncements, loadLogs]);

  async function openApplicantDetail(id: number) {
    setDetailLoading(true);
    setConfirmCard(null);
    setReturnNote('');
    setVerifyNote('');
    setDecisionNote('');
    try {
      const res = await api.getPanitiaApplicantDetail(id);
      setSelectedDetail(res);
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Membuka Detail',
        description: err instanceof Error ? err.message : 'Data tidak ditemukan.',
      });
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCreateApplicant(e: React.FormEvent) {
    e.preventDefault();
    setActionBusy(true);
    try {
      const created = await api.createPanitiaApplicant({
        ...createForm,
        nik: createForm.nik.replace(/\D/g, '').slice(0, 16),
      });
      setShowCreateForm(false);
      setCreateForm({
        fullName: '',
        birthPlace: '',
        birthDate: '',
        nik: '',
        address: '',
        previousSchool: '',
        whatsapp: '',
      });
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Pendaftar Baru Ditambahkan',
        description: `Data calon murid ${created.fullName} berhasil disimpan dalam transaksi database.`,
        extraLines: [
          `Username / No. Pendaftaran: ${created.registrationNumber}`,
          `Kata Sandi Sementara (Sekali Tampil): ${created.password}`,
        ],
      });
      await loadApplicants();
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Menambah Pendaftar',
        description: err instanceof Error ? err.message : 'Periksa kembali isian formulir.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  function startEditApplicant(item: ApplicantRecord) {
    setEditingApplicant(item);
    setEditForm({
      fullName: item.fullName,
      birthPlace: item.birthPlace,
      birthDate: item.birthDate,
      nik: item.nik,
      address: item.address,
      previousSchool: item.previousSchool,
      whatsapp: item.whatsapp,
    });
  }

  async function handleSaveEditApplicant(e: React.FormEvent) {
    e.preventDefault();
    if (!editingApplicant) return;
    setActionBusy(true);
    try {
      const res = await api.updatePanitiaApplicant(editingApplicant.id, {
        ...editForm,
        nik: editForm.nik.replace(/\D/g, '').slice(0, 16),
        biodata: editingApplicant.biodata,
      });
      setEditingApplicant(null);
      if (selectedDetail?.applicant.id === res.applicant.id) {
        setSelectedDetail(res);
      }
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Perubahan Data Tersimpan',
        description: `Data pendaftar ${res.applicant.fullName} (${res.applicant.registrationNumber}) berhasil diperbarui.`,
      });
      await loadApplicants();
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Memperbarui Data',
        description: err instanceof Error ? err.message : 'Periksa kembali data yang diubah.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmDeleteApplicant() {
    if (!pendingDeleteApplicant) return;
    setActionBusy(true);
    try {
      const target = pendingDeleteApplicant;
      await api.deletePanitiaApplicant(target.id);
      setPendingDeleteApplicant(null);
      if (selectedDetail?.applicant.id === target.id) {
        setSelectedDetail(null);
      }
      setConfirmCard({
        tone: 'info',
        title: 'Konfirmasi Penghapusan Data',
        description: `Pendaftar ${target.fullName} (${target.registrationNumber}) beserta berkas terkait telah dihapus.`,
      });
      await loadApplicants();
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Menghapus Data',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReturnForRevision() {
    if (!selectedDetail) return;
    if (returnNote.trim().length < 5) {
      setConfirmCard({
        tone: 'warning',
        title: 'Catatan Perbaikan Diperlukan',
        description: 'Alasan atau catatan perbaikan wajib diisi (minimal 5 karakter).',
      });
      return;
    }
    setActionBusy(true);
    try {
      const res = await api.returnForRevision(selectedDetail.applicant.id, returnNote.trim());
      setSelectedDetail(res);
      setReturnNote('');
      setConfirmCard({
        tone: 'warning',
        title: 'Konfirmasi Pengembalian Berkas',
        description: `Pendaftaran ${res.applicant.registrationNumber} dikembalikan dengan status Perlu Perbaikan dan biodata dibuka kembali untuk peserta.`,
      });
      await loadApplicants();
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Mengembalikan Berkas',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleVerifyApplicant() {
    if (!selectedDetail) return;
    setActionBusy(true);
    try {
      const res = await api.verifyApplicant(selectedDetail.applicant.id, verifyNote.trim());
      setSelectedDetail(res);
      setVerifyNote('');
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Verifikasi Pendaftaran',
        description: `Pendaftaran ${res.applicant.registrationNumber} telah dinyatakan TERVERIFIKASI.`,
      });
      await loadApplicants();
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Memverifikasi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSelectionDecision(decision: 'DITERIMA' | 'CADANGAN' | 'TIDAK_DITERIMA') {
    if (!selectedDetail) return;
    setActionBusy(true);
    try {
      const res = await api.setSelectionDecision(
        selectedDetail.applicant.id,
        decision,
        decisionNote.trim()
      );
      setSelectedDetail(res);
      setDecisionNote('');
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Keputusan Seleksi Disimpan',
        description: `Status seleksi ${res.applicant.registrationNumber} ditetapkan menjadi ${decision}.`,
      });
      await loadApplicants();
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Menetapkan Keputusan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSubmitAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;
    setAnnBusy(true);
    try {
      if (editingAnn) {
        await api.updateAnnouncement(editingAnn.id, {
          title: annTitle.trim(),
          category: annCategory,
          content: annContent.trim(),
          isActive: editingAnn.isActive,
        });
        setEditingAnn(null);
        setConfirmCard({
          tone: 'success',
          title: 'Konfirmasi Pengumuman Diperbarui',
          description: `Pengumuman "${annTitle.trim()}" telah berhasil diubah.`,
        });
      } else {
        await api.createAnnouncement({
          title: annTitle.trim(),
          category: annCategory,
          content: annContent.trim(),
        });
        setConfirmCard({
          tone: 'success',
          title: 'Konfirmasi Pengumuman Diterbitkan',
          description: `Pengumuman "${annTitle.trim()}" kini tampil di portal dan dasbor peserta.`,
        });
      }
      setAnnTitle('');
      setAnnContent('');
      await loadAnnouncements();
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Menyimpan Pengumuman',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setAnnBusy(false);
    }
  }

  async function handleSaveSchoolSettings(e: React.FormEvent) {
    e.preventDefault();
    setLogoUploading(true);
    try {
      const updated = await api.updateSchoolSettings(schoolForm);
      onSettingsUpdated(updated);
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Identitas Sekolah Diperbarui',
        description: 'Nama, subjudul, dan alamat madrasah berhasil disimpan.',
      });
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Memperbarui Identitas',
        description: err instanceof Error ? err.message : 'Periksa kembali isian.',
      });
    } finally {
      setLogoUploading(false);
    }
  }

  async function handleUploadLogo(file: File | undefined) {
    if (!file) return;
    setLogoUploading(true);
    try {
      const updated = await api.uploadSchoolLogo(file);
      onSettingsUpdated(updated);
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Logo Madrasah Diubah',
        description: `Logo baru (${file.name}) langsung diterapkan di seluruh halaman aplikasi dan bukti cetak.`,
      });
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Mengunggah Logo',
        description: err instanceof Error ? err.message : 'Gunakan file JPG atau PNG.',
      });
    } finally {
      setLogoUploading(false);
    }
  }

  async function handleResetLogo() {
    setLogoUploading(true);
    try {
      const updated = await api.resetSchoolLogo();
      onSettingsUpdated(updated);
      setConfirmCard({
        tone: 'info',
        title: 'Logo Dikembalikan ke Bawaan',
        description: 'Lambang madrasah bawaan kembali aktif digunakan.',
      });
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Mereset Logo',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setLogoUploading(false);
    }
  }

  async function handleDownloadBackup() {
    setBackupBusy(true);
    try {
      const { blob, filename } = await api.downloadBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Backup Data Berhasil Diunduh',
        description: `Arsip cadangan lengkap database PMB (${filename}, ${(blob.size / 1024).toFixed(1)} KB) beserta dokumen persyaratan dan logo telah diunduh.`,
      });
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Membuat File Backup',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat mencadangkan data.',
      });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleConfirmRestore() {
    if (!pendingRestoreFile) return;
    setBackupBusy(true);
    try {
      const res = await api.restoreBackup(pendingRestoreFile);
      const restoredFile = pendingRestoreFile;
      setPendingRestoreFile(null);
      if (res.settings) {
        onSettingsUpdated(res.settings);
      }
      await Promise.all([loadApplicants(), loadAnnouncements(), loadLogs()]);
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Restore Data Berhasil',
        description: `Database berhasil dipulihkan dari file "${restoredFile.name}".`,
        extraLines: [
          `Pendaftar dipulihkan: ${res.summary.applicants} data`,
          `Dokumen berkas dipulihkan: ${res.summary.documents} berkas`,
          `Pengumuman dipulihkan: ${res.summary.announcements} item`,
        ],
      });
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Memulihkan Data (Restore)',
        description:
          err instanceof Error
            ? err.message
            : 'Pastikan file backup berformat JSON resmi dari sistem PMB.',
      });
    } finally {
      setBackupBusy(false);
    }
  }

  function handleExportExcel() {
    const target = filteredApplicants.length > 0 ? filteredApplicants : applicants;
    exportApplicantsToExcel(target, schoolSettings);
    setConfirmCard({
      tone: 'success',
      title: 'Konfirmasi Eksport Excel (.xlsx) Berhasil',
      description: `File Excel berisi ${target.length} data pendaftar (sheet Data Pendaftar & Rekap Statistik) telah diunduh dan siap dibuka di Microsoft Excel.`,
    });
  }

  function handleExportLandscapePdf() {
    const target = filteredApplicants.length > 0 ? filteredApplicants : applicants;
    exportApplicantsToLandscapePdf(target, schoolSettings);
    setConfirmCard({
      tone: 'success',
      title: 'Konfirmasi Eksport PDF Landscape Siap Cetak',
      description: `Laporan PDF A4 Landscape (${target.length} pendaftar) telah dibuat dan siap dicetak.`,
    });
  }

  function handlePrintLandscapePreview() {
    document.body.classList.add('print-landscape');
    window.print();
  }

  async function handleChangeAdminPassword(e: React.FormEvent) {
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
      setConfirmCard({
        tone: 'success',
        title: 'Konfirmasi Kata Sandi Panitia Diperbarui',
        description: 'Kata sandi akun panitia berhasil diperbarui.',
      });
    } catch (err) {
      setConfirmCard({
        tone: 'error',
        title: 'Gagal Mengganti Kata Sandi',
        description: err instanceof Error ? err.message : 'Periksa kata sandi saat ini.',
      });
    }
  }

  const filteredApplicants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applicants.filter((a) => {
      if (filterScope === 'BELUM_LENGKAP') {
        if (!(a.status === 'DRAFT' && a.completionPercentage < 100)) return false;
      } else if (filterScope === 'DIAJUKAN') {
        if (a.status !== 'DIAJUKAN') return false;
      } else if (filterScope === 'PERLU_PERBAIKAN') {
        if (a.status !== 'PERLU_PERBAIKAN') return false;
      } else if (filterScope === 'TERVERIFIKASI') {
        if (a.status !== 'TERVERIFIKASI') return false;
      } else if (filterScope === 'SELEKSI') {
        if (!['DITERIMA', 'CADANGAN', 'TIDAK_DITERIMA'].includes(a.status)) return false;
      }

      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.registrationNumber.toLowerCase().includes(q) ||
        a.nik.includes(q) ||
        a.previousSchool.toLowerCase().includes(q)
      );
    });
  }, [applicants, filterScope, searchQuery]);

  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';
  const schoolSubtitle =
    schoolSettings?.subtitle || 'Sistem Penerimaan Murid Baru (PMB) Tahun Pelajaran 2027/2028';
  const schoolAddress =
    schoolSettings?.address || 'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153';
  const printRows = filteredApplicants.length > 0 ? filteredApplicants : applicants;

  const navItems: Array<{ id: PanitiaTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'statistik', label: 'Statistik & Diagram', icon: BarChart3 },
    { id: 'pendaftar', label: 'Kelola Pendaftar (CRUD)', icon: Users },
    { id: 'pengumuman', label: 'Kelola Pengumuman', icon: Megaphone },
    { id: 'logo', label: 'Ubah Logo & Madrasah', icon: ImagePlus },
    { id: 'backup', label: 'Backup & Restore Data', icon: Database },
    { id: 'log', label: 'Log Aktivitas Sistem', icon: ClipboardList },
    { id: 'password', label: 'Keamanan Akun Panitia', icon: KeyRound },
  ];

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669]';

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden print:h-auto print:overflow-visible flex flex-col bg-[#DCE8E0]">
      {/* Static Gradient Header */}
      <header
        className={`${
          showLandscapePrint ? 'no-print' : ''
        } shrink-0 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-md z-30`}
      >
        <div className="w-full px-6 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <SchoolLogo settings={schoolSettings} className="w-12 h-12 rounded-xl" />
            <span className="text-base font-bold tracking-tight whitespace-nowrap">
              Dasbor Panitia PMB
            </span>
            <span className="hidden sm:inline text-emerald-200/70">/</span>
            <span className="hidden sm:inline text-sm text-emerald-100 truncate">{schoolName}</span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-sm text-emerald-100">
              Admin: <strong className="text-white">{user.username}</strong>
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-white/15 hover:bg-white/25 text-white rounded-xl transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Static Sidebar with Working Scrollbar + Scrollable Main Viewport */}
      <div
        className={`${
          showLandscapePrint ? 'no-print' : ''
        } flex-1 min-h-0 flex flex-col lg:flex-row`}
      >
        <aside className="w-full lg:w-72 shrink-0 bg-gradient-to-b from-[#053B2C] via-[#064E3B] to-[#047857] text-white lg:h-full overflow-y-auto sidebar-scroll p-5 space-y-5">
          {/* Brand Card with Enlarged Logo */}
          <div className="bg-white/10 border border-white/15 rounded-2xl p-4 flex items-center gap-3.5">
            <SchoolLogo settings={schoolSettings} className="w-16 h-16 rounded-2xl" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
                Panitia PMB 2027/2028
              </p>
              <p className="text-sm font-bold text-white leading-snug truncate">{schoolName}</p>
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
                    setSelectedDetail(null);
                    setConfirmCard(null);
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

          {/* Summary Breakdown */}
          <div className="bg-white/10 border border-white/15 rounded-2xl p-4 space-y-2.5 text-xs">
            <p className="font-semibold text-white pb-2 border-b border-white/15">
              Ringkasan Data PMB
            </p>
            <div className="flex justify-between">
              <span className="text-emerald-100">Total Pendaftar</span>
              <span className="font-mono font-bold tabular-nums">{stats.total}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-100">Belum Lengkapi Biodata</span>
              <span className="font-mono font-bold tabular-nums text-amber-200">
                {stats.belumLengkap}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-100">Menunggu Verifikasi</span>
              <span className="font-mono font-bold tabular-nums text-emerald-200">
                {stats.diajukan}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-100">Perlu Perbaikan</span>
              <span className="font-mono font-bold tabular-nums text-amber-200">
                {stats.perluPerbaikan}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-100">Terverifikasi</span>
              <span className="font-mono font-bold tabular-nums">{stats.terverifikasi}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-white/15">
              <span className="text-emerald-100">Diterima</span>
              <span className="font-mono font-bold tabular-nums text-emerald-200">
                {stats.diterima}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-100">Cadangan</span>
              <span className="font-mono font-bold tabular-nums">{stats.cadangan}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-100">Belum Diterima</span>
              <span className="font-mono font-bold tabular-nums">{stats.tidakDiterima}</span>
            </div>
          </div>
        </aside>

        {/* Scrollable Main Content */}
        <main className="flex-1 min-w-0 lg:h-full overflow-y-auto p-6 md:p-8 space-y-6">
          {confirmCard && (
            <ConfirmationCard
              tone={confirmCard.tone}
              title={confirmCard.title}
              description={confirmCard.description}
              onClose={() => setConfirmCard(null)}
            >
              {confirmCard.extraLines && (
                <div className="bg-white/90 border border-[#B5CEBE] rounded-xl p-3 font-mono text-xs space-y-1 text-[#14221B]">
                  {confirmCard.extraLines.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              )}
            </ConfirmationCard>
          )}

          {/* Delete Confirmation Card */}
          {pendingDeleteApplicant && (
            <ConfirmationCard
              tone="warning"
              title={`Konfirmasi Hapus Data: ${pendingDeleteApplicant.fullName}`}
              description={`Apakah Anda yakin ingin menghapus permanen pendaftar ${pendingDeleteApplicant.registrationNumber} beserta akun dan dokumen yang diunggah?`}
              onClose={() => setPendingDeleteApplicant(null)}
            >
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleConfirmDeleteApplicant}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl"
                >
                  Ya, Hapus Permanen
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDeleteApplicant(null)}
                  className="px-4 py-2 text-xs font-medium bg-white border border-amber-300 rounded-xl"
                >
                  Batal
                </button>
              </div>
            </ConfirmationCard>
          )}

          {/* TAB 1: STATISTIK & DIAGRAM */}
          {tab === 'statistik' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-[#14221B]">
                    Statistik & Diagram Pendaftaran PMB
                  </h1>
                  <p className="text-sm text-[#4B5E53]">
                    Pemantauan real-time status pendaftar, kelengkapan biodata, dan asal sekolah.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold text-[#064E3B] bg-[#F6FAF7] border border-[#B5CEBE] hover:bg-[#E8F2EC] rounded-xl shadow-sm"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    <span>Eksport Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportLandscapePdf}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold text-[#064E3B] bg-[#F6FAF7] border border-[#B5CEBE] hover:bg-[#E8F2EC] rounded-xl shadow-sm"
                  >
                    <FileText className="w-4 h-4 text-[#047857]" />
                    <span>PDF Landscape</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('pendaftar')}
                    className="px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl shadow-sm"
                  >
                    Kelola Data Pendaftar →
                  </button>
                </div>
              </div>

              <DashboardCharts applicants={applicants} stats={stats} />
            </div>
          )}

          {/* TAB 2: KELOLA PENDAFTAR (CRUD) + EXPORT EXCEL & PDF LANDSCAPE */}
          {tab === 'pendaftar' && !selectedDetail && (
            <div className="space-y-6">
              {showCreateForm && (
                <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-[#D4E4DA] pb-3">
                    <h2 className="text-lg font-bold text-[#14221B]">
                      Tambah Pendaftar Baru (Panitia)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="text-xs font-medium text-[#4B5E53] hover:text-[#14221B]"
                    >
                      Tutup
                    </button>
                  </div>
                  <form onSubmit={handleCreateApplicant} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium mb-1">Nama Lengkap *</label>
                      <input
                        type="text"
                        required
                        value={createForm.fullName}
                        onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Tempat Lahir *</label>
                      <input
                        type="text"
                        required
                        value={createForm.birthPlace}
                        onChange={(e) =>
                          setCreateForm({ ...createForm, birthPlace: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Tanggal Lahir *</label>
                      <input
                        type="date"
                        required
                        value={createForm.birthDate}
                        onChange={(e) =>
                          setCreateForm({ ...createForm, birthDate: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">NIK (16 Digit) *</label>
                      <input
                        type="text"
                        maxLength={16}
                        required
                        value={createForm.nik}
                        onChange={(e) =>
                          setCreateForm({
                            ...createForm,
                            nik: e.target.value.replace(/\D/g, '').slice(0, 16),
                          })
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">No. WhatsApp *</label>
                      <input
                        type="tel"
                        required
                        value={createForm.whatsapp}
                        onChange={(e) => setCreateForm({ ...createForm, whatsapp: e.target.value })}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium mb-1">
                        Asal Sekolah (TK/RA/PAUD) *
                      </label>
                      <input
                        type="text"
                        required
                        value={createForm.previousSchool}
                        onChange={(e) =>
                          setCreateForm({ ...createForm, previousSchool: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium mb-1">Alamat Lengkap *</label>
                      <textarea
                        rows={2}
                        required
                        value={createForm.address}
                        onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-2 flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setShowCreateForm(false)}
                        className="px-4 py-2 text-sm border border-[#B5CEBE] bg-white rounded-xl"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] rounded-xl"
                      >
                        {actionBusy ? 'Menyimpan...' : 'Simpan & Terbitkan Akun'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {editingApplicant && (
                <div className="bg-[#F6FAF7] border border-[#8BC4A4] rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-[#D4E4DA] pb-3">
                    <h2 className="text-lg font-bold text-[#14221B]">
                      Edit Data Pendaftar ({editingApplicant.registrationNumber})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditingApplicant(null)}
                      className="text-xs font-medium text-[#4B5E53]"
                    >
                      Batal
                    </button>
                  </div>
                  <form
                    onSubmit={handleSaveEditApplicant}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium mb-1">Nama Lengkap</label>
                      <input
                        type="text"
                        required
                        value={editForm.fullName}
                        onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Tempat Lahir</label>
                      <input
                        type="text"
                        required
                        value={editForm.birthPlace}
                        onChange={(e) => setEditForm({ ...editForm, birthPlace: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Tanggal Lahir</label>
                      <input
                        type="date"
                        required
                        value={editForm.birthDate}
                        onChange={(e) => setEditForm({ ...editForm, birthDate: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">NIK (16 Digit)</label>
                      <input
                        type="text"
                        maxLength={16}
                        required
                        value={editForm.nik}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            nik: e.target.value.replace(/\D/g, '').slice(0, 16),
                          })
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">No. WhatsApp</label>
                      <input
                        type="tel"
                        required
                        value={editForm.whatsapp}
                        onChange={(e) => setEditForm({ ...editForm, whatsapp: e.target.value })}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium mb-1">Asal Sekolah</label>
                      <input
                        type="text"
                        required
                        value={editForm.previousSchool}
                        onChange={(e) =>
                          setEditForm({ ...editForm, previousSchool: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium mb-1">Alamat</label>
                      <textarea
                        rows={2}
                        required
                        value={editForm.address}
                        onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-2 flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setEditingApplicant(null)}
                        className="px-4 py-2 text-sm border border-[#B5CEBE] bg-white rounded-xl"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] rounded-xl"
                      >
                        {actionBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 space-y-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-bold text-[#14221B]">
                      Daftar & Pengelolaan Pendaftar (CRUD)
                    </h1>
                    <p className="text-sm text-[#4B5E53]">
                      Tambah, ubah, periksa berkas, verifikasi, tetapkan hasil seleksi, atau ekspor
                      laporan siap cetak.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative w-64">
                      <Search className="w-4 h-4 text-[#4B5E53] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, NIK, atau no. daftar..."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleExportExcel}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#064E3B] bg-white border border-[#B5CEBE] hover:bg-[#E8F2EC] rounded-xl whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                      <span>Eksport Excel</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportLandscapePdf}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#064E3B] bg-white border border-[#B5CEBE] hover:bg-[#E8F2EC] rounded-xl whitespace-nowrap"
                    >
                      <FileText className="w-4 h-4 text-[#047857]" />
                      <span>Unduh PDF Landscape</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowLandscapePrint(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#064E3B] bg-white border border-[#B5CEBE] hover:bg-[#E8F2EC] rounded-xl whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4 text-[#064E3B]" />
                      <span>Cetak Landscape</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowCreateForm(!showCreateForm)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl whitespace-nowrap shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Pendaftar</span>
                    </button>
                  </div>
                </div>

                {/* Filter Tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E4F0E9] rounded-xl">
                  {(
                    [
                      ['ALL', `Semua (${stats.total})`],
                      ['BELUM_LENGKAP', `Belum Lengkap (${stats.belumLengkap})`],
                      ['DIAJUKAN', `Diajukan (${stats.diajukan})`],
                      ['PERLU_PERBAIKAN', `Perbaikan (${stats.perluPerbaikan})`],
                      ['TERVERIFIKASI', `Terverifikasi (${stats.terverifikasi})`],
                      [
                        'SELEKSI',
                        `Hasil Seleksi (${stats.diterima + stats.cadangan + stats.tidakDiterima})`,
                      ],
                    ] as Array<[FilterScope, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilterScope(key)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                        filterScope === key
                          ? 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-sm'
                          : 'text-[#4B5E53] hover:text-[#14221B]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Table */}
                {loading ? (
                  <div className="py-12 text-center text-sm text-[#4B5E53]">
                    Memuat data pendaftar...
                  </div>
                ) : filteredApplicants.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-[#B5CEBE] rounded-xl bg-white/60">
                    <p className="text-base font-medium text-[#14221B]">
                      Belum ada data pendaftar pada kategori ini.
                    </p>
                    <p className="text-sm text-[#4B5E53] mt-1">
                      Gunakan tombol Tambah Pendaftar atau tunggu calon murid mendaftar melalui
                      formulir publik.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto bg-white border border-[#D4E4DA] rounded-xl px-4">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#D4E4DA] text-xs font-semibold text-[#4B5E53]">
                          <th className="py-3 pr-4">No. Daftar</th>
                          <th className="py-3 pr-4">Nama Calon Murid</th>
                          <th className="py-3 pr-4">Asal Sekolah</th>
                          <th className="py-3 pr-4 text-right">Kelengkapan</th>
                          <th className="py-3 pr-4 text-right">Berkas</th>
                          <th className="py-3 pr-4">Status</th>
                          <th className="py-3 text-right">Aksi CRUD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDF7F1] text-sm">
                        {filteredApplicants.map((item) => (
                          <tr key={item.id} className="hover:bg-[#EEF6F1]">
                            <td className="py-3 pr-4 font-mono text-xs font-bold text-[#047857] tabular-nums whitespace-nowrap">
                              {item.registrationNumber}
                            </td>
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-[#14221B]">{item.fullName}</p>
                              <p className="text-xs font-mono tabular-nums text-[#4B5E53]">
                                NIK {item.nik}
                              </p>
                            </td>
                            <td className="py-3 pr-4 text-xs text-[#4B5E53]">
                              {item.previousSchool}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs font-bold tabular-nums text-[#14221B]">
                              {item.completionPercentage}%
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs tabular-nums text-[#4B5E53]">
                              {item.documents.length} file
                            </td>
                            <td className="py-3 pr-4">
                              <StatusIndicator status={item.status} compact />
                            </td>
                            <td className="py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={detailLoading}
                                  onClick={() => openApplicantDetail(item.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#047857] border border-[#B5CEBE] hover:bg-[#064E3B] hover:text-white rounded-lg transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Periksa</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditApplicant(item)}
                                  className="p-1.5 text-[#14221B] border border-[#B5CEBE] hover:bg-[#EDF7F1] rounded-lg"
                                  aria-label={`Edit ${item.fullName}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteApplicant(item)}
                                  className="p-1.5 text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-lg"
                                  aria-label={`Hapus ${item.fullName}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* DETAIL PEMERIKSAAN PENDAFTAR */}
          {tab === 'pendaftar' && selectedDetail && (
            <div className="space-y-6">
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#D4E4DA]">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedDetail(null)}
                      className="p-2 rounded-xl border border-[#B5CEBE] bg-white hover:bg-[#EDF7F1]"
                      aria-label="Kembali ke daftar"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div>
                      <p className="text-xs font-mono font-bold text-[#047857] tabular-nums">
                        {selectedDetail.applicant.registrationNumber} · NIK{' '}
                        {selectedDetail.applicant.nik}
                      </p>
                      <h2 className="text-xl font-bold text-[#14221B]">
                        {selectedDetail.applicant.fullName}
                      </h2>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => startEditApplicant(selectedDetail.applicant)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#B5CEBE] bg-white rounded-xl hover:bg-[#EDF7F1]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Data</span>
                    </button>
                    <StatusIndicator status={selectedDetail.applicant.status} />
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="border border-[#B5CEBE] bg-white rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                      <RotateCcw className="w-4 h-4" />
                      <span>Kembalikan untuk Perbaikan</span>
                    </div>
                    <textarea
                      rows={2}
                      value={returnNote}
                      onChange={(e) => setReturnNote(e.target.value)}
                      placeholder="Tuliskan alasan/catatan perbaikan..."
                      className="w-full px-3 py-2 text-xs border border-[#B5CEBE] rounded-xl"
                    />
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleReturnForRevision}
                      className="w-full py-2 px-3 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-xl transition-colors"
                    >
                      Kembalikan untuk Perbaikan
                    </button>
                  </div>

                  <div className="border border-[#B5CEBE] bg-white rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#047857]">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verifikasi Pendaftaran</span>
                    </div>
                    <textarea
                      rows={2}
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Catatan verifikasi (opsional)..."
                      className="w-full px-3 py-2 text-xs border border-[#B5CEBE] rounded-xl"
                    />
                    <button
                      type="button"
                      disabled={
                        actionBusy ||
                        (selectedDetail.applicant.status !== 'DIAJUKAN' &&
                          selectedDetail.applicant.status !== 'TERVERIFIKASI')
                      }
                      onClick={handleVerifyApplicant}
                      className="w-full py-2 px-3 text-xs font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 disabled:opacity-50 rounded-xl transition-all"
                    >
                      Verifikasi Berkas & Data
                    </button>
                  </div>

                  <div className="border border-[#B5CEBE] bg-white rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#14221B]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Kelola Hasil Seleksi</span>
                    </div>
                    <textarea
                      rows={2}
                      value={decisionNote}
                      onChange={(e) => setDecisionNote(e.target.value)}
                      placeholder="Catatan hasil seleksi (opsional)..."
                      className="w-full px-3 py-2 text-xs border border-[#B5CEBE] rounded-xl"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={
                          actionBusy ||
                          selectedDetail.applicant.status === 'DRAFT' ||
                          selectedDetail.applicant.status === 'PERLU_PERBAIKAN'
                        }
                        onClick={() => handleSelectionDecision('DITERIMA')}
                        className="py-2 px-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 rounded-lg"
                      >
                        Terima
                      </button>
                      <button
                        type="button"
                        disabled={
                          actionBusy ||
                          selectedDetail.applicant.status === 'DRAFT' ||
                          selectedDetail.applicant.status === 'PERLU_PERBAIKAN'
                        }
                        onClick={() => handleSelectionDecision('CADANGAN')}
                        className="py-2 px-2 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 disabled:opacity-40 rounded-lg"
                      >
                        Cadangan
                      </button>
                      <button
                        type="button"
                        disabled={
                          actionBusy ||
                          selectedDetail.applicant.status === 'DRAFT' ||
                          selectedDetail.applicant.status === 'PERLU_PERBAIKAN'
                        }
                        onClick={() => handleSelectionDecision('TIDAK_DITERIMA')}
                        className="py-2 px-2 text-xs font-semibold text-rose-950 bg-rose-100 hover:bg-rose-200 disabled:opacity-40 rounded-lg"
                      >
                        Tolak
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Documents Review */}
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                <h3 className="text-base font-semibold text-[#14221B] mb-4">
                  Pemeriksaan Dokumen Persyaratan
                </h3>
                <div className="divide-y divide-[#D4E4DA]">
                  {DOCUMENT_SLOTS.map((slot) => {
                    const doc = selectedDetail.applicant.documents.find(
                      (d) => d.docType === slot.type
                    );
                    return (
                      <div
                        key={slot.type}
                        className="py-3 flex items-center justify-between gap-4 text-sm"
                      >
                        <div>
                          <span className="font-medium text-[#14221B]">{slot.label}</span>
                          <span className="text-xs text-[#4B5E53] ml-2">
                            ({slot.required ? 'Wajib' : 'Opsional'})
                          </span>
                        </div>
                        {doc ? (
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#047857] border border-[#B5CEBE] bg-white rounded-xl hover:bg-[#064E3B] hover:text-white transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Periksa Berkas ({doc.originalName})</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#4B5E53]">Belum diunggah</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Biodata Detail */}
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 space-y-5 shadow-sm">
                <h3 className="text-base font-semibold text-[#14221B]">
                  Rincian Biodata Lengkap (Bagian A–G)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                  <div className="border border-[#D4E4DA] bg-white rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#047857] mb-2">A. Data Pribadi</p>
                    <p>Nama: {selectedDetail.applicant.biodata.pribadi.namaLengkap}</p>
                    <p>Panggilan: {selectedDetail.applicant.biodata.pribadi.namaPanggilan || '-'}</p>
                    <p>No. KK: {selectedDetail.applicant.biodata.pribadi.noKk || '-'}</p>
                    <p>
                      TTL: {selectedDetail.applicant.birthPlace}, {selectedDetail.applicant.birthDate}
                    </p>
                  </div>

                  <div className="border border-[#D4E4DA] bg-white rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#047857] mb-2">B & C. Orang Tua / Wali</p>
                    <p>
                      Ayah: {selectedDetail.applicant.biodata.ayah.namaLengkap || '-'} ·{' '}
                      {selectedDetail.applicant.biodata.ayah.noHp || '-'}
                    </p>
                    <p>
                      Ibu: {selectedDetail.applicant.biodata.ibu.namaLengkap || '-'} ·{' '}
                      {selectedDetail.applicant.biodata.ibu.noHp || '-'}
                    </p>
                    <p>WhatsApp Pendaftar: {selectedDetail.applicant.whatsapp}</p>
                  </div>

                  <div className="border border-[#D4E4DA] bg-white rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#047857] mb-2">E & F. Alamat & Pendidikan</p>
                    <p>Alamat: {selectedDetail.applicant.address}</p>
                    <p>Sekolah Asal: {selectedDetail.applicant.previousSchool}</p>
                  </div>

                  <div className="border border-[#D4E4DA] bg-white rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#047857] mb-2">
                      G. Kesehatan & Kebutuhan Khusus
                    </p>
                    <p>
                      Gol. Darah: {selectedDetail.applicant.biodata.kesehatan.golonganDarah || '-'} ·
                      TB/BB: {selectedDetail.applicant.biodata.kesehatan.tinggiBadanCm || '-'}cm /{' '}
                      {selectedDetail.applicant.biodata.kesehatan.beratBadanKg || '-'}kg
                    </p>
                    <p>
                      Kebutuhan Khusus:{' '}
                      {selectedDetail.applicant.biodata.kesehatan.kebutuhanKhusus || '-'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Status History */}
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                <h3 className="text-base font-semibold text-[#14221B] mb-4">
                  Riwayat Perbaikan & Verifikasi
                </h3>
                <div className="divide-y divide-[#D4E4DA]">
                  {(selectedDetail.applicant.statusHistory || []).map((h) => (
                    <div
                      key={h.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <StatusIndicator status={h.toStatus} compact />
                          <span className="text-xs text-[#4B5E53]">
                            oleh {h.changedByName} ({h.changedByRole})
                          </span>
                        </div>
                        {h.note && <p className="text-sm text-[#14221B] mt-1">{h.note}</p>}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#4B5E53]">
                        {new Date(h.createdAt).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: KELOLA PENGUMUMAN (CRUD) */}
          {tab === 'pengumuman' && (
            <div className="space-y-6">
              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-bold text-[#14221B]">
                  {editingAnn ? 'Edit Pengumuman' : 'Terbitkan Pengumuman Baru'}
                </h2>
                <form onSubmit={handleSubmitAnnouncement} className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium mb-1">Judul Pengumuman</label>
                      <input
                        type="text"
                        required
                        value={annTitle}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Kategori</label>
                      <select
                        value={annCategory}
                        onChange={(e) => setAnnCategory(e.target.value)}
                        className={inputClass}
                      >
                        <option value="Informasi">Informasi</option>
                        <option value="Jadwal">Jadwal</option>
                        <option value="Persyaratan">Persyaratan</option>
                        <option value="Hasil Seleksi">Hasil Seleksi</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Isi Pengumuman</label>
                    <textarea
                      rows={3}
                      required
                      value={annContent}
                      onChange={(e) => setAnnContent(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={annBusy}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl shadow-sm"
                    >
                      {annBusy
                        ? 'Menyimpan...'
                        : editingAnn
                        ? 'Simpan Perubahan Pengumuman'
                        : 'Terbitkan Pengumuman'}
                    </button>
                    {editingAnn && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAnn(null);
                          setAnnTitle('');
                          setAnnContent('');
                        }}
                        className="px-4 py-2.5 text-sm border border-[#B5CEBE] bg-white rounded-xl"
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 space-y-4 shadow-sm">
                <h3 className="text-base font-semibold text-[#14221B]">Daftar Pengumuman</h3>
                <div className="divide-y divide-[#D4E4DA]">
                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs text-[#4B5E53]">
                          <span className="font-semibold text-[#047857]">{ann.category}</span> ·{' '}
                          {ann.isActive ? 'Aktif Ditampilkan' : 'Disembunyikan'}
                        </p>
                        <h4 className="text-base font-semibold text-[#14221B] mt-1">{ann.title}</h4>
                        <p className="text-sm text-[#4B5E53] mt-1 whitespace-pre-line">
                          {ann.content}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAnn(ann);
                            setAnnTitle(ann.title);
                            setAnnCategory(ann.category);
                            setAnnContent(ann.content);
                          }}
                          className="p-2 border border-[#B5CEBE] bg-white rounded-xl hover:bg-[#EDF7F1]"
                          aria-label="Edit pengumuman"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.toggleAnnouncement(ann.id, !ann.isActive);
                            loadAnnouncements();
                          }}
                          className="px-3 py-1.5 text-xs font-medium border border-[#B5CEBE] bg-white rounded-xl hover:bg-[#EDF7F1]"
                        >
                          {ann.isActive ? 'Sembunyikan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteAnnouncement(ann.id);
                            setConfirmCard({
                              tone: 'info',
                              title: 'Pengumuman Dihapus',
                              description: `Pengumuman "${ann.title}" telah dihapus.`,
                            });
                            loadAnnouncements();
                          }}
                          className="p-2 text-rose-700 border border-rose-200 bg-white rounded-xl hover:bg-rose-50"
                          aria-label="Hapus pengumuman"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: UBAH LOGO & PROFIL MADRASAH */}
          {tab === 'logo' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-[#14221B]">Ubah Logo Madrasah</h2>
                  <p className="text-sm text-[#4B5E53] mt-1">
                    Logo ini otomatis tampil pada beranda PMB, header dasbor, dan kartu bukti
                    pendaftaran.
                  </p>
                </div>

                <div className="flex flex-col items-center justify-center p-6 bg-[#EDF7F1] border border-[#B5CEBE] rounded-2xl gap-4">
                  <SchoolLogo settings={schoolSettings} className="w-36 h-36 rounded-2xl" />
                  <p className="text-xs text-[#4B5E53]">
                    {schoolSettings?.hasCustomLogo
                      ? 'Menggunakan logo kustom unggahan panitia'
                      : 'Menggunakan lambang bawaan madrasah'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl cursor-pointer shadow-sm">
                    <ImagePlus className="w-4 h-4" />
                    <span>{logoUploading ? 'Mengunggah...' : 'Pilih & Unggah Logo (JPG/PNG)'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png"
                      disabled={logoUploading}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handleUploadLogo(f);
                      }}
                    />
                  </label>

                  {schoolSettings?.hasCustomLogo && (
                    <button
                      type="button"
                      disabled={logoUploading}
                      onClick={handleResetLogo}
                      className="px-4 py-2.5 text-sm font-medium border border-[#B5CEBE] bg-white rounded-xl hover:bg-[#EDF7F1]"
                    >
                      Reset Bawaan
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-bold text-[#14221B]">Identitas Madrasah</h2>
                <p className="text-sm text-[#4B5E53] mt-1">
                  Perbarui nama instansi, keterangan program PMB, dan alamat yang tampil di portal
                  publik maupun bukti cetak.
                </p>

                <form onSubmit={handleSaveSchoolSettings} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Nama Madrasah</label>
                    <input
                      type="text"
                      required
                      value={schoolForm.schoolName}
                      onChange={(e) =>
                        setSchoolForm({ ...schoolForm, schoolName: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Subjudul Portal PMB</label>
                    <input
                      type="text"
                      required
                      value={schoolForm.subtitle}
                      onChange={(e) => setSchoolForm({ ...schoolForm, subtitle: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Alamat Lengkap</label>
                    <textarea
                      rows={3}
                      required
                      value={schoolForm.address}
                      onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={logoUploading}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl shadow-sm"
                  >
                    Simpan Identitas Madrasah
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 5: BACKUP & RESTORE DATA */}
          {tab === 'backup' && (
            <div className="space-y-6">
              {pendingRestoreFile && (
                <ConfirmationCard
                  tone="warning"
                  title={`Konfirmasi Pulihkan Database: ${pendingRestoreFile.name}`}
                  description="Memulihkan data akan mengganti seluruh daftar pendaftar, dokumen berkas, pengumuman, log aktivitas, dan pengaturan madrasah sesuai isi file cadangan ini. Akun sesi Panitia Anda saat ini tetap aman terjaga."
                  onClose={() => setPendingRestoreFile(null)}
                >
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <span className="text-xs font-mono text-amber-950">
                      Ukuran: {(pendingRestoreFile.size / 1024).toFixed(1)} KB
                    </span>
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={handleConfirmRestore}
                      className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 disabled:opacity-60 rounded-xl"
                    >
                      {backupBusy ? 'Memulihkan Database...' : 'Ya, Pulihkan Data Sekarang'}
                    </button>
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={() => setPendingRestoreFile(null)}
                      className="px-4 py-2 text-xs font-medium bg-white border border-amber-300 rounded-xl"
                    >
                      Batalkan
                    </button>
                  </div>
                </ConfirmationCard>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Backup Card */}
                <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 shadow-sm flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#047857]">
                      <Download className="w-4 h-4" />
                      <span>Cadangkan Sistem PMB</span>
                    </div>
                    <h2 className="text-xl font-bold text-[#14221B]">Backup Seluruh Data (.json)</h2>
                    <p className="text-sm text-[#4B5E53] leading-relaxed">
                      Mengunduh arsip cadangan lengkap berisi seluruh data calon murid, biodata
                      Bagian A–G, riwayat verifikasi, dokumen berkas persyaratan yang telah diunggah,
                      pengumuman, log aktivitas, serta identitas dan logo madrasah.
                    </p>
                    <div className="bg-[#EDF7F1] border border-[#B5CEBE] rounded-xl p-4 text-xs text-[#4B5E53] space-y-1">
                      <p>
                        Total pendaftar aktif saat ini:{' '}
                        <strong className="font-mono text-[#14221B]">{stats.total} peserta</strong>
                      </p>
                      <p>Format berkas: JSON terstruktur versi resmi PMB_ALMAARIF_BACKUP_V1</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 disabled:opacity-60 rounded-xl shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>{backupBusy ? 'Menyiapkan Backup...' : 'Unduh File Backup (.json)'}</span>
                  </button>
                </div>

                {/* Restore Card */}
                <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 shadow-sm flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-800">
                      <Upload className="w-4 h-4" />
                      <span>Pemulihan Sistem PMB</span>
                    </div>
                    <h2 className="text-xl font-bold text-[#14221B]">Restore Data dari Backup</h2>
                    <p className="text-sm text-[#4B5E53] leading-relaxed">
                      Pilih file cadangan berformat <span className="font-mono">.json</span> yang
                      sebelumnya diunduh dari menu Backup untuk mengembalikan seluruh data pendaftar,
                      berkas dokumen, dan pengaturan madrasah secara utuh.
                    </p>
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 leading-relaxed">
                      Sistem akan menampilkan kartu konfirmasi sebelum memulihkan database, sehingga
                      proses tidak berjalan secara tidak sengaja.
                    </div>
                  </div>

                  <label className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#064E3B] bg-white hover:bg-[#E8F2EC] border-2 border-dashed border-[#8BC4A4] rounded-xl cursor-pointer transition-colors">
                    <Upload className="w-4 h-4 text-[#047857]" />
                    <span>Pilih File Backup (.json) untuk Restore</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      disabled={backupBusy}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) {
                          setConfirmCard(null);
                          setPendingRestoreFile(f);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: LOG AKTIVITAS */}
          {tab === 'log' && (
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 space-y-4 shadow-sm">
              <div>
                <h2 className="text-xl font-bold text-[#14221B]">
                  Catatan Aktivitas Penting Sistem
                </h2>
                <p className="text-sm text-[#4B5E53]">
                  Rekaman audit transaksi pendaftaran, perubahan status, unggah berkas, backup/restore,
                  dan CRUD panitia.
                </p>
              </div>
              <div className="overflow-x-auto bg-white border border-[#D4E4DA] rounded-xl px-4">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#D4E4DA] text-[#4B5E53]">
                      <th className="py-2.5 pr-3">Waktu</th>
                      <th className="py-2.5 pr-3">Pengguna</th>
                      <th className="py-2.5 pr-3">Aksi</th>
                      <th className="py-2.5 pr-3">Target</th>
                      <th className="py-2.5">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF7F1]">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-[#4B5E53] whitespace-nowrap">
                          {new Date(l.createdAt).toLocaleString('id-ID')}
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          {l.username} ({l.role})
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#047857] whitespace-nowrap">
                          {l.action}
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">{l.targetId}</td>
                        <td className="py-2.5 text-[#14221B]">{l.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: KEAMANAN AKUN PANITIA */}
          {tab === 'password' && (
            <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 max-w-xl shadow-sm">
              <h2 className="text-xl font-bold text-[#14221B]">Ubah Kata Sandi Panitia</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Username panitia aktif: <strong className="font-mono text-[#064E3B]">{user.username}</strong>
              </p>

              <form onSubmit={handleChangeAdminPassword} className="mt-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Kata Sandi Saat Ini</label>
                  <input
                    type="password"
                    required
                    value={pwdCurrent}
                    onChange={(e) => setPwdCurrent(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">
                    Kata Sandi Baru (Min. 8 karakter, huruf & angka)
                  </label>
                  <input
                    type="password"
                    required
                    value={pwdNew}
                    onChange={(e) => setPwdNew(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <input
                    type="password"
                    required
                    value={pwdConfirm}
                    onChange={(e) => setPwdConfirm(e.target.value)}
                    className={inputClass}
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
      <footer
        className={`${
          showLandscapePrint ? 'no-print' : ''
        } shrink-0 border-t border-[#0B5A42] bg-[#052E23] py-3.5 px-6 text-center text-xs sm:text-sm text-emerald-100`}
      >
        <span>
          {schoolName} · <strong className="text-white">Developer by Panitia PMB 2027/2028</strong>
        </span>
      </footer>

      {/* PRINT-READY LANDSCAPE REPORT PREVIEW MODAL */}
      {showLandscapePrint && (
        <div className="fixed inset-0 z-50 bg-[#052E23]/85 backdrop-blur-sm overflow-y-auto p-4 md:p-8 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible">
          <style media="print">{`@page { size: A4 landscape; margin: 10mm; }`}</style>

          {/* Top Bar */}
          <div className="no-print max-w-[1120px] mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl px-5 py-3 shadow-md">
            <div>
              <p className="text-sm font-bold text-[#14221B]">
                Pratinjau Laporan Siap Cetak (Format A4 Landscape)
              </p>
              <p className="text-xs text-[#4B5E53]">
                Menampilkan {printRows.length} data calon murid PMB 2027/2028.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportLandscapePdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#064E3B] bg-white border border-[#B5CEBE] hover:bg-[#E8F2EC] rounded-xl"
              >
                <FileText className="w-4 h-4 text-[#047857]" />
                <span>Unduh File PDF</span>
              </button>
              <button
                type="button"
                onClick={handlePrintLandscapePreview}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Landscape</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  document.body.classList.remove('print-landscape');
                  setShowLandscapePrint(false);
                }}
                className="p-2 text-[#4B5E53] hover:text-[#14221B] border border-[#B5CEBE] bg-white rounded-xl"
                aria-label="Tutup pratinjau cetak"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Printable Landscape Sheet */}
          <div className="max-w-[1120px] mx-auto bg-white border border-[#B5CEBE] rounded-2xl p-6 md:p-8 shadow-lg print:max-w-none print:border-0 print:rounded-none print:shadow-none print:p-0">
            {/* Kop Surat */}
            <div className="flex items-center justify-between gap-6 pb-4 border-b-2 border-[#064E3B]">
              <div className="flex items-center gap-4">
                <SchoolLogo settings={schoolSettings} className="w-20 h-20 rounded-xl" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#047857]">
                    Panitia Penerimaan Murid Baru (PMB) 2027/2028
                  </p>
                  <h2 className="text-xl font-bold text-[#14221B]">{schoolName}</h2>
                  <p className="text-xs text-[#4B5E53]">{schoolSubtitle}</p>
                  <p className="text-xs text-[#4B5E53]">{schoolAddress}</p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold text-[#064E3B]">REKAP DATA PENDAFTAR</p>
                <p className="text-xs text-[#4B5E53] mt-0.5">
                  Dicetak: {new Date().toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              </div>
            </div>

            {/* KPI Strip */}
            <div className="mt-4 grid grid-cols-5 gap-3 text-center">
              <div className="border border-[#B5CEBE] bg-[#F6FAF7] rounded-lg py-2 px-3">
                <p className="text-[11px] text-[#4B5E53]">Total Pendaftar</p>
                <p className="text-base font-bold font-mono text-[#064E3B]">{printRows.length}</p>
              </div>
              <div className="border border-[#B5CEBE] bg-[#F6FAF7] rounded-lg py-2 px-3">
                <p className="text-[11px] text-[#4B5E53]">Diajukan</p>
                <p className="text-base font-bold font-mono text-[#047857]">
                  {printRows.filter((r) => r.status === 'DIAJUKAN').length}
                </p>
              </div>
              <div className="border border-[#B5CEBE] bg-[#F6FAF7] rounded-lg py-2 px-3">
                <p className="text-[11px] text-[#4B5E53]">Terverifikasi</p>
                <p className="text-base font-bold font-mono text-emerald-700">
                  {printRows.filter((r) => r.status === 'TERVERIFIKASI').length}
                </p>
              </div>
              <div className="border border-[#B5CEBE] bg-[#F6FAF7] rounded-lg py-2 px-3">
                <p className="text-[11px] text-[#4B5E53]">Diterima</p>
                <p className="text-base font-bold font-mono text-emerald-800">
                  {printRows.filter((r) => r.status === 'DITERIMA').length}
                </p>
              </div>
              <div className="border border-[#B5CEBE] bg-[#F6FAF7] rounded-lg py-2 px-3">
                <p className="text-[11px] text-[#4B5E53]">Pengisian Biodata</p>
                <p className="text-base font-bold font-mono text-[#4B5E53]">
                  {printRows.filter((r) => r.status === 'DRAFT').length}
                </p>
              </div>
            </div>

            {/* Landscape Table */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#064E3B] text-white">
                    <th className="py-2 px-2 border border-[#064E3B] text-center">No</th>
                    <th className="py-2 px-2 border border-[#064E3B]">No. Daftar</th>
                    <th className="py-2 px-2 border border-[#064E3B]">NIK</th>
                    <th className="py-2 px-2 border border-[#064E3B]">Nama Calon Murid</th>
                    <th className="py-2 px-2 border border-[#064E3B]">Tempat, Tgl Lahir</th>
                    <th className="py-2 px-2 border border-[#064E3B] text-center">JK</th>
                    <th className="py-2 px-2 border border-[#064E3B]">Asal TK/RA/PAUD</th>
                    <th className="py-2 px-2 border border-[#064E3B]">WhatsApp</th>
                    <th className="py-2 px-2 border border-[#064E3B] text-center">Biodata</th>
                    <th className="py-2 px-2 border border-[#064E3B]">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {printRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-6 text-center text-[#4B5E53] border border-[#B5CEBE]">
                        Belum ada data pendaftar untuk dicetak.
                      </td>
                    </tr>
                  ) : (
                    printRows.map((item, idx) => (
                      <tr key={item.id} className={idx % 2 === 1 ? 'bg-[#EDF7F1]' : 'bg-white'}>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] text-center font-mono">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] font-mono font-semibold text-[#064E3B] whitespace-nowrap">
                          {item.registrationNumber}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] font-mono whitespace-nowrap">
                          {item.nik}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] font-medium text-[#14221B]">
                          {item.fullName}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE]">
                          {item.birthPlace}, {item.birthDate}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] text-center">
                          {item.biodata.pribadi.jenisKelamin || '-'}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE]">
                          {item.previousSchool}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] font-mono whitespace-nowrap">
                          {item.whatsapp}
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] text-center font-mono">
                          {item.completionPercentage}%
                        </td>
                        <td className="py-1.5 px-2 border border-[#B5CEBE] font-semibold">
                          {STATUS_META[item.status].label}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Signature & Footnote */}
            <div className="mt-6 pt-4 border-t border-[#B5CEBE] flex items-end justify-between text-xs text-[#4B5E53]">
              <span>
                {schoolName} · <strong className="text-[#14221B]">Developer by Panitia PMB 2027/2028</strong>
              </span>
              <div className="text-center pr-6">
                <p>
                  Toyomarto,{' '}
                  {new Date().toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
                <p className="font-semibold text-[#14221B] mt-0.5">Ketua Panitia PMB 2027/2028</p>
                <div className="h-12" />
                <p className="border-t border-[#64748B] px-6 pt-1">( ________________________ )</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

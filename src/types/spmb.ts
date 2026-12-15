export type UserRole = 'PESERTA' | 'PANITIA';

export type ApplicationStatus =
  | 'DRAFT'
  | 'DIAJUKAN'
  | 'PERLU_PERBAIKAN'
  | 'TERVERIFIKASI'
  | 'DITERIMA'
  | 'CADANGAN'
  | 'TIDAK_DITERIMA';

export type DocumentType =
  | 'AKTA_KELAHIRAN'
  | 'KARTU_KELUARGA'
  | 'PAS_FOTO'
  | 'KTP_ORTU'
  | 'IJAZAH_TK'
  | 'KIP_PKH';

export interface DocumentSlotMeta {
  type: DocumentType;
  label: string;
  description: string;
  required: boolean;
  acceptedFormats: string;
}

export const DOCUMENT_SLOTS: DocumentSlotMeta[] = [
  {
    type: 'AKTA_KELAHIRAN',
    label: 'Akta Kelahiran Calon Murid',
    description: 'Scan atau foto jelas akta kelahiran asli (PDF/JPG/PNG, maks. 5 MB).',
    required: true,
    acceptedFormats: '.pdf,.jpg,.jpeg,.png',
  },
  {
    type: 'KARTU_KELUARGA',
    label: 'Kartu Keluarga (KK)',
    description: 'Scan atau foto Kartu Keluarga terbaru yang memuat NIK calon murid.',
    required: true,
    acceptedFormats: '.pdf,.jpg,.jpeg,.png',
  },
  {
    type: 'PAS_FOTO',
    label: 'Pas Foto Calon Murid (3x4)',
    description: 'Foto formal latar belakang merah atau biru, berpakaian rapi.',
    required: true,
    acceptedFormats: '.jpg,.jpeg,.png',
  },
  {
    type: 'KTP_ORTU',
    label: 'KTP Orang Tua / Wali',
    description: 'Scan atau foto KTP Ayah/Ibu atau Wali yang bertanggung jawab.',
    required: true,
    acceptedFormats: '.pdf,.jpg,.jpeg,.png',
  },
  {
    type: 'IJAZAH_TK',
    label: 'Surat Keterangan / Ijazah TK/RA/PAUD',
    description: 'Surat keterangan aktif atau ijazah dari sekolah asal (opsional / dapat menyusul).',
    required: false,
    acceptedFormats: '.pdf,.jpg,.jpeg,.png',
  },
  {
    type: 'KIP_PKH',
    label: 'Kartu KIP / PKH / KKS',
    description: 'Khusus pendaftar yang memiliki kartu bantuan pendidikan/sosial (opsional).',
    required: false,
    acceptedFormats: '.pdf,.jpg,.jpeg,.png',
  },
];

export interface BiodataPribadi {
  namaLengkap: string;
  namaPanggilan: string;
  nik: string;
  noKk: string;
  jenisKelamin: 'L' | 'P' | '';
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  kewarganegaraan: string;
  anakKe: string;
  jumlahSaudara: string;
  bahasaSehariHari: string;
  hobi: string;
  citaCita: string;
}

export interface BiodataOrangTua {
  namaLengkap: string;
  nik: string;
  tempatLahir: string;
  tanggalLahir: string;
  statusHidup: 'Hidup' | 'Meninggal' | '';
  pendidikanTerakhir: string;
  pekerjaan: string;
  penghasilanBulanan: string;
  noHp: string;
}

export interface BiodataWali {
  adaWali: boolean;
  hubunganWali: string;
  namaLengkap: string;
  nik: string;
  pendidikanTerakhir: string;
  pekerjaan: string;
  noHp: string;
  alamat: string;
}

export interface BiodataAlamat {
  alamatJalan: string;
  rtRw: string;
  desaKelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  kodePos: string;
  jarakKeMadrasah: string;
  modaTransportasi: string;
  tinggalBersama: 'Orang Tua' | 'Wali' | 'Lainnya' | '';
}

export interface BiodataPendidikan {
  asalSekolah: string;
  statusSekolahAsal: 'Negeri' | 'Swasta' | '';
  alamatSekolahAsal: string;
  npsnNsmAsal: string;
  tahunLulus: string;
  nomorIjazahTk: string;
  pernahPaudTk: 'Ya' | 'Tidak' | '';
}

export interface BiodataKesehatan {
  golonganDarah: 'A' | 'B' | 'AB' | 'O' | 'Belum Diketahui' | '';
  tinggiBadanCm: string;
  beratBadanKg: string;
  riwayatPenyakit: string;
  alergi: string;
  kebutuhanKhusus: string;
  catatanPendampingan: string;
  imunisasiDasar: 'Lengkap' | 'Sebagian' | 'Belum' | '';
}

export interface CompleteBiodata {
  pribadi: BiodataPribadi;
  ayah: BiodataOrangTua;
  ibu: BiodataOrangTua;
  wali: BiodataWali;
  alamat: BiodataAlamat;
  pendidikan: BiodataPendidikan;
  kesehatan: BiodataKesehatan;
}

export interface UploadedDocument {
  id: number;
  applicantId: number;
  docType: DocumentType;
  originalName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
}

export interface StatusHistoryItem {
  id: number;
  applicantId: number;
  fromStatus: string | null;
  toStatus: ApplicationStatus;
  note: string | null;
  changedByName: string;
  changedByRole: UserRole;
  createdAt: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  category: string;
  isActive: boolean;
  createdByName: string;
  createdAt: string;
}

export interface ActivityLogItem {
  id: number;
  username: string;
  role: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: string;
  createdAt: string;
}

export interface SchoolSettings {
  schoolName: string;
  subtitle: string;
  address: string;
  hasCustomLogo: boolean;
  logoVersion: number;
  customLogoDataUrl?: string | null;
}

export interface ApplicantRecord {
  id: number;
  registrationNumber: string;
  nik: string;
  fullName: string;
  birthPlace: string;
  birthDate: string;
  address: string;
  previousSchool: string;
  whatsapp: string;
  status: ApplicationStatus;
  isLocked: boolean;
  completionPercentage: number;
  declarationAccepted: boolean;
  revisionNote: string | null;
  committeeNote: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  biodata: CompleteBiodata;
  documents: UploadedDocument[];
  statusHistory?: StatusHistoryItem[];
  accessPassword?: string | null;
}

export interface UserAccountItem {
  id: number;
  username: string;
  role: UserRole;
  fullName: string;
  mustChangePassword: boolean;
  applicantId: number | null;
  registrationNumber: string | null;
  accessPassword: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  fullName: string;
  mustChangePassword: boolean;
  applicantId: number | null;
}

export interface SectionChecklistItem {
  key: string;
  code: string;
  label: string;
  completed: boolean;
  filledCount: number;
  totalCount: number;
}

export function createEmptyBiodata(seed?: {
  fullName?: string;
  nik?: string;
  birthPlace?: string;
  birthDate?: string;
  address?: string;
  previousSchool?: string;
  whatsapp?: string;
}): CompleteBiodata {
  return {
    pribadi: {
      namaLengkap: seed?.fullName || '',
      namaPanggilan: '',
      nik: seed?.nik || '',
      noKk: '',
      jenisKelamin: '',
      tempatLahir: seed?.birthPlace || '',
      tanggalLahir: seed?.birthDate || '',
      agama: 'Islam',
      kewarganegaraan: 'WNI',
      anakKe: '',
      jumlahSaudara: '',
      bahasaSehariHari: 'Bahasa Indonesia / Jawa',
      hobi: '',
      citaCita: '',
    },
    ayah: {
      namaLengkap: '',
      nik: '',
      tempatLahir: '',
      tanggalLahir: '',
      statusHidup: 'Hidup',
      pendidikanTerakhir: '',
      pekerjaan: '',
      penghasilanBulanan: '',
      noHp: seed?.whatsapp || '',
    },
    ibu: {
      namaLengkap: '',
      nik: '',
      tempatLahir: '',
      tanggalLahir: '',
      statusHidup: 'Hidup',
      pendidikanTerakhir: '',
      pekerjaan: '',
      penghasilanBulanan: '',
      noHp: '',
    },
    wali: {
      adaWali: false,
      hubunganWali: '',
      namaLengkap: '',
      nik: '',
      pendidikanTerakhir: '',
      pekerjaan: '',
      noHp: '',
      alamat: '',
    },
    alamat: {
      alamatJalan: seed?.address || '',
      rtRw: '',
      desaKelurahan: 'Toyomarto',
      kecamatan: 'Singosari',
      kabupatenKota: 'Kabupaten Malang',
      provinsi: 'Jawa Timur',
      kodePos: '65153',
      jarakKeMadrasah: '',
      modaTransportasi: '',
      tinggalBersama: 'Orang Tua',
    },
    pendidikan: {
      asalSekolah: seed?.previousSchool || '',
      statusSekolahAsal: '',
      alamatSekolahAsal: '',
      npsnNsmAsal: '',
      tahunLulus: '2027',
      nomorIjazahTk: '',
      pernahPaudTk: 'Ya',
    },
    kesehatan: {
      golonganDarah: '',
      tinggiBadanCm: '',
      beratBadanKg: '',
      riwayatPenyakit: 'Tidak ada',
      alergi: 'Tidak ada',
      kebutuhanKhusus: 'Tidak Ada',
      catatanPendampingan: '',
      imunisasiDasar: '',
    },
  };
}

function hasText(val: unknown): boolean {
  return typeof val === 'string' && val.trim().length > 0;
}

export function evaluateChecklist(
  biodata: CompleteBiodata,
  documents: UploadedDocument[]
): {
  sections: SectionChecklistItem[];
  requiredDocsUploaded: number;
  requiredDocsTotal: number;
  completionPercentage: number;
  canFinalize: boolean;
  missingSummary: string[];
} {
  const pribadiFields = [
    biodata.pribadi.namaLengkap,
    biodata.pribadi.namaPanggilan,
    biodata.pribadi.nik,
    biodata.pribadi.noKk,
    biodata.pribadi.jenisKelamin,
    biodata.pribadi.tempatLahir,
    biodata.pribadi.tanggalLahir,
    biodata.pribadi.agama,
    biodata.pribadi.anakKe,
    biodata.pribadi.jumlahSaudara,
  ];
  const pribadiFilled = pribadiFields.filter(hasText).length;

  const ayahFields =
    biodata.ayah.statusHidup === 'Meninggal'
      ? [biodata.ayah.namaLengkap, biodata.ayah.statusHidup]
      : [
          biodata.ayah.namaLengkap,
          biodata.ayah.nik,
          biodata.ayah.pendidikanTerakhir,
          biodata.ayah.pekerjaan,
          biodata.ayah.noHp,
        ];
  const ayahFilled = ayahFields.filter(hasText).length;

  const ibuFields =
    biodata.ibu.statusHidup === 'Meninggal'
      ? [biodata.ibu.namaLengkap, biodata.ibu.statusHidup]
      : [
          biodata.ibu.namaLengkap,
          biodata.ibu.nik,
          biodata.ibu.pendidikanTerakhir,
          biodata.ibu.pekerjaan,
          biodata.ibu.noHp,
        ];
  const ibuFilled = ibuFields.filter(hasText).length;

  const waliRequired = biodata.wali.adaWali || biodata.alamat.tinggalBersama === 'Wali';
  const waliFields = waliRequired
    ? [
        biodata.wali.hubunganWali,
        biodata.wali.namaLengkap,
        biodata.wali.pekerjaan,
        biodata.wali.noHp,
        biodata.wali.alamat,
      ]
    : ['ok'];
  const waliFilled = waliRequired ? waliFields.filter(hasText).length : 1;

  const alamatFields = [
    biodata.alamat.alamatJalan,
    biodata.alamat.rtRw,
    biodata.alamat.desaKelurahan,
    biodata.alamat.kecamatan,
    biodata.alamat.kabupatenKota,
    biodata.alamat.provinsi,
    biodata.alamat.jarakKeMadrasah,
    biodata.alamat.modaTransportasi,
    biodata.alamat.tinggalBersama,
  ];
  const alamatFilled = alamatFields.filter(hasText).length;

  const pendidikanFields = [
    biodata.pendidikan.asalSekolah,
    biodata.pendidikan.statusSekolahAsal,
    biodata.pendidikan.alamatSekolahAsal,
    biodata.pendidikan.tahunLulus,
    biodata.pendidikan.pernahPaudTk,
  ];
  const pendidikanFilled = pendidikanFields.filter(hasText).length;

  const kesehatanFields = [
    biodata.kesehatan.golonganDarah,
    biodata.kesehatan.tinggiBadanCm,
    biodata.kesehatan.beratBadanKg,
    biodata.kesehatan.kebutuhanKhusus,
    biodata.kesehatan.imunisasiDasar,
  ];
  const kesehatanFilled = kesehatanFields.filter(hasText).length;

  const requiredSlots = DOCUMENT_SLOTS.filter((s) => s.required);
  const uploadedTypes = new Set(documents.map((d) => d.docType));
  const requiredDocsUploaded = requiredSlots.filter((s) => uploadedTypes.has(s.type)).length;

  const sections: SectionChecklistItem[] = [
    {
      key: 'pribadi',
      code: 'A',
      label: 'Data Pribadi Calon Murid',
      completed: pribadiFilled === pribadiFields.length,
      filledCount: pribadiFilled,
      totalCount: pribadiFields.length,
    },
    {
      key: 'ayah',
      code: 'B',
      label: 'Data Ayah',
      completed: ayahFilled === ayahFields.length,
      filledCount: ayahFilled,
      totalCount: ayahFields.length,
    },
    {
      key: 'ibu',
      code: 'C',
      label: 'Data Ibu',
      completed: ibuFilled === ibuFields.length,
      filledCount: ibuFilled,
      totalCount: ibuFields.length,
    },
    {
      key: 'wali',
      code: 'D',
      label: waliRequired ? 'Data Wali' : 'Data Wali (Opsional)',
      completed: waliFilled === waliFields.length,
      filledCount: waliFilled,
      totalCount: waliFields.length,
    },
    {
      key: 'alamat',
      code: 'E',
      label: 'Data Alamat',
      completed: alamatFilled === alamatFields.length,
      filledCount: alamatFilled,
      totalCount: alamatFields.length,
    },
    {
      key: 'pendidikan',
      code: 'F',
      label: 'Data Pendidikan',
      completed: pendidikanFilled === pendidikanFields.length,
      filledCount: pendidikanFilled,
      totalCount: pendidikanFields.length,
    },
    {
      key: 'kesehatan',
      code: 'G',
      label: 'Kesehatan & Kebutuhan Khusus',
      completed: kesehatanFilled === kesehatanFields.length,
      filledCount: kesehatanFilled,
      totalCount: kesehatanFields.length,
    },
    {
      key: 'dokumen',
      code: 'H',
      label: 'Dokumen Persyaratan Wajib',
      completed: requiredDocsUploaded === requiredSlots.length,
      filledCount: requiredDocsUploaded,
      totalCount: requiredSlots.length,
    },
  ];

  const totalItems = sections.reduce((acc, s) => acc + s.totalCount, 0);
  const totalFilled = sections.reduce((acc, s) => acc + s.filledCount, 0);
  const completionPercentage = totalItems > 0 ? Math.round((totalFilled / totalItems) * 100) : 0;

  const missingSummary = sections
    .filter((s) => !s.completed)
    .map((s) => `${s.code}. ${s.label} (${s.filledCount}/${s.totalCount})`);

  return {
    sections,
    requiredDocsUploaded,
    requiredDocsTotal: requiredSlots.length,
    completionPercentage,
    canFinalize: missingSummary.length === 0,
    missingSummary,
  };
}

export const STATUS_META: Record<
  ApplicationStatus,
  { label: string; tone: 'neutral' | 'amber' | 'emerald' | 'crimson' | 'blue'; description: string }
> = {
  DRAFT: {
    label: 'Pengisian Biodata',
    tone: 'neutral',
    description: 'Peserta sedang melengkapi biodata dan dokumen persyaratan.',
  },
  DIAJUKAN: {
    label: 'Diajukan',
    tone: 'blue',
    description: 'Formulir telah difinalisasi dan dikunci. Menunggu pemeriksaan panitia.',
  },
  PERLU_PERBAIKAN: {
    label: 'Perlu Perbaikan',
    tone: 'amber',
    description: 'Panitia mengembalikan formulir untuk diperbaiki sesuai catatan.',
  },
  TERVERIFIKASI: {
    label: 'Terverifikasi',
    tone: 'emerald',
    description: 'Berkas dan biodata telah diperiksa dan dinyatakan lengkap oleh panitia.',
  },
  DITERIMA: {
    label: 'Diterima',
    tone: 'emerald',
    description: 'Selamat! Calon murid dinyatakan diterima di MI Almaarif 06 Toyomarto.',
  },
  CADANGAN: {
    label: 'Cadangan',
    tone: 'amber',
    description: 'Calon murid berada pada daftar cadangan seleksi PMB 2027/2028.',
  },
  TIDAK_DITERIMA: {
    label: 'Belum Diterima',
    tone: 'crimson',
    description: 'Mohon maaf, calon murid belum memenuhi kuota penerimaan tahun ini.',
  },
};

import {
  createEmptyBiodata,
  DOCUMENT_SLOTS,
  evaluateChecklist,
  type ActivityLogItem,
  type AnnouncementItem,
  type ApplicantRecord,
  type AuthUser,
  type CompleteBiodata,
  type DocumentType,
  type SchoolSettings,
  type UploadedDocument,
  type UserAccountItem,
} from '../types/spmb';

const STORAGE_KEY = 'pmb_almaarif06_client_db_v1';
const SESSION_KEY = 'pmb_almaarif06_client_session_v1';

interface StoredUser {
  id: number;
  username: string;
  password: string;
  role: 'PESERTA' | 'PANITIA';
  fullName: string;
  mustChangePassword: boolean;
  applicantId: number | null;
  createdAt: string;
  updatedAt: string;
}

interface StoredDocFile extends UploadedDocument {
  dataUrl: string;
}

interface ClientDatabaseState {
  nextApplicantId: number;
  nextUserId: number;
  nextDocId: number;
  nextHistoryId: number;
  nextAnnouncementId: number;
  nextLogId: number;
  schoolSettings: SchoolSettings;
  users: StoredUser[];
  applicants: ApplicantRecord[];
  documents: StoredDocFile[];
  announcements: AnnouncementItem[];
  logs: ActivityLogItem[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function generateSecurePassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%*!';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = chars.length; i < length; i++) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function createInitialState(): ClientDatabaseState {
  const ts = nowIso();
  return {
    nextApplicantId: 1,
    nextUserId: 2,
    nextDocId: 1,
    nextHistoryId: 1,
    nextAnnouncementId: 3,
    nextLogId: 1,
    schoolSettings: {
      schoolName: 'MI Almaarif 06 Toyomarto',
      subtitle: 'Sistem Penerimaan Murid Baru (PMB) Tahun Pelajaran 2027/2028',
      address: 'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153',
      hasCustomLogo: false,
      logoVersion: 1,
      customLogoDataUrl: null,
    },
    users: [
      {
        id: 1,
        username: 'admin',
        password: String.fromCharCode(97, 100, 109, 105, 110, 49, 50, 51),
        role: 'PANITIA',
        fullName: 'Administrator Panitia PMB',
        mustChangePassword: false,
        applicantId: null,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    applicants: [],
    documents: [],
    announcements: [
      {
        id: 1,
        title: 'Jadwal Penerimaan Murid Baru Gelombang I Tahun 2027/2028',
        content:
          'Pendaftaran awal dibuka secara daring melalui portal PMB MI Almaarif 06 Toyomarto. Setelah mendapatkan nomor pendaftaran dan kata sandi sementara, wali murid dimohon segera masuk ke dasbor peserta untuk mengganti kata sandi dan melengkapi biodata serta mengunggah berkas persyaratan sebelum batas akhir verifikasi.',
        category: 'Jadwal',
        isActive: true,
        createdByName: 'Panitia PMB 2027/2028',
        createdAt: ts,
      },
      {
        id: 2,
        title: 'Kelengkapan Dokumen Persyaratan Wajib',
        content:
          'Pastikan hasil pindai atau foto Akta Kelahiran, Kartu Keluarga (KK), Pas Foto 3x4 berlatar belakang polos, dan KTP Orang Tua/Wali terlihat jelas dan tidak terpotong. Berkas berformat PDF, JPG, atau PNG maksimal 5 MB per dokumen.',
        category: 'Persyaratan',
        isActive: true,
        createdByName: 'Panitia PMB 2027/2028',
        createdAt: ts,
      },
    ],
    logs: [],
  };
}

function loadState(): ClientDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const init = createInitialState();
      saveState(init);
      return init;
    }
    const parsed = JSON.parse(raw) as ClientDatabaseState;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.applicants)) {
      const init = createInitialState();
      saveState(init);
      return init;
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

function saveState(state: ClientDatabaseState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    throw new Error('Penyimpanan lokal browser penuh. Hapus sebagian file atau lakukan backup.');
  }
}

function appendLog(
  state: ClientDatabaseState,
  params: { username: string; role: string; action: string; targetType: string; targetId: string | number; detail: string }
): void {
  state.logs.unshift({
    id: state.nextLogId++,
    username: params.username,
    role: params.role,
    action: params.action,
    targetType: params.targetType,
    targetId: String(params.targetId),
    detail: params.detail,
    createdAt: nowIso(),
  });
  if (state.logs.length > 250) state.logs.length = 250;
}

function getSessionUser(state: ClientDatabaseState): StoredUser {
  const userIdRaw = sessionStorage.getItem(SESSION_KEY);
  const userId = userIdRaw ? Number(userIdRaw) : 0;
  const found = state.users.find((u) => u.id === userId);
  if (!found) {
    throw new Error('Sesi Anda telah berakhir. Silakan login kembali.');
  }
  return found;
}

function requireRoleUser(state: ClientDatabaseState, role: 'PESERTA' | 'PANITIA'): StoredUser {
  const user = getSessionUser(state);
  if (user.role !== role) {
    throw new Error('Anda tidak memiliki hak akses untuk fitur ini.');
  }
  return user;
}

function toAuthUser(u: StoredUser): AuthUser {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    fullName: u.fullName,
    mustChangePassword: u.mustChangePassword,
    applicantId: u.applicantId,
  };
}

function hydrateApplicant(
  state: ClientDatabaseState,
  app: ApplicantRecord,
  includeAccessPassword = false
): ApplicantRecord {
  const docs: UploadedDocument[] = state.documents
    .filter((d) => d.applicantId === app.id)
    .map(({ dataUrl: _dataUrl, ...meta }) => meta);
  const userRow = includeAccessPassword
    ? state.users.find((u) => u.applicantId === app.id)
    : undefined;
  return {
    ...app,
    documents: docs,
    statusHistory: app.statusHistory || [],
    ...(includeAccessPassword ? { accessPassword: userRow?.password ?? null } : {}),
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas file.'));
    reader.readAsDataURL(file);
  });
}

export const clientStore = {
  getSchoolSettings(): SchoolSettings {
    return loadState().schoolSettings;
  },

  getAnnouncements(): AnnouncementItem[] {
    return loadState().announcements.filter((a) => a.isActive);
  },

  registerStageOne(payload: {
    fullName: string;
    birthPlace: string;
    birthDate: string;
    nik: string;
    address: string;
    previousSchool: string;
    whatsapp: string;
  }) {
    const state = loadState();
    const nik = payload.nik.replace(/\D/g, '');
    if (!/^\d{16}$/.test(nik)) {
      throw new Error('NIK harus terdiri dari tepat 16 digit angka.');
    }
    if (state.applicants.some((a) => a.nik === nik)) {
      throw new Error(
        'NIK calon murid sudah terdaftar pada sistem PMB. Gunakan akun yang telah diterbitkan atau hubungi panitia.'
      );
    }

    const seq = state.nextApplicantId;
    const registrationNumber = `PMB-2027-${String(seq).padStart(4, '0')}`;
    const plainPassword = generateSecurePassword(10);
    const ts = nowIso();
    const initialBiodata = createEmptyBiodata({
      fullName: payload.fullName.trim(),
      nik,
      birthPlace: payload.birthPlace.trim(),
      birthDate: payload.birthDate.trim(),
      address: payload.address.trim(),
      previousSchool: payload.previousSchool.trim(),
      whatsapp: payload.whatsapp.trim(),
    });
    const checklist = evaluateChecklist(initialBiodata, []);
    const applicantId = state.nextApplicantId++;

    const newApp: ApplicantRecord = {
      id: applicantId,
      registrationNumber,
      nik,
      fullName: payload.fullName.trim(),
      birthPlace: payload.birthPlace.trim(),
      birthDate: payload.birthDate.trim(),
      address: payload.address.trim(),
      previousSchool: payload.previousSchool.trim(),
      whatsapp: payload.whatsapp.trim(),
      status: 'DRAFT',
      isLocked: false,
      completionPercentage: checklist.completionPercentage,
      declarationAccepted: false,
      revisionNote: null,
      committeeNote: null,
      submittedAt: null,
      verifiedAt: null,
      decidedAt: null,
      createdAt: ts,
      updatedAt: ts,
      biodata: initialBiodata,
      documents: [],
      statusHistory: [
        {
          id: state.nextHistoryId++,
          applicantId,
          fromStatus: null,
          toStatus: 'DRAFT',
          note: 'Pendaftaran awal berhasil dibuat. Akun peserta otomatis diterbitkan.',
          changedByName: payload.fullName.trim(),
          changedByRole: 'PESERTA',
          createdAt: ts,
        },
      ],
    };

    state.applicants.unshift(newApp);
    state.users.push({
      id: state.nextUserId++,
      username: registrationNumber,
      password: plainPassword,
      role: 'PESERTA',
      fullName: payload.fullName.trim(),
      mustChangePassword: true,
      applicantId,
      createdAt: ts,
      updatedAt: ts,
    });

    appendLog(state, {
      username: registrationNumber,
      role: 'PESERTA',
      action: 'PENDAFTARAN_AWAL',
      targetType: 'APPLICANT',
      targetId: registrationNumber,
      detail: `Pendaftaran awal atas nama ${payload.fullName.trim()} berhasil disimpan.`,
    });

    saveState(state);
    return {
      registrationNumber,
      username: registrationNumber,
      password: plainPassword,
      fullName: payload.fullName.trim(),
      mustChangePassword: true,
    };
  },

  getPanitiaStatus() {
    const state = loadState();
    return {
      envPasscodeConfigured: false,
      panitiaExists: state.users.some((u) => u.role === 'PANITIA'),
    };
  },

  setupPanitia(payload: { username: string; fullName: string; password: string }) {
    const state = loadState();
    const username = payload.username.trim().toLowerCase();
    const ts = nowIso();
    const newUser: StoredUser = {
      id: state.nextUserId++,
      username,
      password: payload.password,
      role: 'PANITIA',
      fullName: payload.fullName.trim(),
      mustChangePassword: false,
      applicantId: null,
      createdAt: ts,
      updatedAt: ts,
    };
    state.users.push(newUser);
    saveState(state);
    sessionStorage.setItem(SESSION_KEY, String(newUser.id));
    return {
      token: `local_${newUser.id}`,
      csrfToken: 'local_csrf',
      user: toAuthUser(newUser),
    };
  },

  login(payload: { username: string; password: string; portalType: 'PESERTA' | 'PANITIA' }) {
    const state = loadState();
    const normalized =
      payload.portalType === 'PESERTA'
        ? payload.username.trim().toUpperCase()
        : payload.username.trim().toLowerCase();
    const user = state.users.find((u) => u.username.toLowerCase() === normalized.toLowerCase());
    if (!user || user.password !== payload.password) {
      throw new Error('Username atau kata sandi tidak sesuai.');
    }
    if (payload.portalType === 'PANITIA' && user.role !== 'PANITIA') {
      throw new Error('Akun ini bukan akun Panitia PMB.');
    }
    if (payload.portalType === 'PESERTA' && user.role !== 'PESERTA') {
      throw new Error('Silakan masuk melalui tab Masuk Panitia.');
    }
    sessionStorage.setItem(SESSION_KEY, String(user.id));
    appendLog(state, {
      username: user.username,
      role: user.role,
      action: 'LOGIN',
      targetType: 'SESSION',
      targetId: user.id,
      detail: `${user.role === 'PANITIA' ? 'Panitia' : 'Peserta'} masuk ke sistem.`,
    });
    saveState(state);
    return {
      token: `local_${user.id}`,
      csrfToken: 'local_csrf',
      user: toAuthUser(user),
    };
  },

  getMe() {
    const state = loadState();
    const userIdRaw = sessionStorage.getItem(SESSION_KEY);
    if (!userIdRaw) return { authenticated: false as const };
    const user = state.users.find((u) => u.id === Number(userIdRaw));
    if (!user) return { authenticated: false as const };
    return {
      authenticated: true as const,
      token: `local_${user.id}`,
      csrfToken: 'local_csrf',
      user: toAuthUser(user),
    };
  },

  logout() {
    sessionStorage.removeItem(SESSION_KEY);
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    const state = loadState();
    const user = getSessionUser(state);
    if (user.password !== payload.currentPassword) {
      throw new Error('Kata sandi saat ini tidak sesuai.');
    }
    if (payload.newPassword !== payload.confirmPassword) {
      throw new Error('Konfirmasi kata sandi baru tidak cocok.');
    }
    if (
      payload.newPassword.length < 8 ||
      !/[A-Za-z]/.test(payload.newPassword) ||
      !/\d/.test(payload.newPassword)
    ) {
      throw new Error('Kata sandi baru minimal 8 karakter dan wajib mengandung huruf serta angka.');
    }
    if (payload.newPassword === payload.currentPassword) {
      throw new Error('Kata sandi baru harus berbeda dari kata sandi sebelumnya.');
    }
    user.password = payload.newPassword;
    user.mustChangePassword = false;
    user.updatedAt = nowIso();
    saveState(state);
    return { ok: true, mustChangePassword: false };
  },

  getPesertaDashboard() {
    const state = loadState();
    const user = requireRoleUser(state, 'PESERTA');
    const app = state.applicants.find((a) => a.id === user.applicantId);
    if (!app) throw new Error('Data pendaftaran tidak ditemukan.');
    const hydrated = hydrateApplicant(state, app, false);
    return {
      applicant: hydrated,
      checklist: evaluateChecklist(hydrated.biodata, hydrated.documents),
      announcements: state.announcements.filter((a) => a.isActive),
    };
  },

  saveBiodataDraft(biodata: CompleteBiodata) {
    const state = loadState();
    const user = requireRoleUser(state, 'PESERTA');
    const app = state.applicants.find((a) => a.id === user.applicantId);
    if (!app) throw new Error('Data pendaftaran tidak ditemukan.');
    if (app.isLocked) {
      throw new Error('Formulir sudah dikunci setelah finalisasi.');
    }
    app.biodata = { ...biodata, pribadi: { ...biodata.pribadi, nik: app.nik } };
    app.fullName = app.biodata.pribadi.namaLengkap || app.fullName;
    app.birthPlace = app.biodata.pribadi.tempatLahir || app.birthPlace;
    app.birthDate = app.biodata.pribadi.tanggalLahir || app.birthDate;
    app.address = app.biodata.alamat.alamatJalan || app.address;
    app.previousSchool = app.biodata.pendidikan.asalSekolah || app.previousSchool;
    app.whatsapp = app.biodata.ayah.noHp || app.biodata.ibu.noHp || app.whatsapp;
    user.fullName = app.fullName;

    const hydrated = hydrateApplicant(state, app, false);
    const checklist = evaluateChecklist(hydrated.biodata, hydrated.documents);
    app.completionPercentage = checklist.completionPercentage;
    app.updatedAt = nowIso();
    saveState(state);
    return { applicant: { ...hydrated, completionPercentage: checklist.completionPercentage }, checklist };
  },

  async uploadDocument(docType: DocumentType, file: File) {
    const state = loadState();
    const user = requireRoleUser(state, 'PESERTA');
    const app = state.applicants.find((a) => a.id === user.applicantId);
    if (!app) throw new Error('Data pendaftaran tidak ditemukan.');
    if (app.isLocked) throw new Error('Berkas dikunci setelah finalisasi.');
    const slot = DOCUMENT_SLOTS.find((s) => s.type === docType);
    if (!slot) throw new Error('Jenis dokumen tidak dikenali.');
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Ukuran berkas melebihi batas maksimal 5 MB.');
    }

    const dataUrl = await fileToDataUrl(file);
    state.documents = state.documents.filter(
      (d) => !(d.applicantId === app.id && d.docType === docType)
    );
    state.documents.push({
      id: state.nextDocId++,
      applicantId: app.id,
      docType,
      originalName: file.name,
      mimeType: file.type || 'application/octet-stream',
      fileSize: file.size,
      uploadedAt: nowIso(),
      dataUrl,
    });
    const hydrated = hydrateApplicant(state, app, false);
    const checklist = evaluateChecklist(hydrated.biodata, hydrated.documents);
    app.completionPercentage = checklist.completionPercentage;
    app.updatedAt = nowIso();
    saveState(state);
    return { applicant: { ...hydrated, completionPercentage: checklist.completionPercentage }, checklist };
  },

  deleteDocument(docType: DocumentType) {
    const state = loadState();
    const user = requireRoleUser(state, 'PESERTA');
    const app = state.applicants.find((a) => a.id === user.applicantId);
    if (!app) throw new Error('Data pendaftaran tidak ditemukan.');
    if (app.isLocked) throw new Error('Dokumen dikunci setelah finalisasi.');

    state.documents = state.documents.filter(
      (d) => !(d.applicantId === app.id && d.docType === docType)
    );
    const hydrated = hydrateApplicant(state, app, false);
    const checklist = evaluateChecklist(hydrated.biodata, hydrated.documents);
    app.completionPercentage = checklist.completionPercentage;
    app.updatedAt = nowIso();
    saveState(state);
    return { applicant: { ...hydrated, completionPercentage: checklist.completionPercentage }, checklist };
  },

  finalizeRegistration(declarationAccepted: boolean) {
    const state = loadState();
    const user = requireRoleUser(state, 'PESERTA');
    const app = state.applicants.find((a) => a.id === user.applicantId);
    if (!app) throw new Error('Data pendaftaran tidak ditemukan.');
    if (!declarationAccepted) {
      throw new Error('Anda wajib mencentang pernyataan kebenaran data sebelum melakukan finalisasi.');
    }
    const hydrated = hydrateApplicant(state, app, false);
    const checklist = evaluateChecklist(hydrated.biodata, hydrated.documents);
    if (!checklist.canFinalize) {
      const err = new Error('Biodata dan dokumen wajib belum lengkap 100%.') as Error & {
        missingSummary?: string[];
      };
      err.missingSummary = checklist.missingSummary;
      throw err;
    }
    const prev = app.status;
    const ts = nowIso();
    app.status = 'DIAJUKAN';
    app.isLocked = true;
    app.declarationAccepted = true;
    app.completionPercentage = checklist.completionPercentage;
    app.submittedAt = ts;
    app.updatedAt = ts;
    app.statusHistory = [
      {
        id: state.nextHistoryId++,
        applicantId: app.id,
        fromStatus: prev,
        toStatus: 'DIAJUKAN',
        note: 'Peserta menyatakan kebenaran data dan mengirim formulir final.',
        changedByName: app.fullName,
        changedByRole: 'PESERTA',
        createdAt: ts,
      },
      ...(app.statusHistory || []),
    ];
    saveState(state);
    return { applicant: hydrateApplicant(state, app, false), checklist };
  },

  fetchDocumentBlobUrl(docId: number) {
    const state = loadState();
    getSessionUser(state);
    const doc = state.documents.find((d) => d.id === docId);
    if (!doc) throw new Error('Berkas tidak ditemukan.');
    return { url: doc.dataUrl, mimeType: doc.mimeType };
  },

  getPanitiaApplicants() {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const applicants = state.applicants.map((a) => hydrateApplicant(state, a, true));
    return {
      applicants,
      stats: {
        total: applicants.length,
        belumLengkap: applicants.filter((a) => a.completionPercentage < 100 && a.status === 'DRAFT')
          .length,
        diajukan: applicants.filter((a) => a.status === 'DIAJUKAN').length,
        perluPerbaikan: applicants.filter((a) => a.status === 'PERLU_PERBAIKAN').length,
        terverifikasi: applicants.filter((a) => a.status === 'TERVERIFIKASI').length,
        diterima: applicants.filter((a) => a.status === 'DITERIMA').length,
        cadangan: applicants.filter((a) => a.status === 'CADANGAN').length,
        tidakDiterima: applicants.filter((a) => a.status === 'TIDAK_DITERIMA').length,
      },
    };
  },

  createPanitiaApplicant(payload: {
    fullName: string;
    birthPlace: string;
    birthDate: string;
    nik: string;
    address: string;
    previousSchool: string;
    whatsapp: string;
  }) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const res = this.registerStageOne(payload);
    return {
      applicantId: loadState().applicants[0].id,
      registrationNumber: res.registrationNumber,
      username: res.username,
      password: res.password,
      fullName: res.fullName,
    };
  },

  updatePanitiaApplicant(
    id: number,
    payload: {
      fullName: string;
      birthPlace: string;
      birthDate: string;
      nik: string;
      address: string;
      previousSchool: string;
      whatsapp: string;
      biodata?: CompleteBiodata;
    }
  ) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const app = state.applicants.find((a) => a.id === id);
    if (!app) throw new Error('Data pendaftar tidak ditemukan.');
    app.fullName = payload.fullName.trim();
    app.birthPlace = payload.birthPlace.trim();
    app.birthDate = payload.birthDate.trim();
    app.nik = payload.nik.replace(/\D/g, '').slice(0, 16);
    app.address = payload.address.trim();
    app.previousSchool = payload.previousSchool.trim();
    app.whatsapp = payload.whatsapp.trim();
    if (payload.biodata) app.biodata = payload.biodata;
    app.updatedAt = nowIso();
    const u = state.users.find((x) => x.applicantId === id);
    if (u) u.fullName = app.fullName;
    const hydrated = hydrateApplicant(state, app, true);
    const checklist = evaluateChecklist(hydrated.biodata, hydrated.documents);
    app.completionPercentage = checklist.completionPercentage;
    saveState(state);
    return { applicant: hydrateApplicant(state, app, true), checklist };
  },

  deletePanitiaApplicant(id: number) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    state.applicants = state.applicants.filter((a) => a.id !== id);
    state.users = state.users.filter((u) => u.applicantId !== id);
    state.documents = state.documents.filter((d) => d.applicantId !== id);
    saveState(state);
  },

  getPanitiaApplicantDetail(id: number) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const app = state.applicants.find((a) => a.id === id);
    if (!app) throw new Error('Data pendaftar tidak ditemukan.');
    const hydrated = hydrateApplicant(state, app, true);
    return {
      applicant: hydrated,
      checklist: evaluateChecklist(hydrated.biodata, hydrated.documents),
    };
  },

  returnForRevision(id: number, note: string) {
    const state = loadState();
    const admin = requireRoleUser(state, 'PANITIA');
    const app = state.applicants.find((a) => a.id === id);
    if (!app) throw new Error('Data pendaftar tidak ditemukan.');
    const prev = app.status;
    const ts = nowIso();
    app.status = 'PERLU_PERBAIKAN';
    app.isLocked = false;
    app.revisionNote = note;
    app.updatedAt = ts;
    app.statusHistory = [
      {
        id: state.nextHistoryId++,
        applicantId: app.id,
        fromStatus: prev,
        toStatus: 'PERLU_PERBAIKAN',
        note,
        changedByName: admin.fullName,
        changedByRole: 'PANITIA',
        createdAt: ts,
      },
      ...(app.statusHistory || []),
    ];
    saveState(state);
    const hydrated = hydrateApplicant(state, app, true);
    return { applicant: hydrated, checklist: evaluateChecklist(hydrated.biodata, hydrated.documents) };
  },

  verifyApplicant(id: number, note: string) {
    const state = loadState();
    const admin = requireRoleUser(state, 'PANITIA');
    const app = state.applicants.find((a) => a.id === id);
    if (!app) throw new Error('Data pendaftar tidak ditemukan.');
    const prev = app.status;
    const ts = nowIso();
    app.status = 'TERVERIFIKASI';
    app.isLocked = true;
    app.committeeNote = note || 'Biodata dan berkas persyaratan telah diverifikasi panitia.';
    app.verifiedAt = ts;
    app.updatedAt = ts;
    app.statusHistory = [
      {
        id: state.nextHistoryId++,
        applicantId: app.id,
        fromStatus: prev,
        toStatus: 'TERVERIFIKASI',
        note: app.committeeNote,
        changedByName: admin.fullName,
        changedByRole: 'PANITIA',
        createdAt: ts,
      },
      ...(app.statusHistory || []),
    ];
    saveState(state);
    const hydrated = hydrateApplicant(state, app, true);
    return { applicant: hydrated, checklist: evaluateChecklist(hydrated.biodata, hydrated.documents) };
  },

  setSelectionDecision(
    id: number,
    decision: 'DITERIMA' | 'CADANGAN' | 'TIDAK_DITERIMA',
    note: string
  ) {
    const state = loadState();
    const admin = requireRoleUser(state, 'PANITIA');
    const app = state.applicants.find((a) => a.id === id);
    if (!app) throw new Error('Data pendaftar tidak ditemukan.');
    const prev = app.status;
    const ts = nowIso();
    app.status = decision;
    app.isLocked = true;
    app.committeeNote = note || `Hasil seleksi ditetapkan menjadi ${decision}.`;
    app.decidedAt = ts;
    app.updatedAt = ts;
    app.statusHistory = [
      {
        id: state.nextHistoryId++,
        applicantId: app.id,
        fromStatus: prev,
        toStatus: decision,
        note: app.committeeNote,
        changedByName: admin.fullName,
        changedByRole: 'PANITIA',
        createdAt: ts,
      },
      ...(app.statusHistory || []),
    ];
    saveState(state);
    const hydrated = hydrateApplicant(state, app, true);
    return { applicant: hydrated, checklist: evaluateChecklist(hydrated.biodata, hydrated.documents) };
  },

  getPanitiaAnnouncements() {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    return state.announcements;
  },

  createAnnouncement(payload: { title: string; content: string; category: string }) {
    const state = loadState();
    const admin = requireRoleUser(state, 'PANITIA');
    state.announcements.unshift({
      id: state.nextAnnouncementId++,
      title: payload.title.trim(),
      content: payload.content.trim(),
      category: payload.category || 'Informasi',
      isActive: true,
      createdByName: admin.fullName,
      createdAt: nowIso(),
    });
    saveState(state);
  },

  updateAnnouncement(
    id: number,
    payload: { title: string; content: string; category: string; isActive: boolean }
  ) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const ann = state.announcements.find((a) => a.id === id);
    if (ann) {
      ann.title = payload.title.trim();
      ann.content = payload.content.trim();
      ann.category = payload.category;
      ann.isActive = payload.isActive;
      saveState(state);
    }
  },

  toggleAnnouncement(id: number, isActive: boolean) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const ann = state.announcements.find((a) => a.id === id);
    if (ann) {
      ann.isActive = isActive;
      saveState(state);
    }
  },

  deleteAnnouncement(id: number) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    state.announcements = state.announcements.filter((a) => a.id !== id);
    saveState(state);
  },

  updateSchoolSettings(payload: { schoolName: string; subtitle: string; address: string }) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    state.schoolSettings = {
      ...state.schoolSettings,
      schoolName: payload.schoolName.trim(),
      subtitle: payload.subtitle.trim(),
      address: payload.address.trim(),
    };
    saveState(state);
    return state.schoolSettings;
  },

  async uploadSchoolLogo(file: File) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const dataUrl = await fileToDataUrl(file);
    state.schoolSettings = {
      ...state.schoolSettings,
      hasCustomLogo: true,
      logoVersion: state.schoolSettings.logoVersion + 1,
      customLogoDataUrl: dataUrl,
    };
    saveState(state);
    return state.schoolSettings;
  },

  resetSchoolLogo() {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    state.schoolSettings = {
      ...state.schoolSettings,
      hasCustomLogo: false,
      logoVersion: state.schoolSettings.logoVersion + 1,
      customLogoDataUrl: null,
    };
    saveState(state);
    return state.schoolSettings;
  },

  getPanitiaLogs() {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    return state.logs;
  },

  downloadBackup() {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const json = JSON.stringify({ format: 'PMB_ALMAARIF_CLIENT_BACKUP_V1', exportedAt: nowIso(), state }, null, 2);
    return {
      blob: new Blob([json], { type: 'application/json' }),
      filename: `Backup_PMB_2027_2028_${nowIso().slice(0, 10)}.json`,
    };
  },

  async restoreBackup(file: File) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const text = await file.text();
    const parsed = JSON.parse(text) as { state?: ClientDatabaseState };
    if (!parsed?.state || !Array.isArray(parsed.state.applicants)) {
      throw new Error('Format file backup tidak dikenali.');
    }
    saveState(parsed.state);
    return {
      ok: true,
      settings: parsed.state.schoolSettings,
      summary: {
        applicants: parsed.state.applicants.length,
        documents: parsed.state.documents?.length || 0,
        announcements: parsed.state.announcements?.length || 0,
      },
    };
  },

  getPanitiaUsers(): UserAccountItem[] {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    return state.users.map((u) => {
      const app = u.applicantId ? state.applicants.find((a) => a.id === u.applicantId) : null;
      return {
        id: u.id,
        username: u.username,
        role: u.role,
        fullName: u.fullName,
        mustChangePassword: u.mustChangePassword,
        applicantId: u.applicantId,
        registrationNumber: app?.registrationNumber ?? null,
        accessPassword: u.password,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      };
    });
  },

  createPanitiaUser(payload: {
    role: 'PANITIA' | 'PESERTA';
    fullName: string;
    username?: string;
    password?: string;
    birthPlace?: string;
    birthDate?: string;
    nik?: string;
    address?: string;
    previousSchool?: string;
    whatsapp?: string;
  }): UserAccountItem {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const ts = nowIso();
    if (payload.role === 'PANITIA') {
      const username = (payload.username || '').trim().toLowerCase();
      if (!/^[a-z0-9._-]{4,30}$/.test(username)) {
        throw new Error('Username panitia harus 4–30 karakter huruf kecil, angka, titik, atau garis bawah.');
      }
      if (!payload.password || payload.password.length < 6) {
        throw new Error('Kata sandi pengguna minimal 6 karakter.');
      }
      if (state.users.some((u) => u.username.toLowerCase() === username)) {
        throw new Error('Username sudah terdaftar.');
      }
      const user: StoredUser = {
        id: state.nextUserId++,
        username,
        password: payload.password,
        role: 'PANITIA',
        fullName: payload.fullName.trim(),
        mustChangePassword: false,
        applicantId: null,
        createdAt: ts,
        updatedAt: ts,
      };
      state.users.push(user);
      saveState(state);
      return {
        id: user.id,
        username: user.username,
        role: user.role,
        fullName: user.fullName,
        mustChangePassword: user.mustChangePassword,
        applicantId: null,
        registrationNumber: null,
        accessPassword: user.password,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };
    }

    const res = this.registerStageOne({
      fullName: payload.fullName,
      birthPlace: payload.birthPlace || '',
      birthDate: payload.birthDate || '',
      nik: payload.nik || '',
      address: payload.address || '',
      previousSchool: payload.previousSchool || '',
      whatsapp: payload.whatsapp || '',
    });
    const refreshed = loadState();
    const createdUser = refreshed.users.find((u) => u.username === res.username)!;
    if (payload.password && payload.password.trim().length >= 6) {
      createdUser.password = payload.password.trim();
      createdUser.mustChangePassword = false;
      saveState(refreshed);
    }
    return {
      id: createdUser.id,
      username: createdUser.username,
      role: createdUser.role,
      fullName: createdUser.fullName,
      mustChangePassword: createdUser.mustChangePassword,
      applicantId: createdUser.applicantId,
      registrationNumber: res.registrationNumber,
      accessPassword: createdUser.password,
      createdAt: createdUser.createdAt,
      updatedAt: createdUser.updatedAt,
    };
  },

  resetUserPassword(userId: number, newPassword?: string) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new Error('Akun pengguna tidak ditemukan.');
    if (newPassword && newPassword.length < 6) {
      throw new Error('Kata sandi baru minimal 6 karakter.');
    }
    const nextPwd = newPassword || generateSecurePassword(10);
    user.password = nextPwd;
    user.updatedAt = nowIso();
    saveState(state);
    return { ok: true, username: user.username, accessPassword: nextPwd };
  },

  deletePanitiaUser(userId: number) {
    const state = loadState();
    const current = requireRoleUser(state, 'PANITIA');
    if (userId === current.id) {
      throw new Error('Tidak dapat menghapus akun yang sedang digunakan login.');
    }
    state.users = state.users.filter((u) => u.id !== userId);
    saveState(state);
  },

  importFromCloud(payload: {
    schoolSettings?: Partial<SchoolSettings> | null;
    announcements?: Array<Record<string, unknown>>;
    applicants?: Array<Record<string, unknown>>;
  }) {
    const state = loadState();
    requireRoleUser(state, 'PANITIA');
    if (payload.schoolSettings?.schoolName) {
      state.schoolSettings = {
        ...state.schoolSettings,
        schoolName: payload.schoolSettings.schoolName,
        subtitle: payload.schoolSettings.subtitle || state.schoolSettings.subtitle,
        address: payload.schoolSettings.address || state.schoolSettings.address,
      };
    }
    let importedApplicants = 0;
    for (const raw of payload.applicants || []) {
      const regNum = String(raw.registrationNumber || '');
      const nik = String(raw.nik || '').replace(/\D/g, '');
      const fullName = String(raw.fullName || '');
      if (!regNum || !/^\d{16}$/.test(nik) || !fullName) continue;
      const existing = state.applicants.find((a) => a.registrationNumber === regNum);
      if (existing) {
        existing.fullName = fullName;
        existing.status = (raw.status as ApplicantRecord['status']) || existing.status;
        existing.completionPercentage = Number(raw.completionPercentage ?? existing.completionPercentage);
      } else {
        const appId = state.nextApplicantId++;
        state.applicants.unshift({
          id: appId,
          registrationNumber: regNum,
          nik,
          fullName,
          birthPlace: String(raw.birthPlace || ''),
          birthDate: String(raw.birthDate || ''),
          address: String(raw.address || ''),
          previousSchool: String(raw.previousSchool || ''),
          whatsapp: String(raw.whatsapp || ''),
          status: (raw.status as ApplicantRecord['status']) || 'DRAFT',
          isLocked: Boolean(raw.isLocked),
          completionPercentage: Number(raw.completionPercentage || 0),
          declarationAccepted: Boolean(raw.declarationAccepted),
          revisionNote: raw.revisionNote ? String(raw.revisionNote) : null,
          committeeNote: raw.committeeNote ? String(raw.committeeNote) : null,
          submittedAt: raw.submittedAt ? String(raw.submittedAt) : null,
          verifiedAt: raw.verifiedAt ? String(raw.verifiedAt) : null,
          decidedAt: raw.decidedAt ? String(raw.decidedAt) : null,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          biodata: (raw.biodata as CompleteBiodata) || createEmptyBiodata({ fullName, nik }),
          documents: [],
          statusHistory: [],
        });
      }
      importedApplicants += 1;
    }

    let importedAnnouncements = 0;
    for (const rawAnn of payload.announcements || []) {
      const title = String(rawAnn.title || '').trim();
      const content = String(rawAnn.content || '').trim();
      if (!title || !content) continue;
      const existingAnn = state.announcements.find(
        (a) => a.title.toLowerCase() === title.toLowerCase()
      );
      if (existingAnn) {
        existingAnn.content = content;
        existingAnn.category = String(rawAnn.category || existingAnn.category || 'Informasi');
        existingAnn.isActive =
          rawAnn.isActive !== undefined ? Boolean(rawAnn.isActive) : existingAnn.isActive;
      } else {
        state.announcements.unshift({
          id: state.nextAnnouncementId++,
          title,
          content,
          category: String(rawAnn.category || 'Informasi'),
          isActive: rawAnn.isActive !== undefined ? Boolean(rawAnn.isActive) : true,
          createdByName: String(rawAnn.createdByName || 'Panitia PMB'),
          createdAt: String(rawAnn.createdAt || nowIso()),
        });
      }
      importedAnnouncements += 1;
    }

    saveState(state);
    return {
      ok: true,
      settings: state.schoolSettings,
      summary: {
        applicants: importedApplicants,
        announcements: importedAnnouncements,
      },
    };
  },
};

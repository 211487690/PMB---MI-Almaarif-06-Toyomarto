import type {
  ActivityLogItem,
  AnnouncementItem,
  ApplicantRecord,
  AuthUser,
  CompleteBiodata,
  DocumentType,
  SchoolSettings,
  SectionChecklistItem,
  UserAccountItem,
} from '../types/spmb';

// In-memory session credentials (never stored in localStorage/sessionStorage)
let memoryToken: string | null = null;
let memoryCsrfToken: string | null = null;
let publicCsrfToken: string | null = null;

export function setAuthMemory(token: string | null, csrfToken: string | null): void {
  memoryToken = token;
  memoryCsrfToken = csrfToken;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export async function ensurePublicCsrf(forceRefresh = false): Promise<string> {
  if (publicCsrfToken && !forceRefresh) return publicCsrfToken;
  const res = await fetch('/api/csrf-token', {
    credentials: 'include',
    cache: 'no-store',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
  if (!res.ok || !payload?.csrfToken) {
    throw new Error(payload?.error || `Gagal menyiapkan token keamanan (${res.status}).`);
  }
  publicCsrfToken = String(payload.csrfToken);
  return publicCsrfToken;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  usePublicCsrf = false,
  retryOnPublicCsrf403 = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    if (usePublicCsrf) {
      const token = await ensurePublicCsrf();
      headers.set('X-CSRF-Token', token);
    } else if (memoryCsrfToken) {
      headers.set('X-CSRF-Token', memoryCsrfToken);
    }
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (res.status === 403 && usePublicCsrf && retryOnPublicCsrf403) {
    publicCsrfToken = null;
    await ensurePublicCsrf(true);
    return apiFetch<T>(path, options, usePublicCsrf, false);
  }

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    if (res.status === 403 && usePublicCsrf) {
      publicCsrfToken = null;
    }
    const err = new Error(payload?.error || `Terjadi kesalahan (${res.status}).`) as Error & {
      code?: string;
      missingSummary?: string[];
      status?: number;
    };
    err.code = payload?.code;
    err.missingSummary = payload?.missingSummary;
    err.status = res.status;
    throw err;
  }

  return payload as T;
}

export interface ChecklistEvaluation {
  sections: SectionChecklistItem[];
  requiredDocsUploaded: number;
  requiredDocsTotal: number;
  completionPercentage: number;
  canFinalize: boolean;
  missingSummary: string[];
}

export interface RegistrationSuccessPayload {
  registrationNumber: string;
  username: string;
  password: string;
  fullName: string;
  mustChangePassword: boolean;
}

export const api = {
  async getSchoolSettings(): Promise<SchoolSettings> {
    const data = await apiFetch<{ settings: SchoolSettings }>('/api/settings');
    return data.settings;
  },

  async getAnnouncements(): Promise<AnnouncementItem[]> {
    const data = await apiFetch<{ announcements: AnnouncementItem[] }>('/api/announcements');
    return data.announcements;
  },

  async registerStageOne(payload: {
    fullName: string;
    birthPlace: string;
    birthDate: string;
    nik: string;
    address: string;
    previousSchool: string;
    whatsapp: string;
  }): Promise<RegistrationSuccessPayload> {
    return apiFetch<RegistrationSuccessPayload>(
      '/api/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
  },

  async getPanitiaStatus(): Promise<{ envPasscodeConfigured: boolean; panitiaExists: boolean }> {
    return apiFetch('/api/auth/panitia-status');
  },

  async setupPanitia(payload: {
    username: string;
    fullName: string;
    password: string;
  }): Promise<{ token: string; csrfToken: string; user: AuthUser }> {
    const data = await apiFetch<{ token: string; csrfToken: string; user: AuthUser }>(
      '/api/auth/setup-panitia',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
    setAuthMemory(data.token, data.csrfToken);
    return data;
  },

  async login(payload: {
    username: string;
    password: string;
    portalType: 'PESERTA' | 'PANITIA';
  }): Promise<{ token: string; csrfToken: string; user: AuthUser }> {
    const data = await apiFetch<{ token: string; csrfToken: string; user: AuthUser }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
    setAuthMemory(data.token, data.csrfToken);
    return data;
  },

  async getMe(): Promise<{
    authenticated: boolean;
    token?: string;
    csrfToken?: string;
    user?: AuthUser;
  }> {
    const data = await apiFetch<{
      authenticated: boolean;
      token?: string;
      csrfToken?: string;
      user?: AuthUser;
    }>('/api/auth/me');
    if (data.authenticated && data.token && data.csrfToken) {
      setAuthMemory(data.token, data.csrfToken);
    }
    return data;
  },

  async logout(): Promise<void> {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthMemory(null, null);
    }
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ ok: boolean; mustChangePassword: boolean }> {
    return apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getPesertaDashboard(): Promise<{
    applicant: ApplicantRecord;
    checklist: ChecklistEvaluation;
    announcements: AnnouncementItem[];
  }> {
    return apiFetch('/api/peserta/me');
  },

  async saveBiodataDraft(biodata: CompleteBiodata): Promise<{
    applicant: ApplicantRecord;
    checklist: ChecklistEvaluation;
  }> {
    return apiFetch('/api/peserta/biodata', {
      method: 'PUT',
      body: JSON.stringify({ biodata }),
    });
  },

  async uploadDocument(
    docType: DocumentType,
    file: File
  ): Promise<{ applicant: ApplicantRecord; checklist: ChecklistEvaluation }> {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch(`/api/peserta/documents/${docType}`, {
      method: 'POST',
      body: formData,
    });
  },

  async deleteDocument(
    docType: DocumentType
  ): Promise<{ applicant: ApplicantRecord; checklist: ChecklistEvaluation }> {
    return apiFetch(`/api/peserta/documents/${docType}`, {
      method: 'DELETE',
    });
  },

  async finalizeRegistration(declarationAccepted: boolean): Promise<{
    applicant: ApplicantRecord;
    checklist: ChecklistEvaluation;
  }> {
    return apiFetch('/api/peserta/finalize', {
      method: 'POST',
      body: JSON.stringify({ declarationAccepted }),
    });
  },

  async fetchDocumentBlobUrl(docId: number): Promise<{ url: string; mimeType: string }> {
    const headers = new Headers();
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (memoryToken) {
      headers.set('Authorization', `Bearer ${memoryToken}`);
    }
    const res = await fetch(`/api/documents/${docId}/file`, {
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      throw new Error('Gagal membuka berkas dokumen.');
    }
    const blob = await res.blob();
    return { url: URL.createObjectURL(blob), mimeType: blob.type };
  },

  // Panitia endpoints
  async getPanitiaApplicants(): Promise<{
    applicants: ApplicantRecord[];
    stats: {
      total: number;
      belumLengkap: number;
      diajukan: number;
      perluPerbaikan: number;
      terverifikasi: number;
      diterima: number;
      cadangan: number;
      tidakDiterima: number;
    };
  }> {
    return apiFetch('/api/panitia/applicants');
  },

  async createPanitiaApplicant(payload: {
    fullName: string;
    birthPlace: string;
    birthDate: string;
    nik: string;
    address: string;
    previousSchool: string;
    whatsapp: string;
  }): Promise<{
    applicantId: number;
    registrationNumber: string;
    username: string;
    password: string;
    fullName: string;
  }> {
    return apiFetch('/api/panitia/applicants', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updatePanitiaApplicant(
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
  ): Promise<{ applicant: ApplicantRecord; checklist: ChecklistEvaluation }> {
    return apiFetch(`/api/panitia/applicants/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deletePanitiaApplicant(id: number): Promise<void> {
    await apiFetch(`/api/panitia/applicants/${id}`, { method: 'DELETE' });
  },

  async getPanitiaApplicantDetail(id: number): Promise<{
    applicant: ApplicantRecord;
    checklist: ChecklistEvaluation;
  }> {
    return apiFetch(`/api/panitia/applicants/${id}`);
  },

  async returnForRevision(
    id: number,
    note: string
  ): Promise<{ applicant: ApplicantRecord; checklist: ChecklistEvaluation }> {
    return apiFetch(`/api/panitia/applicants/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  async verifyApplicant(
    id: number,
    note: string
  ): Promise<{ applicant: ApplicantRecord; checklist: ChecklistEvaluation }> {
    return apiFetch(`/api/panitia/applicants/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  async setSelectionDecision(
    id: number,
    decision: 'DITERIMA' | 'CADANGAN' | 'TIDAK_DITERIMA',
    note: string
  ): Promise<{ applicant: ApplicantRecord; checklist: ChecklistEvaluation }> {
    return apiFetch(`/api/panitia/applicants/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    });
  },

  async getPanitiaAnnouncements(): Promise<AnnouncementItem[]> {
    const data = await apiFetch<{ announcements: AnnouncementItem[] }>(
      '/api/panitia/announcements'
    );
    return data.announcements;
  },

  async createAnnouncement(payload: {
    title: string;
    content: string;
    category: string;
  }): Promise<void> {
    await apiFetch('/api/panitia/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAnnouncement(
    id: number,
    payload: {
      title: string;
      content: string;
      category: string;
      isActive: boolean;
    }
  ): Promise<void> {
    await apiFetch(`/api/panitia/announcements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async toggleAnnouncement(id: number, isActive: boolean): Promise<void> {
    await apiFetch(`/api/panitia/announcements/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  },

  async deleteAnnouncement(id: number): Promise<void> {
    await apiFetch(`/api/panitia/announcements/${id}`, {
      method: 'DELETE',
    });
  },

  async updateSchoolSettings(payload: {
    schoolName: string;
    subtitle: string;
    address: string;
  }): Promise<SchoolSettings> {
    const data = await apiFetch<{ settings: SchoolSettings }>('/api/panitia/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.settings;
  },

  async uploadSchoolLogo(file: File): Promise<SchoolSettings> {
    const formData = new FormData();
    formData.append('logo', file);
    const data = await apiFetch<{ settings: SchoolSettings }>('/api/panitia/settings/logo', {
      method: 'POST',
      body: formData,
    });
    return data.settings;
  },

  async resetSchoolLogo(): Promise<SchoolSettings> {
    const data = await apiFetch<{ settings: SchoolSettings }>('/api/panitia/settings/logo', {
      method: 'DELETE',
    });
    return data.settings;
  },

  async getPanitiaLogs(): Promise<ActivityLogItem[]> {
    const data = await apiFetch<{ logs: ActivityLogItem[] }>('/api/panitia/logs');
    return data.logs;
  },

  async downloadBackup(): Promise<{ blob: Blob; filename: string }> {
    const headers = new Headers();
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (memoryToken) {
      headers.set('Authorization', `Bearer ${memoryToken}`);
    }
    const res = await fetch('/api/panitia/backup', {
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      throw new Error(payload?.error || 'Gagal mengunduh file backup.');
    }
    const disp = res.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    const filename =
      match?.[1] || `Backup_PMB_2027_2028_${new Date().toISOString().slice(0, 10)}.json`;
    const blob = await res.blob();
    return { blob, filename };
  },

  async restoreBackup(file: File): Promise<{
    ok: boolean;
    settings: SchoolSettings;
    summary: { applicants: number; documents: number; announcements: number };
  }> {
    const formData = new FormData();
    formData.append('backup', file);
    return apiFetch('/api/panitia/restore', {
      method: 'POST',
      body: formData,
    });
  },

  async getPanitiaUsers(): Promise<UserAccountItem[]> {
    const data = await apiFetch<{ users: UserAccountItem[] }>('/api/panitia/users');
    return data.users;
  },

  async createPanitiaUser(payload: {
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
  }): Promise<UserAccountItem> {
    const data = await apiFetch<{ user: UserAccountItem }>('/api/panitia/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.user;
  },

  async resetUserPassword(
    userId: number,
    newPassword?: string
  ): Promise<{ ok: boolean; username: string; accessPassword: string }> {
    return apiFetch(`/api/panitia/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify(newPassword ? { newPassword } : {}),
    });
  },

  async deletePanitiaUser(userId: number): Promise<void> {
    await apiFetch(`/api/panitia/users/${userId}`, { method: 'DELETE' });
  },

  async importFromCloud(payload: {
    schoolSettings?: Partial<SchoolSettings> | null;
    announcements?: Array<Record<string, unknown>>;
    applicants?: Array<Record<string, unknown>>;
  }): Promise<{
    ok: boolean;
    settings: SchoolSettings;
    summary: { applicants: number; announcements: number };
  }> {
    return apiFetch('/api/panitia/import-cloud', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};


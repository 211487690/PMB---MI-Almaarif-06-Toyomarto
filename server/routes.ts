import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { BRANDING_DIR, db, logActivity, UPLOAD_DIR } from './db.ts';
import {
  clearSessionCookie,
  createSession,
  decryptAccessSecret,
  encryptAccessSecret,
  extractSessionToken,
  generateSecurePassword,
  hashPassword,
  issuePublicCsrfToken,
  requireAuth,
  requirePasswordChanged,
  requirePublicCsrf,
  requireRole,
  safeMagicBytesCheck,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from './security.ts';
import {
  createEmptyBiodata,
  DOCUMENT_SLOTS,
  evaluateChecklist,
  type ApplicantRecord,
  type ApplicationStatus,
  type CompleteBiodata,
  type DocumentType,
  type SchoolSettings,
  type StatusHistoryItem,
  type UploadedDocument,
} from '../src/types/spmb.ts';

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_RESTORE_BYTES = 30 * 1024 * 1024;

const VALID_STATUSES = new Set<string>([
  'DRAFT',
  'DIAJUKAN',
  'PERLU_PERBAIKAN',
  'TERVERIFIKASI',
  'DITERIMA',
  'CADANGAN',
  'TIDAK_DITERIMA',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

const restoreUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESTORE_BYTES },
});

function cleanString(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizePhone(value: string): string {
  return value.replace(/[^\d+]/g, '');
}

function getApplicantDocuments(applicantId: number): UploadedDocument[] {
  const rows = db
    .prepare(
      `SELECT id, applicant_id, doc_type, original_name, mime_type, file_size, uploaded_at
       FROM documents WHERE applicant_id = ? ORDER BY id ASC`
    )
    .all(applicantId) as Array<{
    id: number;
    applicant_id: number;
    doc_type: DocumentType;
    original_name: string;
    mime_type: string;
    file_size: number;
    uploaded_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    applicantId: r.applicant_id,
    docType: r.doc_type,
    originalName: r.original_name,
    mimeType: r.mime_type,
    fileSize: r.file_size,
    uploadedAt: r.uploaded_at,
  }));
}

function getApplicantHistory(applicantId: number): StatusHistoryItem[] {
  const rows = db
    .prepare(
      `SELECT id, applicant_id, from_status, to_status, note, changed_by_name, changed_by_role, created_at
       FROM status_history WHERE applicant_id = ? ORDER BY id DESC`
    )
    .all(applicantId) as Array<{
    id: number;
    applicant_id: number;
    from_status: string | null;
    to_status: ApplicationStatus;
    note: string | null;
    changed_by_name: string;
    changed_by_role: 'PESERTA' | 'PANITIA';
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    applicantId: r.applicant_id,
    fromStatus: r.from_status,
    toStatus: r.to_status,
    note: r.note,
    changedByName: r.changed_by_name,
    changedByRole: r.changed_by_role,
    createdAt: r.created_at,
  }));
}

function hydrateApplicant(
  row: Record<string, unknown>,
  includeHistory = true,
  includeAccessPassword = false
): ApplicantRecord {
  const id = Number(row.id);
  const documents = getApplicantDocuments(id);
  let biodata: CompleteBiodata;
  try {
    biodata = JSON.parse(String(row.biodata_json)) as CompleteBiodata;
  } catch {
    biodata = createEmptyBiodata({
      fullName: String(row.full_name || ''),
      nik: String(row.nik || ''),
      birthPlace: String(row.birth_place || ''),
      birthDate: String(row.birth_date || ''),
      address: String(row.address || ''),
      previousSchool: String(row.previous_school || ''),
      whatsapp: String(row.whatsapp || ''),
    });
  }

  let accessPassword: string | null | undefined;
  if (includeAccessPassword) {
    const userRow = db
      .prepare(`SELECT access_password FROM users WHERE applicant_id = ? LIMIT 1`)
      .get(id) as { access_password: string | null } | undefined;
    accessPassword = decryptAccessSecret(userRow?.access_password);
  }

  return {
    id,
    registrationNumber: String(row.registration_number),
    nik: String(row.nik),
    fullName: String(row.full_name),
    birthPlace: String(row.birth_place),
    birthDate: String(row.birth_date),
    address: String(row.address),
    previousSchool: String(row.previous_school),
    whatsapp: String(row.whatsapp),
    status: String(row.status) as ApplicationStatus,
    isLocked: Number(row.is_locked) === 1,
    completionPercentage: Number(row.completion_percentage),
    declarationAccepted: Number(row.declaration_accepted) === 1,
    revisionNote: row.revision_note ? String(row.revision_note) : null,
    committeeNote: row.committee_note ? String(row.committee_note) : null,
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    decidedAt: row.decided_at ? String(row.decided_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    biodata,
    documents,
    statusHistory: includeHistory ? getApplicantHistory(id) : undefined,
    ...(includeAccessPassword ? { accessPassword } : {}),
  };
}

function sanitizeBiodataPayload(raw: CompleteBiodata, lockedNik: string): CompleteBiodata {
  const empty = createEmptyBiodata({ nik: lockedNik });
  const p = raw?.pribadi || empty.pribadi;
  const a = raw?.ayah || empty.ayah;
  const i = raw?.ibu || empty.ibu;
  const w = raw?.wali || empty.wali;
  const al = raw?.alamat || empty.alamat;
  const pe = raw?.pendidikan || empty.pendidikan;
  const k = raw?.kesehatan || empty.kesehatan;

  return {
    pribadi: {
      namaLengkap: cleanString(p.namaLengkap, 120),
      namaPanggilan: cleanString(p.namaPanggilan, 60),
      nik: lockedNik,
      noKk: cleanString(p.noKk, 20).replace(/\D/g, ''),
      jenisKelamin: p.jenisKelamin === 'L' || p.jenisKelamin === 'P' ? p.jenisKelamin : '',
      tempatLahir: cleanString(p.tempatLahir, 80),
      tanggalLahir: cleanString(p.tanggalLahir, 20),
      agama: cleanString(p.agama, 40) || 'Islam',
      kewarganegaraan: cleanString(p.kewarganegaraan, 40) || 'WNI',
      anakKe: cleanString(p.anakKe, 5).replace(/\D/g, ''),
      jumlahSaudara: cleanString(p.jumlahSaudara, 5).replace(/\D/g, ''),
      bahasaSehariHari: cleanString(p.bahasaSehariHari, 80),
      hobi: cleanString(p.hobi, 100),
      citaCita: cleanString(p.citaCita, 100),
    },
    ayah: {
      namaLengkap: cleanString(a.namaLengkap, 120),
      nik: cleanString(a.nik, 20).replace(/\D/g, ''),
      tempatLahir: cleanString(a.tempatLahir, 80),
      tanggalLahir: cleanString(a.tanggalLahir, 20),
      statusHidup:
        a.statusHidup === 'Hidup' || a.statusHidup === 'Meninggal' ? a.statusHidup : 'Hidup',
      pendidikanTerakhir: cleanString(a.pendidikanTerakhir, 60),
      pekerjaan: cleanString(a.pekerjaan, 80),
      penghasilanBulanan: cleanString(a.penghasilanBulanan, 80),
      noHp: normalizePhone(cleanString(a.noHp, 20)),
    },
    ibu: {
      namaLengkap: cleanString(i.namaLengkap, 120),
      nik: cleanString(i.nik, 20).replace(/\D/g, ''),
      tempatLahir: cleanString(i.tempatLahir, 80),
      tanggalLahir: cleanString(i.tanggalLahir, 20),
      statusHidup:
        i.statusHidup === 'Hidup' || i.statusHidup === 'Meninggal' ? i.statusHidup : 'Hidup',
      pendidikanTerakhir: cleanString(i.pendidikanTerakhir, 60),
      pekerjaan: cleanString(i.pekerjaan, 80),
      penghasilanBulanan: cleanString(i.penghasilanBulanan, 80),
      noHp: normalizePhone(cleanString(i.noHp, 20)),
    },
    wali: {
      adaWali: Boolean(w.adaWali),
      hubunganWali: cleanString(w.hubunganWali, 60),
      namaLengkap: cleanString(w.namaLengkap, 120),
      nik: cleanString(w.nik, 20).replace(/\D/g, ''),
      pendidikanTerakhir: cleanString(w.pendidikanTerakhir, 60),
      pekerjaan: cleanString(w.pekerjaan, 80),
      noHp: normalizePhone(cleanString(w.noHp, 20)),
      alamat: cleanString(w.alamat, 250),
    },
    alamat: {
      alamatJalan: cleanString(al.alamatJalan, 200),
      rtRw: cleanString(al.rtRw, 20),
      desaKelurahan: cleanString(al.desaKelurahan, 80),
      kecamatan: cleanString(al.kecamatan, 80),
      kabupatenKota: cleanString(al.kabupatenKota, 80),
      provinsi: cleanString(al.provinsi, 80),
      kodePos: cleanString(al.kodePos, 10).replace(/\D/g, ''),
      jarakKeMadrasah: cleanString(al.jarakKeMadrasah, 20),
      modaTransportasi: cleanString(al.modaTransportasi, 60),
      tinggalBersama:
        al.tinggalBersama === 'Orang Tua' ||
        al.tinggalBersama === 'Wali' ||
        al.tinggalBersama === 'Lainnya'
          ? al.tinggalBersama
          : 'Orang Tua',
    },
    pendidikan: {
      asalSekolah: cleanString(pe.asalSekolah, 120),
      statusSekolahAsal:
        pe.statusSekolahAsal === 'Negeri' || pe.statusSekolahAsal === 'Swasta'
          ? pe.statusSekolahAsal
          : '',
      alamatSekolahAsal: cleanString(pe.alamatSekolahAsal, 200),
      npsnNsmAsal: cleanString(pe.npsnNsmAsal, 20),
      tahunLulus: cleanString(pe.tahunLulus, 10),
      nomorIjazahTk: cleanString(pe.nomorIjazahTk, 60),
      pernahPaudTk:
        pe.pernahPaudTk === 'Ya' || pe.pernahPaudTk === 'Tidak' ? pe.pernahPaudTk : '',
    },
    kesehatan: {
      golonganDarah:
        k.golonganDarah === 'A' ||
        k.golonganDarah === 'B' ||
        k.golonganDarah === 'AB' ||
        k.golonganDarah === 'O' ||
        k.golonganDarah === 'Belum Diketahui'
          ? k.golonganDarah
          : '',
      tinggiBadanCm: cleanString(k.tinggiBadanCm, 6).replace(/\D/g, ''),
      beratBadanKg: cleanString(k.beratBadanKg, 6).replace(/\D/g, ''),
      riwayatPenyakit: cleanString(k.riwayatPenyakit, 200),
      alergi: cleanString(k.alergi, 200),
      kebutuhanKhusus: cleanString(k.kebutuhanKhusus, 80),
      catatanPendampingan: cleanString(k.catatanPendampingan, 250),
      imunisasiDasar:
        k.imunisasiDasar === 'Lengkap' ||
        k.imunisasiDasar === 'Sebagian' ||
        k.imunisasiDasar === 'Belum'
          ? k.imunisasiDasar
          : '',
    },
  };
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  // CSRF Token for public forms
  router.get('/csrf-token', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const csrfToken = issuePublicCsrfToken();
    res.json({ csrfToken });
  });

  function getSchoolSettings(): SchoolSettings {
    const row = db
      .prepare(`SELECT school_name, subtitle, address, logo_filename, logo_version FROM school_settings WHERE id = 1`)
      .get() as
      | {
          school_name: string;
          subtitle: string;
          address: string;
          logo_filename: string | null;
          logo_version: number;
        }
      | undefined;

    return {
      schoolName: row?.school_name || 'MI Almaarif 06 Toyomarto',
      subtitle: row?.subtitle || 'Sistem Penerimaan Murid Baru (PMB) 2027/2028',
      address: row?.address || 'Toyomarto, Singosari, Malang',
      hasCustomLogo: Boolean(row?.logo_filename),
      logoVersion: row?.logo_version || 1,
    };
  }

  // School branding & custom logo
  router.get('/settings', (_req, res) => {
    res.json({ settings: getSchoolSettings() });
  });

  router.get('/settings/logo', (_req, res) => {
    const row = db
      .prepare(`SELECT logo_filename, logo_mime FROM school_settings WHERE id = 1`)
      .get() as { logo_filename: string | null; logo_mime: string | null } | undefined;

    if (!row?.logo_filename || !row?.logo_mime) {
      res.status(404).end();
      return;
    }

    const filePath = path.resolve(BRANDING_DIR, row.logo_filename);
    if (!filePath.startsWith(BRANDING_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }

    res.setHeader('Content-Type', row.logo_mime);
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  // Public Announcements
  router.get('/announcements', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, title, content, category, is_active, created_by_name, created_at
         FROM announcements WHERE is_active = 1 ORDER BY id DESC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({
      announcements: rows.map((r) => ({
        id: Number(r.id),
        title: String(r.title),
        content: String(r.content),
        category: String(r.category),
        isActive: Number(r.is_active) === 1,
        createdByName: String(r.created_by_name),
        createdAt: String(r.created_at),
      })),
    });
  });

  // TAHAP 1: PENDAFTARAN AWAL + PEMBUATAN AKUN OTOMATIS (Atomic Transaction)
  router.post('/register', requirePublicCsrf, (req, res) => {
    const fullName = cleanString(req.body?.fullName, 120);
    const birthPlace = cleanString(req.body?.birthPlace, 80);
    const birthDate = cleanString(req.body?.birthDate, 20);
    const nik = cleanString(req.body?.nik, 20).replace(/\D/g, '');
    const address = cleanString(req.body?.address, 250);
    const previousSchool = cleanString(req.body?.previousSchool, 120);
    const whatsapp = normalizePhone(cleanString(req.body?.whatsapp, 20));

    if (!fullName || !birthPlace || !birthDate || !nik || !address || !previousSchool || !whatsapp) {
      res.status(400).json({ error: 'Seluruh kolom pendaftaran awal wajib diisi.' });
      return;
    }

    if (!/^\d{16}$/.test(nik)) {
      res.status(400).json({ error: 'NIK harus terdiri dari tepat 16 digit angka.' });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      res.status(400).json({ error: 'Format tanggal lahir tidak valid.' });
      return;
    }

    const digitsPhone = whatsapp.replace(/\D/g, '');
    if (digitsPhone.length < 9 || digitsPhone.length > 15) {
      res.status(400).json({ error: 'Nomor WhatsApp harus berisi 9 hingga 15 digit angka.' });
      return;
    }

    const existingNik = db.prepare(`SELECT id FROM applicants WHERE nik = ?`).get(nik);
    if (existingNik) {
      res.status(409).json({
        error:
          'NIK calon murid sudah terdaftar pada sistem PMB. Gunakan akun yang telah diterbitkan atau hubungi panitia.',
      });
      return;
    }

    const plainPassword = generateSecurePassword(10);
    const passwordHash = hashPassword(plainPassword);
    const encryptedAccessPassword = encryptAccessSecret(plainPassword);
    const initialBiodata = createEmptyBiodata({
      fullName,
      nik,
      birthPlace,
      birthDate,
      address,
      previousSchool,
      whatsapp,
    });
    const initialChecklist = evaluateChecklist(initialBiodata, []);

    const executeAtomicRegistration = db.transaction(() => {
      const latest = db
        .prepare(`SELECT registration_number FROM applicants ORDER BY id DESC LIMIT 1`)
        .get() as { registration_number: string } | undefined;

      let nextSeq = 1;
      if (latest?.registration_number) {
        const parts = latest.registration_number.split('-');
        const parsed = parseInt(parts[2] || '0', 10);
        if (!Number.isNaN(parsed)) {
          nextSeq = parsed + 1;
        }
      }

      const registrationNumber = `PMB-2027-${String(nextSeq).padStart(4, '0')}`;

      const insertApplicant = db
        .prepare(
          `INSERT INTO applicants (
            registration_number, nik, full_name, birth_place, birth_date,
            address, previous_school, whatsapp, status, is_locked,
            completion_percentage, biodata_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 0, ?, ?)`
        )
        .run(
          registrationNumber,
          nik,
          fullName,
          birthPlace,
          birthDate,
          address,
          previousSchool,
          whatsapp,
          initialChecklist.completionPercentage,
          JSON.stringify(initialBiodata)
        );

      const applicantId = Number(insertApplicant.lastInsertRowid);

      const insertUser = db
        .prepare(
          `INSERT INTO users (
            username, password_hash, access_password, role, full_name, must_change_password, applicant_id
          ) VALUES (?, ?, ?, 'PESERTA', ?, 1, ?)`
        )
        .run(registrationNumber, passwordHash, encryptedAccessPassword, fullName, applicantId);

      const userId = Number(insertUser.lastInsertRowid);

      db.prepare(
        `INSERT INTO status_history (
          applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role
        ) VALUES (?, NULL, 'DRAFT', ?, ?, ?, 'PESERTA')`
      ).run(
        applicantId,
        'Pendaftaran awal berhasil dibuat. Akun peserta otomatis diterbitkan.',
        userId,
        fullName
      );

      logActivity({
        userId,
        username: registrationNumber,
        role: 'PESERTA',
        action: 'PENDAFTARAN_AWAL',
        targetType: 'APPLICANT',
        targetId: registrationNumber,
        detail: `Pendaftaran awal atas nama ${fullName} berhasil disimpan dalam transaksi atomik.`,
        ipAddress: req.ip,
      });

      return { applicantId, registrationNumber };
    });

    try {
      const result = executeAtomicRegistration();
      res.status(201).json({
        registrationNumber: result.registrationNumber,
        username: result.registrationNumber,
        password: plainPassword,
        fullName,
        mustChangePassword: true,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE constraint failed: applicants.nik')) {
        res.status(409).json({
          error: 'NIK calon murid sudah terdaftar. Pendaftaran ganda tidak diizinkan.',
        });
        return;
      }
      res.status(500).json({ error: 'Terjadi kegagalan transaksi pendaftaran. Silakan coba lagi.' });
    }
  });

  // Panitia Setup Status (First-run check)
  router.get('/auth/panitia-status', (_req, res) => {
    const envPasscodeConfigured = Boolean(process.env.PANITIA_ADMIN_PASSCODE?.trim());
    const row = db
      .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'PANITIA'`)
      .get() as { cnt: number };
    res.json({
      envPasscodeConfigured,
      panitiaExists: row.cnt > 0,
    });
  });

  // First-Run Panitia Setup (only when no env passcode & no panitia user exists yet)
  router.post('/auth/setup-panitia', requirePublicCsrf, (req, res) => {
    if (process.env.PANITIA_ADMIN_PASSCODE?.trim()) {
      res.status(403).json({ error: 'Akun panitia dikelola melalui variabel lingkungan server.' });
      return;
    }

    const existing = db
      .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'PANITIA'`)
      .get() as { cnt: number };
    if (existing.cnt > 0) {
      res.status(409).json({ error: 'Akun panitia sudah diaktivasi sebelumnya.' });
      return;
    }

    const username = cleanString(req.body?.username, 50).toLowerCase();
    const fullName = cleanString(req.body?.fullName, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[a-z0-9._-]{4,30}$/.test(username)) {
      res.status(400).json({
        error: 'Username panitia harus 4–30 karakter huruf kecil, angka, titik, atau garis bawah.',
      });
      return;
    }
    if (!fullName || fullName.length < 3) {
      res.status(400).json({ error: 'Nama lengkap petugas panitia wajib diisi.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi panitia minimal 8 karakter.' });
      return;
    }

    const pwdHash = hashPassword(password);
    const encAccess = encryptAccessSecret(password);
    const tx = db.transaction(() => {
      const insert = db
        .prepare(
          `INSERT INTO users (username, password_hash, access_password, role, full_name, must_change_password, applicant_id)
           VALUES (?, ?, ?, 'PANITIA', ?, 0, NULL)`
        )
        .run(username, pwdHash, encAccess, fullName);
      const userId = Number(insert.lastInsertRowid);
      logActivity({
        userId,
        username,
        role: 'PANITIA',
        action: 'AKTIVASI_PANITIA',
        targetType: 'USER',
        targetId: username,
        detail: `Akun Panitia PMB (${fullName}) diaktivasi untuk pertama kali.`,
        ipAddress: req.ip,
      });
      return userId;
    });

    const userId = tx();
    const session = createSession(userId);
    setSessionCookie(req, res, session.token);

    res.status(201).json({
      token: session.token,
      csrfToken: session.csrfToken,
      user: {
        id: userId,
        username,
        role: 'PANITIA',
        fullName,
        mustChangePassword: false,
        applicantId: null,
      },
    });
  });

  // Login for both PESERTA and PANITIA
  router.post('/auth/login', requirePublicCsrf, (req, res) => {
    const rawUsername = cleanString(req.body?.username, 80);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const portalType = req.body?.portalType === 'PANITIA' ? 'PANITIA' : 'PESERTA';

    if (!rawUsername || !password) {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }

    // Support environment-configured PANITIA_ADMIN_PASSCODE override
    const envPasscode = process.env.PANITIA_ADMIN_PASSCODE?.trim();
    if (portalType === 'PANITIA' && envPasscode) {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envPasscode, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const panitiaUsername = rawUsername.toLowerCase();
        let userRow = db
          .prepare(`SELECT * FROM users WHERE LOWER(username) = ? AND role = 'PANITIA'`)
          .get(panitiaUsername) as Record<string, unknown> | undefined;

        if (!userRow) {
          const insert = db
            .prepare(
              `INSERT INTO users (username, password_hash, role, full_name, must_change_password, applicant_id)
               VALUES (?, ?, 'PANITIA', 'Panitia PMB 2027/2028', 0, NULL)`
            )
            .run(panitiaUsername, hashPassword(envPasscode));
          userRow = db
            .prepare(`SELECT * FROM users WHERE id = ?`)
            .get(Number(insert.lastInsertRowid)) as Record<string, unknown>;
        }

        const userId = Number(userRow.id);
        const session = createSession(userId);
        setSessionCookie(req, res, session.token);
        logActivity({
          userId,
          username: String(userRow.username),
          role: 'PANITIA',
          action: 'LOGIN',
          targetType: 'SESSION',
          targetId: userId,
          detail: 'Panitia berhasil masuk ke dasbor verifikasi.',
          ipAddress: req.ip,
        });

        res.json({
          token: session.token,
          csrfToken: session.csrfToken,
          user: {
            id: userId,
            username: String(userRow.username),
            role: 'PANITIA',
            fullName: String(userRow.full_name),
            mustChangePassword: false,
            applicantId: null,
          },
        });
        return;
      }
    }

    const normalizedUsername =
      portalType === 'PESERTA' ? rawUsername.toUpperCase() : rawUsername.toLowerCase();

    const userRow = db
      .prepare(`SELECT * FROM users WHERE LOWER(username) = LOWER(?)`)
      .get(normalizedUsername) as Record<string, unknown> | undefined;

    if (!userRow || !verifyPassword(password, String(userRow.password_hash))) {
      res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
      return;
    }

    const role = String(userRow.role) as 'PESERTA' | 'PANITIA';
    if (portalType === 'PANITIA' && role !== 'PANITIA') {
      res.status(403).json({ error: 'Akun ini bukan akun Panitia PMB.' });
      return;
    }
    if (portalType === 'PESERTA' && role !== 'PESERTA') {
      res.status(403).json({ error: 'Silakan masuk melalui tab Masuk Panitia.' });
      return;
    }

    const userId = Number(userRow.id);
    const session = createSession(userId);
    setSessionCookie(req, res, session.token);

    logActivity({
      userId,
      username: String(userRow.username),
      role,
      action: 'LOGIN',
      targetType: 'SESSION',
      targetId: userId,
      detail: `${role === 'PANITIA' ? 'Panitia' : 'Peserta'} masuk ke sistem.`,
      ipAddress: req.ip,
    });

    res.json({
      token: session.token,
      csrfToken: session.csrfToken,
      user: {
        id: userId,
        username: String(userRow.username),
        role,
        fullName: String(userRow.full_name),
        mustChangePassword: Number(userRow.must_change_password) === 1,
        applicantId: userRow.applicant_id ? Number(userRow.applicant_id) : null,
      },
    });
  });

  // Session inspection
  router.get('/auth/me', (req, res) => {
    const token = extractSessionToken(req);
    if (!token) {
      res.json({ authenticated: false });
      return;
    }

    const row = db
      .prepare(
        `SELECT s.token, s.csrf_token, s.expires_at,
                u.id AS user_id, u.username, u.role, u.full_name, u.must_change_password, u.applicant_id
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ?`
      )
      .get(token) as Record<string, unknown> | undefined;

    if (!row || new Date(String(row.expires_at)).getTime() < Date.now()) {
      if (row) db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
      res.json({ authenticated: false });
      return;
    }

    res.json({
      authenticated: true,
      token: String(row.token),
      csrfToken: String(row.csrf_token),
      user: {
        id: Number(row.user_id),
        username: String(row.username),
        role: String(row.role),
        fullName: String(row.full_name),
        mustChangePassword: Number(row.must_change_password) === 1,
        applicantId: row.applicant_id ? Number(row.applicant_id) : null,
      },
    });
  });

  router.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.sessionToken) {
      db.prepare(`DELETE FROM sessions WHERE token = ?`).run(req.sessionToken);
    }
    if (req.authUser) {
      logActivity({
        userId: req.authUser.id,
        username: req.authUser.username,
        role: req.authUser.role,
        action: 'LOGOUT',
        targetType: 'SESSION',
        targetId: req.authUser.id,
        detail: 'Pengguna keluar dari sistem.',
        ipAddress: req.ip,
      });
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Mandatory password change on first login (and voluntary password change)
  router.post('/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!currentPassword || !newPassword || !confirmPassword) {
      res.status(400).json({ error: 'Semua kolom kata sandi wajib diisi.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      res.status(400).json({
        error: 'Kata sandi baru minimal 8 karakter dan wajib mengandung huruf serta angka.',
      });
      return;
    }
    if (newPassword === currentPassword) {
      res.status(400).json({ error: 'Kata sandi baru harus berbeda dari kata sandi sebelumnya.' });
      return;
    }

    const userRow = db
      .prepare(`SELECT id, password_hash FROM users WHERE id = ?`)
      .get(req.authUser!.id) as { id: number; password_hash: string } | undefined;

    if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
      res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    const newEncAccess = encryptAccessSecret(newPassword);
    db.prepare(
      `UPDATE users SET password_hash = ?, access_password = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`
    ).run(newHash, newEncAccess, req.authUser!.id);

    logActivity({
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'GANTI_PASSWORD',
      targetType: 'USER',
      targetId: req.authUser!.username,
      detail: 'Kata sandi akun berhasil diperbarui.',
      ipAddress: req.ip,
    });

    res.json({ ok: true, mustChangePassword: false });
  });

  // =========================================================================
  // PESERTA ROUTES (Protected: PESERTA role + password changed + own record)
  // =========================================================================

  router.get(
    '/peserta/me',
    requireAuth,
    requireRole(['PESERTA']),
    requirePasswordChanged,
    (req: AuthenticatedRequest, res) => {
      const applicantId = req.authUser!.applicantId;
      if (!applicantId) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      const row = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      const applicant = hydrateApplicant(row, true);
      const checklist = evaluateChecklist(applicant.biodata, applicant.documents);
      const announcements = db
        .prepare(
          `SELECT id, title, content, category, is_active, created_by_name, created_at
           FROM announcements WHERE is_active = 1 ORDER BY id DESC`
        )
        .all() as Array<Record<string, unknown>>;

      res.json({
        applicant,
        checklist,
        announcements: announcements.map((r) => ({
          id: Number(r.id),
          title: String(r.title),
          content: String(r.content),
          category: String(r.category),
          isActive: Number(r.is_active) === 1,
          createdByName: String(r.created_by_name),
          createdAt: String(r.created_at),
        })),
      });
    }
  );

  router.put(
    '/peserta/biodata',
    requireAuth,
    requireRole(['PESERTA']),
    requirePasswordChanged,
    (req: AuthenticatedRequest, res) => {
      const applicantId = req.authUser!.applicantId;
      if (!applicantId) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      const row = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      if (Number(row.is_locked) === 1) {
        res.status(403).json({
          error:
            'Formulir sudah dikunci setelah finalisasi. Perubahan hanya dapat dilakukan jika panitia mengembalikan berkas untuk perbaikan.',
        });
        return;
      }

      const lockedNik = String(row.nik);
      const sanitized = sanitizeBiodataPayload(req.body?.biodata as CompleteBiodata, lockedNik);

      // Keep core indexed columns synced
      const fullName = sanitized.pribadi.namaLengkap || String(row.full_name);
      const birthPlace = sanitized.pribadi.tempatLahir || String(row.birth_place);
      const birthDate = sanitized.pribadi.tanggalLahir || String(row.birth_date);
      const address = sanitized.alamat.alamatJalan || String(row.address);
      const previousSchool = sanitized.pendidikan.asalSekolah || String(row.previous_school);
      const whatsapp =
        sanitized.ayah.noHp || sanitized.ibu.noHp || sanitized.wali.noHp || String(row.whatsapp);

      const docs = getApplicantDocuments(applicantId);
      const checklist = evaluateChecklist(sanitized, docs);

      db.transaction(() => {
        db.prepare(
          `UPDATE applicants SET
            full_name = ?, birth_place = ?, birth_date = ?, address = ?,
            previous_school = ?, whatsapp = ?, completion_percentage = ?,
            biodata_json = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          fullName,
          birthPlace,
          birthDate,
          address,
          previousSchool,
          whatsapp,
          checklist.completionPercentage,
          JSON.stringify(sanitized),
          applicantId
        );

        db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
          fullName,
          req.authUser!.id
        );

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PESERTA',
          action: 'SIMPAN_BIODATA',
          targetType: 'APPLICANT',
          targetId: String(row.registration_number),
          detail: `Menyimpan sementara biodata (${checklist.completionPercentage}% lengkap).`,
          ipAddress: req.ip,
        });
      })();

      const updatedRow = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown>;
      const applicant = hydrateApplicant(updatedRow, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  router.post(
    '/peserta/documents/:docType',
    requireAuth,
    requireRole(['PESERTA']),
    requirePasswordChanged,
    upload.single('file'),
    (req: AuthenticatedRequest, res) => {
      const applicantId = req.authUser!.applicantId;
      if (!applicantId) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      const docType = String(req.params.docType) as DocumentType;
      const validSlot = DOCUMENT_SLOTS.find((s) => s.type === docType);
      if (!validSlot) {
        res.status(400).json({ error: 'Jenis dokumen tidak dikenali.' });
        return;
      }

      const applicantRow = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown> | undefined;
      if (!applicantRow) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      if (Number(applicantRow.is_locked) === 1) {
        res.status(403).json({
          error: 'Berkas dikunci setelah finalisasi. Tidak dapat mengunggah atau mengubah dokumen.',
        });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'File dokumen belum dipilih.' });
        return;
      }

      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        res.status(400).json({ error: 'Format berkas harus PDF, JPG, atau PNG.' });
        return;
      }

      if (validSlot.type === 'PAS_FOTO' && file.mimetype === 'application/pdf') {
        res.status(400).json({ error: 'Pas Foto wajib berformat JPG atau PNG.' });
        return;
      }

      if (!safeMagicBytesCheck(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Isi berkas tidak sesuai dengan tipe file yang dipilih.' });
        return;
      }

      const ext =
        file.mimetype === 'application/pdf'
          ? '.pdf'
          : file.mimetype === 'image/png'
          ? '.png'
          : '.jpg';
      const storedName = `${applicantId}_${docType}_${crypto.randomUUID()}${ext}`;
      const targetPath = path.resolve(UPLOAD_DIR, storedName);

      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Path berkas tidak valid.' });
        return;
      }

      const existingDoc = db
        .prepare(`SELECT id, stored_name FROM documents WHERE applicant_id = ? AND doc_type = ?`)
        .get(applicantId, docType) as { id: number; stored_name: string } | undefined;

      fs.writeFileSync(targetPath, file.buffer);

      try {
        db.transaction(() => {
          if (existingDoc) {
            db.prepare(
              `UPDATE documents SET
                original_name = ?, stored_name = ?, mime_type = ?, file_size = ?, uploaded_at = datetime('now')
               WHERE id = ?`
            ).run(
              cleanString(file.originalname, 180) || `${docType}${ext}`,
              storedName,
              file.mimetype,
              file.size,
              existingDoc.id
            );
          } else {
            db.prepare(
              `INSERT INTO documents (applicant_id, doc_type, original_name, stored_name, mime_type, file_size)
               VALUES (?, ?, ?, ?, ?, ?)`
            ).run(
              applicantId,
              docType,
              cleanString(file.originalname, 180) || `${docType}${ext}`,
              storedName,
              file.mimetype,
              file.size
            );
          }

          const updatedDocs = getApplicantDocuments(applicantId);
          const biodata = JSON.parse(String(applicantRow.biodata_json)) as CompleteBiodata;
          const checklist = evaluateChecklist(biodata, updatedDocs);

          db.prepare(
            `UPDATE applicants SET completion_percentage = ?, updated_at = datetime('now') WHERE id = ?`
          ).run(checklist.completionPercentage, applicantId);

          logActivity({
            userId: req.authUser!.id,
            username: req.authUser!.username,
            role: 'PESERTA',
            action: 'UNGGAH_DOKUMEN',
            targetType: 'DOCUMENT',
            targetId: `${String(applicantRow.registration_number)}:${docType}`,
            detail: `Mengunggah ${validSlot.label} (${file.originalname}).`,
            ipAddress: req.ip,
          });
        })();

        if (existingDoc) {
          const oldPath = path.resolve(UPLOAD_DIR, existingDoc.stored_name);
          if (oldPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(oldPath)) {
            fs.unlinkSync(oldPath);
          }
        }
      } catch (err) {
        if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
        throw err;
      }

      const refreshed = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown>;
      const applicant = hydrateApplicant(refreshed, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  router.delete(
    '/peserta/documents/:docType',
    requireAuth,
    requireRole(['PESERTA']),
    requirePasswordChanged,
    (req: AuthenticatedRequest, res) => {
      const applicantId = req.authUser!.applicantId;
      if (!applicantId) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      const docType = String(req.params.docType) as DocumentType;
      const applicantRow = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown> | undefined;
      if (!applicantRow) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      if (Number(applicantRow.is_locked) === 1) {
        res.status(403).json({ error: 'Dokumen dikunci setelah finalisasi.' });
        return;
      }

      const existingDoc = db
        .prepare(`SELECT id, stored_name FROM documents WHERE applicant_id = ? AND doc_type = ?`)
        .get(applicantId, docType) as { id: number; stored_name: string } | undefined;

      if (!existingDoc) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }

      db.transaction(() => {
        db.prepare(`DELETE FROM documents WHERE id = ?`).run(existingDoc.id);
        const updatedDocs = getApplicantDocuments(applicantId);
        const biodata = JSON.parse(String(applicantRow.biodata_json)) as CompleteBiodata;
        const checklist = evaluateChecklist(biodata, updatedDocs);
        db.prepare(
          `UPDATE applicants SET completion_percentage = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(checklist.completionPercentage, applicantId);

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PESERTA',
          action: 'HAPUS_DOKUMEN',
          targetType: 'DOCUMENT',
          targetId: `${String(applicantRow.registration_number)}:${docType}`,
          detail: `Menghapus dokumen ${docType}.`,
          ipAddress: req.ip,
        });
      })();

      const oldPath = path.resolve(UPLOAD_DIR, existingDoc.stored_name);
      if (oldPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }

      const refreshed = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown>;
      const applicant = hydrateApplicant(refreshed, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  // TAHAP 3: FINALISASI
  router.post(
    '/peserta/finalize',
    requireAuth,
    requireRole(['PESERTA']),
    requirePasswordChanged,
    (req: AuthenticatedRequest, res) => {
      const applicantId = req.authUser!.applicantId;
      if (!applicantId) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      if (req.body?.declarationAccepted !== true) {
        res.status(400).json({
          error: 'Anda wajib mencentang pernyataan kebenaran data sebelum melakukan finalisasi.',
        });
        return;
      }

      const row = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftaran tidak ditemukan.' });
        return;
      }

      if (Number(row.is_locked) === 1) {
        res.status(400).json({ error: 'Formulir pendaftaran sudah difinalisasi sebelumnya.' });
        return;
      }

      const hydrated = hydrateApplicant(row, false);
      const checklist = evaluateChecklist(hydrated.biodata, hydrated.documents);

      if (!checklist.canFinalize) {
        res.status(400).json({
          error: 'Biodata dan dokumen wajib belum lengkap 100%. Lengkapi bagian berikut terlebih dahulu.',
          missingSummary: checklist.missingSummary,
        });
        return;
      }

      const previousStatus = hydrated.status;
      const isResubmission = previousStatus === 'PERLU_PERBAIKAN';

      db.transaction(() => {
        db.prepare(
          `UPDATE applicants SET
            status = 'DIAJUKAN',
            is_locked = 1,
            declaration_accepted = 1,
            completion_percentage = ?,
            submitted_at = datetime('now'),
            updated_at = datetime('now')
           WHERE id = ?`
        ).run(checklist.completionPercentage, applicantId);

        db.prepare(
          `INSERT INTO status_history (
            applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role
          ) VALUES (?, ?, 'DIAJUKAN', ?, ?, ?, 'PESERTA')`
        ).run(
          applicantId,
          previousStatus,
          isResubmission
            ? 'Peserta mengirim ulang formulir setelah melakukan perbaikan sesuai catatan panitia.'
            : 'Peserta menyatakan kebenaran data dan mengirim formulir final.',
          req.authUser!.id,
          hydrated.fullName
        );

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PESERTA',
          action: isResubmission ? 'KIRIM_ULANG_FINALISASI' : 'FINALISASI_PENDAFTARAN',
          targetType: 'APPLICANT',
          targetId: hydrated.registrationNumber,
          detail: isResubmission
            ? 'Formulir dikirim ulang setelah perbaikan dan dikunci kembali.'
            : 'Formulir difinalisasi oleh peserta dan dikunci.',
          ipAddress: req.ip,
        });
      })();

      const refreshed = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(applicantId) as Record<string, unknown>;
      const applicant = hydrateApplicant(refreshed, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  // Secure Document Preview / Download (RBAC checked: owner PESERTA or PANITIA)
  router.get(
    '/documents/:docId/file',
    requireAuth,
    requirePasswordChanged,
    (req: AuthenticatedRequest, res) => {
      const docId = Number(req.params.docId);
      if (!Number.isInteger(docId) || docId <= 0) {
        res.status(400).json({ error: 'ID dokumen tidak valid.' });
        return;
      }

      const doc = db
        .prepare(`SELECT * FROM documents WHERE id = ?`)
        .get(docId) as
        | {
            id: number;
            applicant_id: number;
            original_name: string;
            stored_name: string;
            mime_type: string;
          }
        | undefined;

      if (!doc) {
        res.status(404).json({ error: 'Berkas tidak ditemukan.' });
        return;
      }

      const isPanitia = req.authUser!.role === 'PANITIA';
      const isOwner =
        req.authUser!.role === 'PESERTA' && req.authUser!.applicantId === doc.applicant_id;

      if (!isPanitia && !isOwner) {
        res.status(403).json({ error: 'Anda tidak berwenang mengakses berkas ini.' });
        return;
      }

      const filePath = path.resolve(UPLOAD_DIR, doc.stored_name);
      if (!filePath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Berkas fisik tidak ditemukan di penyimpanan.' });
        return;
      }

      res.setHeader('Content-Type', doc.mime_type);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${doc.original_name.replace(/"/g, '')}"`
      );
      res.sendFile(filePath);
    }
  );

  // =========================================================================
  // PANITIA ROUTES (Protected: PANITIA role)
  // =========================================================================

  router.get('/panitia/applicants', requireAuth, requireRole(['PANITIA']), (_req, res) => {
    const rows = db
      .prepare(`SELECT * FROM applicants ORDER BY id DESC`)
      .all() as Array<Record<string, unknown>>;

    const applicants = rows.map((row) => hydrateApplicant(row, false, true));

    const stats = {
      total: applicants.length,
      belumLengkap: applicants.filter((a) => a.completionPercentage < 100 && a.status === 'DRAFT')
        .length,
      diajukan: applicants.filter((a) => a.status === 'DIAJUKAN').length,
      perluPerbaikan: applicants.filter((a) => a.status === 'PERLU_PERBAIKAN').length,
      terverifikasi: applicants.filter((a) => a.status === 'TERVERIFIKASI').length,
      diterima: applicants.filter((a) => a.status === 'DITERIMA').length,
      cadangan: applicants.filter((a) => a.status === 'CADANGAN').length,
      tidakDiterima: applicants.filter((a) => a.status === 'TIDAK_DITERIMA').length,
    };

    res.json({ applicants, stats });
  });

  router.get('/panitia/applicants/:id', requireAuth, requireRole(['PANITIA']), (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID pendaftar tidak valid.' });
      return;
    }

    const row = db
      .prepare(`SELECT * FROM applicants WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
      return;
    }

    const applicant = hydrateApplicant(row, true, true);
    const checklist = evaluateChecklist(applicant.biodata, applicant.documents);
    res.json({ applicant, checklist });
  });

  router.post(
    '/panitia/applicants/:id/return',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const note = cleanString(req.body?.note, 500);
      if (!note || note.length < 5) {
        res.status(400).json({
          error: 'Alasan atau catatan perbaikan wajib diisi (minimal 5 karakter).',
        });
        return;
      }

      const row = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
        return;
      }

      const prevStatus = String(row.status);
      const regNum = String(row.registration_number);

      db.transaction(() => {
        db.prepare(
          `UPDATE applicants SET
            status = 'PERLU_PERBAIKAN',
            is_locked = 0,
            revision_note = ?,
            updated_at = datetime('now')
           WHERE id = ?`
        ).run(note, id);

        db.prepare(
          `INSERT INTO status_history (
            applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role
          ) VALUES (?, ?, 'PERLU_PERBAIKAN', ?, ?, ?, 'PANITIA')`
        ).run(id, prevStatus, note, req.authUser!.id, req.authUser!.fullName);

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'KEMBALIKAN_PERBAIKAN',
          targetType: 'APPLICANT',
          targetId: regNum,
          detail: `Mengembalikan pendaftaran untuk perbaikan: ${note}`,
          ipAddress: req.ip,
        });
      })();

      const refreshed = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown>;
      const applicant = hydrateApplicant(refreshed, true, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  router.post(
    '/panitia/applicants/:id/verify',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const note = cleanString(req.body?.note, 500) || 'Biodata dan berkas persyaratan telah diverifikasi panitia.';

      const row = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
        return;
      }

      const prevStatus = String(row.status);
      if (prevStatus !== 'DIAJUKAN' && prevStatus !== 'TERVERIFIKASI') {
        res.status(400).json({
          error: 'Hanya pendaftar berstatus DIAJUKAN yang dapat diverifikasi.',
        });
        return;
      }

      const regNum = String(row.registration_number);

      db.transaction(() => {
        db.prepare(
          `UPDATE applicants SET
            status = 'TERVERIFIKASI',
            is_locked = 1,
            committee_note = ?,
            verified_at = datetime('now'),
            updated_at = datetime('now')
           WHERE id = ?`
        ).run(note, id);

        db.prepare(
          `INSERT INTO status_history (
            applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role
          ) VALUES (?, ?, 'TERVERIFIKASI', ?, ?, ?, 'PANITIA')`
        ).run(id, prevStatus, note, req.authUser!.id, req.authUser!.fullName);

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'VERIFIKASI_PENDAFTARAN',
          targetType: 'APPLICANT',
          targetId: regNum,
          detail: `Memverifikasi pendaftaran ${regNum}.`,
          ipAddress: req.ip,
        });
      })();

      const refreshed = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown>;
      const applicant = hydrateApplicant(refreshed, true, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  router.post(
    '/panitia/applicants/:id/decision',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const decision = String(req.body?.decision || '');
      const note = cleanString(req.body?.note, 500);

      if (!['DITERIMA', 'CADANGAN', 'TIDAK_DITERIMA'].includes(decision)) {
        res.status(400).json({ error: 'Keputusan seleksi tidak valid.' });
        return;
      }

      const row = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
        return;
      }

      const prevStatus = String(row.status);
      if (prevStatus === 'DRAFT' || prevStatus === 'PERLU_PERBAIKAN') {
        res.status(400).json({
          error: 'Pendaftar harus menyelesaikan finalisasi terlebih dahulu sebelum ditetapkan hasil seleksi.',
        });
        return;
      }

      const defaultNotes: Record<string, string> = {
        DITERIMA: 'Dinyatakan DITERIMA sebagai calon murid baru MI Almaarif 06 Toyomarto Tahun 2027/2028.',
        CADANGAN: 'Ditetapkan masuk dalam daftar CADANGAN seleksi PMB 2027/2028.',
        TIDAK_DITERIMA: 'Belum dapat diterima pada periode penerimaan tahun ini.',
      };
      const finalNote = note || defaultNotes[decision];
      const regNum = String(row.registration_number);

      db.transaction(() => {
        db.prepare(
          `UPDATE applicants SET
            status = ?,
            is_locked = 1,
            committee_note = ?,
            decided_at = datetime('now'),
            updated_at = datetime('now')
           WHERE id = ?`
        ).run(decision, finalNote, id);

        db.prepare(
          `INSERT INTO status_history (
            applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role
          ) VALUES (?, ?, ?, ?, ?, ?, 'PANITIA')`
        ).run(id, prevStatus, decision, finalNote, req.authUser!.id, req.authUser!.fullName);

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'KEPUTUSAN_SELEKSI',
          targetType: 'APPLICANT',
          targetId: regNum,
          detail: `Menetapkan hasil seleksi ${regNum}: ${decision}.`,
          ipAddress: req.ip,
        });
      })();

      const refreshed = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown>;
      const applicant = hydrateApplicant(refreshed, true, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  // Panitia Announcements Management
  router.get('/panitia/announcements', requireAuth, requireRole(['PANITIA']), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, title, content, category, is_active, created_by_name, created_at
         FROM announcements ORDER BY id DESC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({
      announcements: rows.map((r) => ({
        id: Number(r.id),
        title: String(r.title),
        content: String(r.content),
        category: String(r.category),
        isActive: Number(r.is_active) === 1,
        createdByName: String(r.created_by_name),
        createdAt: String(r.created_at),
      })),
    });
  });

  router.post(
    '/panitia/announcements',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const title = cleanString(req.body?.title, 160);
      const content = cleanString(req.body?.content, 1500);
      const category = cleanString(req.body?.category, 40) || 'Informasi';

      if (!title || !content) {
        res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
        return;
      }

      const insert = db
        .prepare(
          `INSERT INTO announcements (title, content, category, is_active, created_by_name)
           VALUES (?, ?, ?, 1, ?)`
        )
        .run(title, content, category, req.authUser!.fullName);

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'BUAT_PENGUMUMAN',
        targetType: 'ANNOUNCEMENT',
        targetId: Number(insert.lastInsertRowid),
        detail: `Menerbitkan pengumuman: ${title}`,
        ipAddress: req.ip,
      });

      res.status(201).json({ ok: true });
    }
  );

  router.patch(
    '/panitia/announcements/:id',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const isActive = req.body?.isActive ? 1 : 0;
      db.prepare(
        `UPDATE announcements SET is_active = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(isActive, id);

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'UBAH_STATUS_PENGUMUMAN',
        targetType: 'ANNOUNCEMENT',
        targetId: id,
        detail: `Mengubah visibilitas pengumuman #${id} menjadi ${isActive ? 'Aktif' : 'Nonaktif'}.`,
        ipAddress: req.ip,
      });
      res.json({ ok: true });
    }
  );

  router.put(
    '/panitia/announcements/:id',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const title = cleanString(req.body?.title, 160);
      const content = cleanString(req.body?.content, 1500);
      const category = cleanString(req.body?.category, 40) || 'Informasi';
      const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : 1;

      if (!title || !content) {
        res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
        return;
      }

      db.prepare(
        `UPDATE announcements SET title = ?, content = ?, category = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(title, content, category, isActive, id);

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'UBAH_PENGUMUMAN',
        targetType: 'ANNOUNCEMENT',
        targetId: id,
        detail: `Memperbarui pengumuman #${id}: ${title}.`,
        ipAddress: req.ip,
      });
      res.json({ ok: true });
    }
  );

  router.delete(
    '/panitia/announcements/:id',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      db.prepare(`DELETE FROM announcements WHERE id = ?`).run(id);
      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'HAPUS_PENGUMUMAN',
        targetType: 'ANNOUNCEMENT',
        targetId: id,
        detail: `Menghapus pengumuman #${id}.`,
        ipAddress: req.ip,
      });
      res.json({ ok: true });
    }
  );

  // Panitia Full CRUD for Applicants (Create, Update, Delete, Upload/Delete Docs)
  router.post(
    '/panitia/applicants',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const fullName = cleanString(req.body?.fullName, 120);
      const birthPlace = cleanString(req.body?.birthPlace, 80);
      const birthDate = cleanString(req.body?.birthDate, 20);
      const nik = cleanString(req.body?.nik, 20).replace(/\D/g, '');
      const address = cleanString(req.body?.address, 250);
      const previousSchool = cleanString(req.body?.previousSchool, 120);
      const whatsapp = normalizePhone(cleanString(req.body?.whatsapp, 20));

      if (!fullName || !birthPlace || !birthDate || !nik || !address || !previousSchool || !whatsapp) {
        res.status(400).json({ error: 'Seluruh kolom data pendaftar wajib diisi.' });
        return;
      }
      if (!/^\d{16}$/.test(nik)) {
        res.status(400).json({ error: 'NIK harus terdiri dari tepat 16 digit angka.' });
        return;
      }
      const existingNik = db.prepare(`SELECT id FROM applicants WHERE nik = ?`).get(nik);
      if (existingNik) {
        res.status(409).json({ error: 'NIK calon murid sudah terdaftar.' });
        return;
      }

      const plainPassword = generateSecurePassword(10);
      const passwordHash = hashPassword(plainPassword);
      const encryptedAccessPassword = encryptAccessSecret(plainPassword);
      const initialBiodata = createEmptyBiodata({
        fullName,
        nik,
        birthPlace,
        birthDate,
        address,
        previousSchool,
        whatsapp,
      });
      const initialChecklist = evaluateChecklist(initialBiodata, []);

      const tx = db.transaction(() => {
        const latest = db
          .prepare(`SELECT registration_number FROM applicants ORDER BY id DESC LIMIT 1`)
          .get() as { registration_number: string } | undefined;
        let nextSeq = 1;
        if (latest?.registration_number) {
          const parsed = parseInt(latest.registration_number.split('-')[2] || '0', 10);
          if (!Number.isNaN(parsed)) nextSeq = parsed + 1;
        }
        const registrationNumber = `PMB-2027-${String(nextSeq).padStart(4, '0')}`;

        const insertApp = db
          .prepare(
            `INSERT INTO applicants (
              registration_number, nik, full_name, birth_place, birth_date,
              address, previous_school, whatsapp, status, is_locked,
              completion_percentage, biodata_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 0, ?, ?)`
          )
          .run(
            registrationNumber,
            nik,
            fullName,
            birthPlace,
            birthDate,
            address,
            previousSchool,
            whatsapp,
            initialChecklist.completionPercentage,
            JSON.stringify(initialBiodata)
          );
        const applicantId = Number(insertApp.lastInsertRowid);

        db.prepare(
          `INSERT INTO users (username, password_hash, access_password, role, full_name, must_change_password, applicant_id)
           VALUES (?, ?, ?, 'PESERTA', ?, 1, ?)`
        ).run(registrationNumber, passwordHash, encryptedAccessPassword, fullName, applicantId);

        db.prepare(
          `INSERT INTO status_history (
            applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role
          ) VALUES (?, NULL, 'DRAFT', ?, ?, ?, 'PANITIA')`
        ).run(
          applicantId,
          'Data pendaftar dibuat oleh panitia PMB.',
          req.authUser!.id,
          req.authUser!.fullName
        );

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'TAMBAH_PENDAFTAR',
          targetType: 'APPLICANT',
          targetId: registrationNumber,
          detail: `Panitia menambahkan pendaftar baru ${fullName} (${registrationNumber}).`,
          ipAddress: req.ip,
        });

        return { applicantId, registrationNumber };
      });

      const created = tx();
      res.status(201).json({
        applicantId: created.applicantId,
        registrationNumber: created.registrationNumber,
        username: created.registrationNumber,
        password: plainPassword,
        fullName,
      });
    }
  );

  router.put(
    '/panitia/applicants/:id',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const row = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
        return;
      }

      const newNik = req.body?.nik
        ? cleanString(req.body.nik, 20).replace(/\D/g, '')
        : String(row.nik);
      if (!/^\d{16}$/.test(newNik)) {
        res.status(400).json({ error: 'NIK harus terdiri dari tepat 16 digit angka.' });
        return;
      }
      if (newNik !== String(row.nik)) {
        const dup = db
          .prepare(`SELECT id FROM applicants WHERE nik = ? AND id != ?`)
          .get(newNik, id);
        if (dup) {
          res.status(409).json({ error: 'NIK tersebut sudah digunakan oleh pendaftar lain.' });
          return;
        }
      }

      const currentBiodata = JSON.parse(String(row.biodata_json)) as CompleteBiodata;
      const rawBiodata = (req.body?.biodata as CompleteBiodata) || currentBiodata;
      const sanitized = sanitizeBiodataPayload(rawBiodata, newNik);

      const fullName = cleanString(req.body?.fullName, 120) || sanitized.pribadi.namaLengkap || String(row.full_name);
      const birthPlace = cleanString(req.body?.birthPlace, 80) || sanitized.pribadi.tempatLahir || String(row.birth_place);
      const birthDate = cleanString(req.body?.birthDate, 20) || sanitized.pribadi.tanggalLahir || String(row.birth_date);
      const address = cleanString(req.body?.address, 250) || sanitized.alamat.alamatJalan || String(row.address);
      const previousSchool = cleanString(req.body?.previousSchool, 120) || sanitized.pendidikan.asalSekolah || String(row.previous_school);
      const whatsapp = normalizePhone(cleanString(req.body?.whatsapp, 20)) || sanitized.ayah.noHp || String(row.whatsapp);

      sanitized.pribadi.namaLengkap = fullName;
      sanitized.pribadi.tempatLahir = birthPlace;
      sanitized.pribadi.tanggalLahir = birthDate;
      sanitized.pribadi.nik = newNik;
      sanitized.alamat.alamatJalan = address;
      sanitized.pendidikan.asalSekolah = previousSchool;

      const docs = getApplicantDocuments(id);
      const checklist = evaluateChecklist(sanitized, docs);

      db.transaction(() => {
        db.prepare(
          `UPDATE applicants SET
            nik = ?, full_name = ?, birth_place = ?, birth_date = ?,
            address = ?, previous_school = ?, whatsapp = ?,
            completion_percentage = ?, biodata_json = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          newNik,
          fullName,
          birthPlace,
          birthDate,
          address,
          previousSchool,
          whatsapp,
          checklist.completionPercentage,
          JSON.stringify(sanitized),
          id
        );

        db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE applicant_id = ?`).run(
          fullName,
          id
        );

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'UBAH_DATA_PENDAFTAR',
          targetType: 'APPLICANT',
          targetId: String(row.registration_number),
          detail: `Panitia memperbarui data pendaftar ${fullName} (${String(row.registration_number)}).`,
          ipAddress: req.ip,
        });
      })();

      const refreshed = db
        .prepare(`SELECT * FROM applicants WHERE id = ?`)
        .get(id) as Record<string, unknown>;
      const applicant = hydrateApplicant(refreshed, true, true);
      res.json({
        applicant,
        checklist: evaluateChecklist(applicant.biodata, applicant.documents),
      });
    }
  );

  router.delete(
    '/panitia/applicants/:id',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const row = db
        .prepare(`SELECT registration_number, full_name FROM applicants WHERE id = ?`)
        .get(id) as { registration_number: string; full_name: string } | undefined;
      if (!row) {
        res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
        return;
      }

      const docs = db
        .prepare(`SELECT stored_name FROM documents WHERE applicant_id = ?`)
        .all(id) as Array<{ stored_name: string }>;

      db.transaction(() => {
        db.prepare(`DELETE FROM applicants WHERE id = ?`).run(id);
        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'HAPUS_PENDAFTAR',
          targetType: 'APPLICANT',
          targetId: row.registration_number,
          detail: `Panitia menghapus data pendaftar ${row.full_name} (${row.registration_number}).`,
          ipAddress: req.ip,
        });
      })();

      for (const doc of docs) {
        const p = path.resolve(UPLOAD_DIR, doc.stored_name);
        if (p.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(p)) {
          fs.unlinkSync(p);
        }
      }

      res.json({ ok: true });
    }
  );

  // Panitia School Settings & Logo Upload/Reset
  router.put(
    '/panitia/settings',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const schoolName = cleanString(req.body?.schoolName, 120);
      const subtitle = cleanString(req.body?.subtitle, 200);
      const address = cleanString(req.body?.address, 250);

      if (!schoolName || !subtitle || !address) {
        res.status(400).json({ error: 'Nama sekolah, subjudul, dan alamat wajib diisi.' });
        return;
      }

      db.prepare(
        `UPDATE school_settings SET school_name = ?, subtitle = ?, address = ?, updated_at = datetime('now') WHERE id = 1`
      ).run(schoolName, subtitle, address);

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'UBAH_IDENTITAS_SEKOLAH',
        targetType: 'SETTINGS',
        targetId: 'school_settings',
        detail: `Memperbarui profil sekolah: ${schoolName}.`,
        ipAddress: req.ip,
      });

      res.json({ settings: getSchoolSettings() });
    }
  );

  router.post(
    '/panitia/settings/logo',
    requireAuth,
    requireRole(['PANITIA']),
    upload.single('logo'),
    (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'File logo belum dipilih.' });
        return;
      }

      if (file.mimetype !== 'image/jpeg' && file.mimetype !== 'image/png') {
        res.status(400).json({ error: 'Logo wajib berformat JPG atau PNG.' });
        return;
      }

      if (!safeMagicBytesCheck(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Isi file tidak sesuai format gambar JPG/PNG.' });
        return;
      }

      const ext = file.mimetype === 'image/png' ? '.png' : '.jpg';
      const storedName = `logo_${crypto.randomUUID()}${ext}`;
      const targetPath = path.resolve(BRANDING_DIR, storedName);

      if (!targetPath.startsWith(BRANDING_DIR + path.sep)) {
        res.status(400).json({ error: 'Path penyimpanan logo tidak valid.' });
        return;
      }

      const prev = db
        .prepare(`SELECT logo_filename FROM school_settings WHERE id = 1`)
        .get() as { logo_filename: string | null } | undefined;

      fs.writeFileSync(targetPath, file.buffer);

      db.prepare(
        `UPDATE school_settings SET logo_filename = ?, logo_mime = ?, logo_version = logo_version + 1, updated_at = datetime('now') WHERE id = 1`
      ).run(storedName, file.mimetype);

      if (prev?.logo_filename) {
        const oldPath = path.resolve(BRANDING_DIR, prev.logo_filename);
        if (oldPath.startsWith(BRANDING_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'UBAH_LOGO_SEKOLAH',
        targetType: 'SETTINGS',
        targetId: 'school_logo',
        detail: `Mengunggah logo baru madrasah (${file.originalname}).`,
        ipAddress: req.ip,
      });

      res.json({ settings: getSchoolSettings() });
    }
  );

  router.delete(
    '/panitia/settings/logo',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const prev = db
        .prepare(`SELECT logo_filename FROM school_settings WHERE id = 1`)
        .get() as { logo_filename: string | null } | undefined;

      db.prepare(
        `UPDATE school_settings SET logo_filename = NULL, logo_mime = NULL, logo_version = logo_version + 1, updated_at = datetime('now') WHERE id = 1`
      ).run();

      if (prev?.logo_filename) {
        const oldPath = path.resolve(BRANDING_DIR, prev.logo_filename);
        if (oldPath.startsWith(BRANDING_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'RESET_LOGO_SEKOLAH',
        targetType: 'SETTINGS',
        targetId: 'school_logo',
        detail: 'Mengembalikan logo madrasah ke lambang bawaan.',
        ipAddress: req.ip,
      });

      res.json({ settings: getSchoolSettings() });
    }
  );

  router.get('/panitia/logs', requireAuth, requireRole(['PANITIA']), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, username, role, action, target_type, target_id, detail, created_at
         FROM activity_logs ORDER BY id DESC LIMIT 120`
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      logs: rows.map((r) => ({
        id: Number(r.id),
        username: String(r.username),
        role: String(r.role),
        action: String(r.action),
        targetType: String(r.target_type),
        targetId: String(r.target_id),
        detail: String(r.detail),
        createdAt: String(r.created_at),
      })),
    });
  });

  // Panitia Backup Data (Full JSON Bundle including settings, logo & documents)
  router.get(
    '/panitia/backup',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const settingsRow = db
        .prepare(`SELECT * FROM school_settings WHERE id = 1`)
        .get() as Record<string, unknown> | undefined;

      let logoFile: { filename: string; mimeType: string; base64: string } | null = null;
      if (settingsRow?.logo_filename && settingsRow?.logo_mime) {
        const logoName = path.basename(String(settingsRow.logo_filename));
        const logoPath = path.resolve(BRANDING_DIR, logoName);
        if (logoPath.startsWith(BRANDING_DIR + path.sep) && fs.existsSync(logoPath)) {
          logoFile = {
            filename: logoName,
            mimeType: String(settingsRow.logo_mime),
            base64: fs.readFileSync(logoPath).toString('base64'),
          };
        }
      }

      const applicants = db.prepare(`SELECT * FROM applicants ORDER BY id ASC`).all();
      const users = db.prepare(`SELECT * FROM users ORDER BY id ASC`).all();
      const docRows = db.prepare(`SELECT * FROM documents ORDER BY id ASC`).all() as Array<
        Record<string, unknown>
      >;
      const documents = docRows.map((d) => {
        const safeName = path.basename(String(d.stored_name || ''));
        const filePath = path.resolve(UPLOAD_DIR, safeName);
        let fileBase64: string | null = null;
        if (filePath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(filePath)) {
          fileBase64 = fs.readFileSync(filePath).toString('base64');
        }
        return {
          ...d,
          fileBase64,
        };
      });
      const statusHistory = db.prepare(`SELECT * FROM status_history ORDER BY id ASC`).all();
      const announcements = db.prepare(`SELECT * FROM announcements ORDER BY id ASC`).all();
      const activityLogs = db.prepare(`SELECT * FROM activity_logs ORDER BY id ASC`).all();

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'BACKUP_DATA',
        targetType: 'DATABASE',
        targetId: 'full_backup',
        detail: `Panitia mengunduh backup penuh (${applicants.length} pendaftar, ${documents.length} berkas).`,
        ipAddress: req.ip,
      });

      const stamp = new Date().toISOString().slice(0, 10);
      const bundle = {
        format: 'PMB_ALMAARIF_BACKUP_V1',
        exportedAt: new Date().toISOString(),
        exportedBy: req.authUser!.username,
        schoolSettings: settingsRow || null,
        logoFile,
        applicants,
        users,
        documents,
        statusHistory,
        announcements,
        activityLogs,
      };

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Backup_PMB_2027_2028_${stamp}.json"`
      );
      res.send(JSON.stringify(bundle, null, 2));
    }
  );

  // Panitia Restore Data (Atomic Transaction + File Validation)
  router.post(
    '/panitia/restore',
    requireAuth,
    requireRole(['PANITIA']),
    restoreUpload.single('backup'),
    (req: AuthenticatedRequest, res) => {
      let payload: Record<string, unknown>;
      try {
        if (req.file) {
          payload = JSON.parse(req.file.buffer.toString('utf8')) as Record<string, unknown>;
        } else if (req.body && typeof req.body === 'object') {
          payload = req.body as Record<string, unknown>;
        } else {
          res.status(400).json({ error: 'Berkas backup belum dipilih atau format tidak valid.' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'File backup bukan JSON yang valid atau rusak.' });
        return;
      }

      if (payload.format !== 'PMB_ALMAARIF_BACKUP_V1') {
        res.status(400).json({
          error: 'Format berkas backup tidak dikenali. Gunakan file hasil Backup PMB resmi.',
        });
        return;
      }

      const applicants = payload.applicants;
      const users = payload.users;
      const documents = payload.documents;
      const statusHistory = payload.statusHistory;
      const announcements = payload.announcements;
      const activityLogs = Array.isArray(payload.activityLogs) ? payload.activityLogs : [];

      if (
        !Array.isArray(applicants) ||
        !Array.isArray(users) ||
        !Array.isArray(documents) ||
        !Array.isArray(statusHistory) ||
        !Array.isArray(announcements)
      ) {
        res.status(400).json({ error: 'Struktur data backup tidak lengkap.' });
        return;
      }

      // Validate core records before touching DB or files
      for (const app of applicants) {
        if (
          !app ||
          typeof app !== 'object' ||
          !app.registration_number ||
          !/^\d{16}$/.test(String(app.nik || '')) ||
          !app.full_name ||
          !VALID_STATUSES.has(String(app.status || ''))
        ) {
          res.status(400).json({ error: 'Terdapat data pendaftar tidak valid dalam berkas backup.' });
          return;
        }
      }

      for (const u of users) {
        if (
          !u ||
          typeof u !== 'object' ||
          !u.username ||
          !u.password_hash ||
          (u.role !== 'PESERTA' && u.role !== 'PANITIA')
        ) {
          res.status(400).json({ error: 'Terdapat data akun pengguna tidak valid dalam berkas backup.' });
          return;
        }
      }

      const writtenDocFiles: string[] = [];
      let writtenLogoFile: string | null = null;

      try {
        // Prepare logo file safely if present
        const rawLogo = payload.logoFile as
          | { filename?: string; mimeType?: string; base64?: string }
          | null
          | undefined;
        let restoredLogoFilename: string | null = null;
        let restoredLogoMime: string | null = null;

        if (rawLogo?.base64 && (rawLogo.mimeType === 'image/png' || rawLogo.mimeType === 'image/jpeg')) {
          const buf = Buffer.from(String(rawLogo.base64), 'base64');
          if (buf.length > 0 && buf.length <= MAX_UPLOAD_BYTES && safeMagicBytesCheck(buf, rawLogo.mimeType)) {
            const ext = rawLogo.mimeType === 'image/png' ? '.png' : '.jpg';
            const safeLogoName = `logo_${crypto.randomUUID()}${ext}`;
            const logoTarget = path.resolve(BRANDING_DIR, safeLogoName);
            if (!logoTarget.startsWith(BRANDING_DIR + path.sep)) {
              throw new Error('Path logo tidak valid.');
            }
            fs.writeFileSync(logoTarget, buf);
            writtenLogoFile = logoTarget;
            restoredLogoFilename = safeLogoName;
            restoredLogoMime = rawLogo.mimeType;
          }
        }

        // Prepare uploaded documents safely
        const preparedDocs: Array<{
          row: Record<string, unknown>;
          storedName: string;
        }> = [];
        for (const doc of documents) {
          if (!doc || typeof doc !== 'object') continue;
          const d = doc as Record<string, unknown>;
          const mime = String(d.mime_type || '');
          const ext =
            mime === 'application/pdf' ? '.pdf' : mime === 'image/png' ? '.png' : '.jpg';
          const newStoredName = `${Number(d.applicant_id)}_${String(d.doc_type)}_${crypto.randomUUID()}${ext}`;
          const targetPath = path.resolve(UPLOAD_DIR, newStoredName);
          if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
            throw new Error('Path dokumen tidak valid.');
          }
          if (typeof d.fileBase64 === 'string' && d.fileBase64.length > 0) {
            const buf = Buffer.from(d.fileBase64, 'base64');
            if (ALLOWED_MIME_TYPES.has(mime) && safeMagicBytesCheck(buf, mime)) {
              fs.writeFileSync(targetPath, buf);
              writtenDocFiles.push(targetPath);
              preparedDocs.push({ row: d, storedName: newStoredName });
            }
          }
        }

        const currentSessionRow = req.sessionToken
          ? (db
              .prepare(`SELECT token, csrf_token, expires_at FROM sessions WHERE token = ?`)
              .get(req.sessionToken) as
              | { token: string; csrf_token: string; expires_at: string }
              | undefined)
          : undefined;
        const currentAdminRow = db
          .prepare(`SELECT * FROM users WHERE id = ?`)
          .get(req.authUser!.id) as Record<string, unknown> | undefined;

        const oldDocRows = db
          .prepare(`SELECT stored_name FROM documents`)
          .all() as Array<{ stored_name: string }>;
        const oldLogoRow = db
          .prepare(`SELECT logo_filename FROM school_settings WHERE id = 1`)
          .get() as { logo_filename: string | null } | undefined;

        db.transaction(() => {
          db.prepare(`DELETE FROM status_history`).run();
          db.prepare(`DELETE FROM documents`).run();
          db.prepare(`DELETE FROM announcements`).run();
          db.prepare(`DELETE FROM activity_logs`).run();
          db.prepare(`DELETE FROM sessions`).run();
          db.prepare(`DELETE FROM users`).run();
          db.prepare(`DELETE FROM applicants`).run();

          const insertApp = db.prepare(`
            INSERT INTO applicants (
              id, registration_number, nik, full_name, birth_place, birth_date,
              address, previous_school, whatsapp, status, is_locked,
              completion_percentage, declaration_accepted, revision_note, committee_note,
              biodata_json, submitted_at, verified_at, decided_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          for (const a of applicants as Array<Record<string, unknown>>) {
            insertApp.run(
              Number(a.id),
              String(a.registration_number),
              String(a.nik),
              String(a.full_name),
              String(a.birth_place || ''),
              String(a.birth_date || ''),
              String(a.address || ''),
              String(a.previous_school || ''),
              String(a.whatsapp || ''),
              String(a.status),
              Number(a.is_locked || 0),
              Number(a.completion_percentage || 0),
              Number(a.declaration_accepted || 0),
              a.revision_note ? String(a.revision_note) : null,
              a.committee_note ? String(a.committee_note) : null,
              typeof a.biodata_json === 'string' ? a.biodata_json : JSON.stringify(a.biodata_json || {}),
              a.submitted_at ? String(a.submitted_at) : null,
              a.verified_at ? String(a.verified_at) : null,
              a.decided_at ? String(a.decided_at) : null,
              String(a.created_at || new Date().toISOString()),
              String(a.updated_at || new Date().toISOString())
            );
          }

          const insertUser = db.prepare(`
            INSERT INTO users (
              id, username, password_hash, role, full_name, must_change_password, applicant_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          for (const u of users as Array<Record<string, unknown>>) {
            insertUser.run(
              Number(u.id),
              String(u.username),
              String(u.password_hash),
              String(u.role),
              String(u.full_name),
              Number(u.must_change_password || 0),
              u.applicant_id ? Number(u.applicant_id) : null,
              String(u.created_at || new Date().toISOString()),
              String(u.updated_at || new Date().toISOString())
            );
          }

          const insertDoc = db.prepare(`
            INSERT INTO documents (id, applicant_id, doc_type, original_name, stored_name, mime_type, file_size, uploaded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const item of preparedDocs) {
            const d = item.row;
            insertDoc.run(
              Number(d.id),
              Number(d.applicant_id),
              String(d.doc_type),
              String(d.original_name),
              item.storedName,
              String(d.mime_type),
              Number(d.file_size || 0),
              String(d.uploaded_at || new Date().toISOString())
            );
          }

          const insertHistory = db.prepare(`
            INSERT INTO status_history (
              id, applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const h of statusHistory as Array<Record<string, unknown>>) {
            insertHistory.run(
              Number(h.id),
              Number(h.applicant_id),
              h.from_status ? String(h.from_status) : null,
              String(h.to_status),
              h.note ? String(h.note) : null,
              h.changed_by_user_id ? Number(h.changed_by_user_id) : null,
              String(h.changed_by_name || 'Panitia'),
              String(h.changed_by_role || 'PANITIA'),
              String(h.created_at || new Date().toISOString())
            );
          }

          const insertAnn = db.prepare(`
            INSERT INTO announcements (id, title, content, category, is_active, created_by_name, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const ann of announcements as Array<Record<string, unknown>>) {
            insertAnn.run(
              Number(ann.id),
              String(ann.title),
              String(ann.content),
              String(ann.category || 'Informasi'),
              Number(ann.is_active ?? 1),
              String(ann.created_by_name || 'Panitia PMB'),
              String(ann.created_at || new Date().toISOString()),
              String(ann.updated_at || new Date().toISOString())
            );
          }

          const insertLog = db.prepare(`
            INSERT INTO activity_logs (id, user_id, username, role, action, target_type, target_id, detail, ip_address, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const l of activityLogs as Array<Record<string, unknown>>) {
            insertLog.run(
              Number(l.id),
              l.user_id ? Number(l.user_id) : null,
              String(l.username || ''),
              String(l.role || ''),
              String(l.action || ''),
              String(l.target_type || ''),
              String(l.target_id || ''),
              String(l.detail || ''),
              l.ip_address ? String(l.ip_address) : null,
              String(l.created_at || new Date().toISOString())
            );
          }

          const rawSettings = payload.schoolSettings as Record<string, unknown> | null | undefined;
          if (rawSettings && typeof rawSettings === 'object') {
            db.prepare(
              `UPDATE school_settings SET
                school_name = ?, subtitle = ?, address = ?,
                logo_filename = ?, logo_mime = ?, logo_version = logo_version + 1,
                updated_at = datetime('now')
               WHERE id = 1`
            ).run(
              cleanString(rawSettings.school_name, 120) || 'MI Almaarif 06 Toyomarto',
              cleanString(rawSettings.subtitle, 200) ||
                'Sistem Penerimaan Murid Baru (PMB) Tahun Pelajaran 2027/2028',
              cleanString(rawSettings.address, 250) ||
                'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153',
              restoredLogoFilename,
              restoredLogoMime
            );
          }

          // Re-bind active Panitia session so administrator stays logged in seamlessly
          let activeUser = db
            .prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND role = 'PANITIA'`)
            .get(req.authUser!.username) as { id: number } | undefined;

          if (!activeUser) {
            activeUser = db
              .prepare(`SELECT id FROM users WHERE role = 'PANITIA' ORDER BY id ASC LIMIT 1`)
              .get() as { id: number } | undefined;
          }

          if (!activeUser && currentAdminRow) {
            const ins = db
              .prepare(
                `INSERT INTO users (username, password_hash, role, full_name, must_change_password, applicant_id)
                 VALUES (?, ?, 'PANITIA', ?, 0, NULL)`
              )
              .run(
                String(currentAdminRow.username),
                String(currentAdminRow.password_hash),
                String(currentAdminRow.full_name)
              );
            activeUser = { id: Number(ins.lastInsertRowid) };
          }

          if (currentSessionRow && activeUser) {
            db.prepare(
              `INSERT INTO sessions (token, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)`
            ).run(
              currentSessionRow.token,
              activeUser.id,
              currentSessionRow.csrf_token,
              currentSessionRow.expires_at
            );
          }

          logActivity({
            userId: activeUser?.id ?? null,
            username: req.authUser!.username,
            role: 'PANITIA',
            action: 'RESTORE_DATA',
            targetType: 'DATABASE',
            targetId: 'full_restore',
            detail: `Memulihkan database dari backup (${applicants.length} pendaftar, ${preparedDocs.length} berkas, ${announcements.length} pengumuman).`,
            ipAddress: req.ip,
          });
        })();

        // Remove superseded physical files
        for (const oldDoc of oldDocRows) {
          const p = path.resolve(UPLOAD_DIR, path.basename(oldDoc.stored_name));
          if (p.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(p)) {
            fs.unlinkSync(p);
          }
        }
        if (oldLogoRow?.logo_filename) {
          const oldLogoPath = path.resolve(BRANDING_DIR, path.basename(oldLogoRow.logo_filename));
          if (oldLogoPath.startsWith(BRANDING_DIR + path.sep) && fs.existsSync(oldLogoPath)) {
            fs.unlinkSync(oldLogoPath);
          }
        }

        res.json({
          ok: true,
          settings: getSchoolSettings(),
          summary: {
            applicants: applicants.length,
            documents: preparedDocs.length,
            announcements: announcements.length,
          },
        });
      } catch (err) {
        // Roll back newly written files if transaction failed
        for (const fp of writtenDocFiles) {
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
        }
        if (writtenLogoFile && fs.existsSync(writtenLogoFile)) {
          fs.unlinkSync(writtenLogoFile);
        }
        res.status(400).json({
          error:
            err instanceof Error
              ? `Gagal memulihkan data backup: ${err.message}`
              : 'Gagal memulihkan data backup.',
        });
      }
    }
  );

  // Panitia User Management (View all user accounts + participant recovery passwords, Add users, Reset password, Delete)
  router.get('/panitia/users', requireAuth, requireRole(['PANITIA']), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.role, u.full_name, u.must_change_password,
                u.applicant_id, u.access_password, u.created_at, u.updated_at,
                a.registration_number
         FROM users u
         LEFT JOIN applicants a ON a.id = u.applicant_id
         ORDER BY u.role ASC, u.id DESC`
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      users: rows.map((r) => ({
        id: Number(r.id),
        username: String(r.username),
        role: String(r.role) as 'PESERTA' | 'PANITIA',
        fullName: String(r.full_name),
        mustChangePassword: Number(r.must_change_password) === 1,
        applicantId: r.applicant_id ? Number(r.applicant_id) : null,
        registrationNumber: r.registration_number ? String(r.registration_number) : null,
        accessPassword: decryptAccessSecret(r.access_password ? String(r.access_password) : null),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
    });
  });

  router.post('/panitia/users', requireAuth, requireRole(['PANITIA']), (req: AuthenticatedRequest, res) => {
    const role = req.body?.role === 'PESERTA' ? 'PESERTA' : 'PANITIA';
    const fullName = cleanString(req.body?.fullName, 120);
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!fullName || fullName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap pengguna wajib diisi.' });
      return;
    }

    if (role === 'PANITIA') {
      const username = cleanString(req.body?.username, 50).toLowerCase();
      if (!/^[a-z0-9._-]{4,30}$/.test(username)) {
        res.status(400).json({
          error: 'Username panitia harus 4–30 karakter huruf kecil, angka, titik, atau garis bawah.',
        });
        return;
      }
      if (rawPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi pengguna minimal 6 karakter.' });
        return;
      }

      const dup = db
        .prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?)`)
        .get(username);
      if (dup) {
        res.status(409).json({ error: 'Username sudah terdaftar. Gunakan username lain.' });
        return;
      }

      const hash = hashPassword(rawPassword);
      const enc = encryptAccessSecret(rawPassword);

      const userId = db.transaction(() => {
        const ins = db
          .prepare(
            `INSERT INTO users (username, password_hash, access_password, role, full_name, must_change_password, applicant_id)
             VALUES (?, ?, ?, 'PANITIA', ?, 0, NULL)`
          )
          .run(username, hash, enc, fullName);
        const id = Number(ins.lastInsertRowid);
        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'TAMBAH_PENGGUNA',
          targetType: 'USER',
          targetId: username,
          detail: `Menambahkan akun Panitia baru (${fullName} / ${username}).`,
          ipAddress: req.ip,
        });
        return id;
      })();

      res.status(201).json({
        user: {
          id: userId,
          username,
          role: 'PANITIA',
          fullName,
          mustChangePassword: false,
          applicantId: null,
          registrationNumber: null,
          accessPassword: rawPassword,
        },
      });
      return;
    }

    // Role === PESERTA: requires applicant fields + optional custom password
    const birthPlace = cleanString(req.body?.birthPlace, 80);
    const birthDate = cleanString(req.body?.birthDate, 20);
    const nik = cleanString(req.body?.nik, 20).replace(/\D/g, '');
    const address = cleanString(req.body?.address, 250);
    const previousSchool = cleanString(req.body?.previousSchool, 120);
    const whatsapp = normalizePhone(cleanString(req.body?.whatsapp, 20));

    if (!birthPlace || !birthDate || !nik || !address || !previousSchool || !whatsapp) {
      res.status(400).json({
        error: 'Untuk pengguna Peserta, lengkapi TTL, NIK (16 digit), alamat, asal sekolah, dan WhatsApp.',
      });
      return;
    }
    if (!/^\d{16}$/.test(nik)) {
      res.status(400).json({ error: 'NIK calon murid harus tepat 16 digit angka.' });
      return;
    }
    const existingNik = db.prepare(`SELECT id FROM applicants WHERE nik = ?`).get(nik);
    if (existingNik) {
      res.status(409).json({ error: 'NIK calon murid sudah terdaftar pada sistem.' });
      return;
    }

    const plainPassword = rawPassword.trim().length >= 6 ? rawPassword : generateSecurePassword(10);
    const mustChange = rawPassword.trim().length >= 6 ? 0 : 1;
    const pwdHash = hashPassword(plainPassword);
    const encAccess = encryptAccessSecret(plainPassword);

    const initialBiodata = createEmptyBiodata({
      fullName,
      nik,
      birthPlace,
      birthDate,
      address,
      previousSchool,
      whatsapp,
    });
    const checklist = evaluateChecklist(initialBiodata, []);

    const created = db.transaction(() => {
      const latest = db
        .prepare(`SELECT registration_number FROM applicants ORDER BY id DESC LIMIT 1`)
        .get() as { registration_number: string } | undefined;
      let nextSeq = 1;
      if (latest?.registration_number) {
        const parsed = parseInt(latest.registration_number.split('-')[2] || '0', 10);
        if (!Number.isNaN(parsed)) nextSeq = parsed + 1;
      }
      const registrationNumber = `PMB-2027-${String(nextSeq).padStart(4, '0')}`;

      const insertApp = db
        .prepare(
          `INSERT INTO applicants (
            registration_number, nik, full_name, birth_place, birth_date,
            address, previous_school, whatsapp, status, is_locked,
            completion_percentage, biodata_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 0, ?, ?)`
        )
        .run(
          registrationNumber,
          nik,
          fullName,
          birthPlace,
          birthDate,
          address,
          previousSchool,
          whatsapp,
          checklist.completionPercentage,
          JSON.stringify(initialBiodata)
        );
      const applicantId = Number(insertApp.lastInsertRowid);

      const insertUser = db
        .prepare(
          `INSERT INTO users (username, password_hash, access_password, role, full_name, must_change_password, applicant_id)
           VALUES (?, ?, ?, 'PESERTA', ?, ?, ?)`
        )
        .run(registrationNumber, pwdHash, encAccess, fullName, mustChange, applicantId);

      db.prepare(
        `INSERT INTO status_history (
          applicant_id, from_status, to_status, note, changed_by_user_id, changed_by_name, changed_by_role
        ) VALUES (?, NULL, 'DRAFT', ?, ?, ?, 'PANITIA')`
      ).run(
        applicantId,
        'Akun peserta dibuat oleh Panitia melalui menu Kelola Pengguna.',
        req.authUser!.id,
        req.authUser!.fullName
      );

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'TAMBAH_PENGGUNA',
        targetType: 'USER',
        targetId: registrationNumber,
        detail: `Menambahkan akun Peserta baru untuk ${fullName} (${registrationNumber}).`,
        ipAddress: req.ip,
      });

      return {
        userId: Number(insertUser.lastInsertRowid),
        applicantId,
        registrationNumber,
      };
    })();

    res.status(201).json({
      user: {
        id: created.userId,
        username: created.registrationNumber,
        role: 'PESERTA',
        fullName,
        mustChangePassword: mustChange === 1,
        applicantId: created.applicantId,
        registrationNumber: created.registrationNumber,
        accessPassword: plainPassword,
      },
    });
  });

  router.post(
    '/panitia/users/:id/reset-password',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const targetId = Number(req.params.id);
      const customPwd = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      const row = db
        .prepare(`SELECT id, username, role, full_name FROM users WHERE id = ?`)
        .get(targetId) as { id: number; username: string; role: string; full_name: string } | undefined;

      if (!row) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      if (customPwd && customPwd.length < 6) {
        res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        return;
      }

      const newPlain = customPwd ? customPwd : generateSecurePassword(10);
      const newHash = hashPassword(newPlain);
      const newEnc = encryptAccessSecret(newPlain);

      db.prepare(
        `UPDATE users SET password_hash = ?, access_password = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(newHash, newEnc, targetId);

      logActivity({
        userId: req.authUser!.id,
        username: req.authUser!.username,
        role: 'PANITIA',
        action: 'RESET_PASSWORD_PENGGUNA',
        targetType: 'USER',
        targetId: row.username,
        detail: `Mengatur ulang kata sandi akun ${row.username} (${row.full_name}).`,
        ipAddress: req.ip,
      });

      res.json({
        ok: true,
        username: row.username,
        accessPassword: newPlain,
      });
    }
  );

  router.delete(
    '/panitia/users/:id',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const targetId = Number(req.params.id);
      if (targetId === req.authUser!.id) {
        res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan login.' });
        return;
      }

      const row = db
        .prepare(`SELECT id, username, role, full_name FROM users WHERE id = ?`)
        .get(targetId) as { id: number; username: string; role: string; full_name: string } | undefined;

      if (!row) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      if (row.role === 'PANITIA') {
        const cnt = db
          .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'PANITIA'`)
          .get() as { cnt: number };
        if (cnt.cnt <= 1) {
          res.status(400).json({ error: 'Minimal harus terdapat satu akun Panitia aktif.' });
          return;
        }
      }

      db.transaction(() => {
        db.prepare(`DELETE FROM users WHERE id = ?`).run(targetId);
        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'HAPUS_PENGGUNA',
          targetType: 'USER',
          targetId: row.username,
          detail: `Menghapus akun pengguna ${row.username} (${row.role}).`,
          ipAddress: req.ip,
        });
      })();

      res.json({ ok: true });
    }
  );

  // Import synced non-credential data from Firebase Firestore back into local server DB
  router.post(
    '/panitia/import-cloud',
    requireAuth,
    requireRole(['PANITIA']),
    (req: AuthenticatedRequest, res) => {
      const cloudSettings = req.body?.schoolSettings as
        | { schoolName?: string; subtitle?: string; address?: string }
        | undefined;
      const cloudAnnouncements = Array.isArray(req.body?.announcements)
        ? (req.body.announcements as Array<Record<string, unknown>>)
        : [];
      const cloudApplicants = Array.isArray(req.body?.applicants)
        ? (req.body.applicants as Array<Record<string, unknown>>)
        : [];

      let importedApplicants = 0;
      let importedAnnouncements = 0;

      db.transaction(() => {
        if (cloudSettings?.schoolName && cloudSettings?.subtitle && cloudSettings?.address) {
          db.prepare(
            `UPDATE school_settings SET school_name = ?, subtitle = ?, address = ?, updated_at = datetime('now') WHERE id = 1`
          ).run(
            cleanString(cloudSettings.schoolName, 120),
            cleanString(cloudSettings.subtitle, 200),
            cleanString(cloudSettings.address, 250)
          );
        }

        for (const app of cloudApplicants) {
          const regNum = cleanString(app.registrationNumber, 30);
          const nik = cleanString(app.nik, 20).replace(/\D/g, '');
          const fullName = cleanString(app.fullName, 120);
          if (!regNum || !/^\d{16}$/.test(nik) || !fullName) continue;

          const status = VALID_STATUSES.has(String(app.status || ''))
            ? String(app.status)
            : 'DRAFT';
          const biodataJson = JSON.stringify(
            app.biodata && typeof app.biodata === 'object'
              ? app.biodata
              : createEmptyBiodata({ fullName, nik })
          );

          const existing = db
            .prepare(`SELECT id FROM applicants WHERE registration_number = ?`)
            .get(regNum) as { id: number } | undefined;

          if (existing) {
            db.prepare(
              `UPDATE applicants SET
                nik = ?, full_name = ?, birth_place = ?, birth_date = ?,
                address = ?, previous_school = ?, whatsapp = ?, status = ?,
                is_locked = ?, completion_percentage = ?, declaration_accepted = ?,
                revision_note = ?, committee_note = ?, biodata_json = ?, updated_at = datetime('now')
               WHERE id = ?`
            ).run(
              nik,
              fullName,
              cleanString(app.birthPlace, 80),
              cleanString(app.birthDate, 20),
              cleanString(app.address, 250),
              cleanString(app.previousSchool, 120),
              cleanString(app.whatsapp, 20),
              status,
              app.isLocked ? 1 : 0,
              Number(app.completionPercentage || 0),
              app.declarationAccepted ? 1 : 0,
              app.revisionNote ? cleanString(app.revisionNote, 500) : null,
              app.committeeNote ? cleanString(app.committeeNote, 500) : null,
              biodataJson,
              existing.id
            );
          } else {
            const dupNik = db.prepare(`SELECT id FROM applicants WHERE nik = ?`).get(nik);
            if (dupNik) continue;

            const ins = db
              .prepare(
                `INSERT INTO applicants (
                  registration_number, nik, full_name, birth_place, birth_date,
                  address, previous_school, whatsapp, status, is_locked,
                  completion_percentage, declaration_accepted, revision_note, committee_note, biodata_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .run(
                regNum,
                nik,
                fullName,
                cleanString(app.birthPlace, 80),
                cleanString(app.birthDate, 20),
                cleanString(app.address, 250),
                cleanString(app.previousSchool, 120),
                cleanString(app.whatsapp, 20),
                status,
                app.isLocked ? 1 : 0,
                Number(app.completionPercentage || 0),
                app.declarationAccepted ? 1 : 0,
                app.revisionNote ? cleanString(app.revisionNote, 500) : null,
                app.committeeNote ? cleanString(app.committeeNote, 500) : null,
                biodataJson
              );
            const appId = Number(ins.lastInsertRowid);

            // Provision account if absent
            const existingUser = db
              .prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?)`)
              .get(regNum);
            if (!existingUser) {
              const pwd = generateSecurePassword(10);
              db.prepare(
                `INSERT INTO users (username, password_hash, access_password, role, full_name, must_change_password, applicant_id)
                 VALUES (?, ?, ?, 'PESERTA', ?, 1, ?)`
              ).run(regNum, hashPassword(pwd), encryptAccessSecret(pwd), fullName, appId);
            }
          }
          importedApplicants += 1;
        }

        for (const ann of cloudAnnouncements) {
          const title = cleanString(ann.title, 160);
          const content = cleanString(ann.content, 1500);
          if (!title || !content) continue;
          const existingAnn = db
            .prepare(`SELECT id FROM announcements WHERE title = ?`)
            .get(title) as { id: number } | undefined;
          if (existingAnn) {
            db.prepare(
              `UPDATE announcements SET content = ?, category = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`
            ).run(
              content,
              cleanString(ann.category, 40) || 'Informasi',
              ann.isActive === false ? 0 : 1,
              existingAnn.id
            );
          } else {
            db.prepare(
              `INSERT INTO announcements (title, content, category, is_active, created_by_name)
               VALUES (?, ?, ?, ?, ?)`
            ).run(
              title,
              content,
              cleanString(ann.category, 40) || 'Informasi',
              ann.isActive === false ? 0 : 1,
              cleanString(ann.createdByName, 120) || 'Panitia PMB'
            );
          }
          importedAnnouncements += 1;
        }

        logActivity({
          userId: req.authUser!.id,
          username: req.authUser!.username,
          role: 'PANITIA',
          action: 'IMPOR_FIREBASE',
          targetType: 'DATABASE',
          targetId: 'firestore_sync',
          detail: `Menarik data dari Firebase Firestore (${importedApplicants} pendaftar, ${importedAnnouncements} pengumuman).`,
          ipAddress: req.ip,
        });
      })();

      res.json({
        ok: true,
        settings: getSchoolSettings(),
        summary: {
          applicants: importedApplicants,
          announcements: importedAnnouncements,
        },
      });
    }
  );

  // Multer & general API error handler
  router.use(
    (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'Ukuran berkas melebihi batas maksimal yang diizinkan.' });
          return;
        }
        res.status(400).json({ error: `Gagal mengunggah berkas: ${err.message}` });
        return;
      }
      if (err) {
        const message =
          err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
        res.status(500).json({ error: message });
        return;
      }
      next();
    }
  );

  return router;
}

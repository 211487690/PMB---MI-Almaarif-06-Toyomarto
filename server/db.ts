import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { encryptAccessSecret } from './security.ts';

function ensureWritableDir(primary: string, fallback: string): string {
  for (const candidate of [primary, fallback]) {
    try {
      if (!fs.existsSync(candidate)) {
        fs.mkdirSync(candidate, { recursive: true });
      }
      const probe = path.join(candidate, `.write_probe_${process.pid}`);
      fs.writeFileSync(probe, 'ok');
      fs.unlinkSync(probe);
      return candidate;
    } catch {
      // Try next candidate
    }
  }
  return fallback;
}

const FALLBACK_BASE = path.join(os.tmpdir(), 'pmb-almaarif-06');
const PRIMARY_DATA_DIR = path.resolve(process.cwd(), 'data');
const PRIMARY_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

export const DATA_DIR = ensureWritableDir(PRIMARY_DATA_DIR, path.join(FALLBACK_BASE, 'data'));
export const UPLOAD_DIR = ensureWritableDir(PRIMARY_UPLOAD_DIR, path.join(FALLBACK_BASE, 'uploads'));
export const BRANDING_DIR = ensureWritableDir(
  path.join(UPLOAD_DIR, 'branding'),
  path.join(FALLBACK_BASE, 'uploads', 'branding')
);

let DB_PATH = path.join(DATA_DIR, 'spmb.db');
try {
  if (fs.existsSync(DB_PATH)) {
    fs.accessSync(DB_PATH, fs.constants.R_OK | fs.constants.W_OK);
  }
} catch {
  const tmpData = path.join(FALLBACK_BASE, 'data');
  if (!fs.existsSync(tmpData)) {
    fs.mkdirSync(tmpData, { recursive: true });
  }
  const tmpDb = path.join(tmpData, 'spmb.db');
  if (fs.existsSync(DB_PATH) && !fs.existsSync(tmpDb)) {
    fs.copyFileSync(DB_PATH, tmpDb);
  }
  DB_PATH = tmpDb;
}

export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS applicants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_number TEXT NOT NULL UNIQUE,
      nik TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      birth_place TEXT NOT NULL,
      birth_date TEXT NOT NULL,
      address TEXT NOT NULL,
      previous_school TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      is_locked INTEGER NOT NULL DEFAULT 0,
      completion_percentage INTEGER NOT NULL DEFAULT 0,
      declaration_accepted INTEGER NOT NULL DEFAULT 0,
      revision_note TEXT,
      committee_note TEXT,
      biodata_json TEXT NOT NULL,
      submitted_at TEXT,
      verified_at TEXT,
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      access_password TEXT,
      role TEXT NOT NULL CHECK(role IN ('PESERTA', 'PANITIA')),
      full_name TEXT NOT NULL,
      must_change_password INTEGER NOT NULL DEFAULT 1,
      applicant_id INTEGER REFERENCES applicants(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      applicant_id INTEGER NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
      doc_type TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(applicant_id, doc_type)
    );

    CREATE TABLE IF NOT EXISTS status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      applicant_id INTEGER NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      note TEXT,
      changed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      changed_by_name TEXT NOT NULL,
      changed_by_role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Informasi',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      username TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      detail TEXT NOT NULL,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS csrf_tokens (
      token TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS school_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      school_name TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      address TEXT NOT NULL,
      logo_filename TEXT,
      logo_mime TEXT,
      logo_version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const settingsRow = db.prepare('SELECT id, subtitle FROM school_settings WHERE id = 1').get() as
    | { id: number; subtitle: string }
    | undefined;
  if (!settingsRow) {
    db.prepare(
      `INSERT INTO school_settings (id, school_name, subtitle, address, logo_filename, logo_mime, logo_version)
       VALUES (1, ?, ?, ?, NULL, NULL, 1)`
    ).run(
      'MI Almaarif 06 Toyomarto',
      'Sistem Penerimaan Murid Baru (PMB) Tahun Pelajaran 2027/2028',
      'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153'
    );
  } else if (settingsRow.subtitle.includes('(SPMB)')) {
    db.prepare(`UPDATE school_settings SET subtitle = ? WHERE id = 1`).run(
      settingsRow.subtitle.replace(/SPMB/g, 'PMB')
    );
  }

  const userCols = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'access_password')) {
    db.exec(`ALTER TABLE users ADD COLUMN access_password TEXT`);
  }

  // Ensure default admin account exists (username: admin, default password: admin123)
  const panitiaCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'PANITIA'`)
    .get() as { cnt: number };
  if (panitiaCount.cnt === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    const enc = encryptAccessSecret('admin123');
    db.prepare(
      `INSERT INTO users (username, password_hash, access_password, role, full_name, must_change_password, applicant_id)
       VALUES ('admin', ?, ?, 'PANITIA', 'Administrator Panitia PMB', 0, NULL)`
    ).run(hash, enc);
  } else {
    const seededAdmin = db
      .prepare(`SELECT id, password_hash, access_password FROM users WHERE username = 'admin'`)
      .get() as { id: number; password_hash: string; access_password: string | null } | undefined;
    if (seededAdmin && !seededAdmin.access_password && bcrypt.compareSync('admin123', seededAdmin.password_hash)) {
      db.prepare(`UPDATE users SET access_password = ? WHERE id = ?`).run(
        encryptAccessSecret('admin123'),
        seededAdmin.id
      );
    }
  }

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM announcements').get() as { cnt: number };
  if (countRow.cnt === 0) {
    const insertAnnouncement = db.prepare(`
      INSERT INTO announcements (title, content, category, is_active, created_by_name)
      VALUES (?, ?, ?, 1, ?)
    `);
    insertAnnouncement.run(
      'Jadwal Penerimaan Murid Baru Gelombang I Tahun 2027/2028',
      'Pendaftaran awal dibuka secara daring melalui portal PMB MI Almaarif 06 Toyomarto. Setelah mendapatkan nomor pendaftaran dan kata sandi sementara, wali murid dimohon segera masuk ke dasbor peserta untuk mengganti kata sandi dan melengkapi biodata serta mengunggah berkas persyaratan sebelum batas akhir verifikasi.',
      'Jadwal',
      'Panitia PMB 2027/2028'
    );
    insertAnnouncement.run(
      'Kelengkapan Dokumen Persyaratan Wajib',
      'Pastikan hasil pindai atau foto Akta Kelahiran, Kartu Keluarga (KK), Pas Foto 3x4 berlatar belakang polos, dan KTP Orang Tua/Wali terlihat jelas dan tidak terpotong. Berkas berformat PDF, JPG, atau PNG maksimal 5 MB per dokumen.',
      'Persyaratan',
      'Panitia PMB 2027/2028'
    );
  } else {
    db.prepare(`UPDATE announcements SET content = REPLACE(content, 'SPMB', 'PMB') WHERE content LIKE '%SPMB%'`).run();
  }
}

export function logActivity(params: {
  userId?: number | null;
  username: string;
  role: string;
  action: string;
  targetType: string;
  targetId: string | number;
  detail: string;
  ipAddress?: string;
}): void {
  db.prepare(`
    INSERT INTO activity_logs (user_id, username, role, action, target_type, target_id, detail, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.userId ?? null,
    params.username,
    params.role,
    params.action,
    params.targetType,
    String(params.targetId),
    params.detail,
    params.ipAddress ?? null
  );
}

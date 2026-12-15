import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type {
  ActivityLogItem,
  AnnouncementItem,
  ApplicantRecord,
  SchoolSettings,
} from '../types/spmb';
import { handleFirestoreError, OperationType } from './firestoreErrors';

function trimStr(value: unknown, max: number, fallback = ''): string {
  const s = typeof value === 'string' ? value.trim() : '';
  return (s || fallback).slice(0, max);
}

function normalizeWhatsappForRule(raw: string): string {
  const cleaned = raw.replace(/[^+0-9]/g, '').slice(0, 20);
  if (cleaned.length >= 9 && /^[+0-9]{9,20}$/.test(cleaned)) {
    return cleaned;
  }
  return '08000000000';
}

function normalizeBirthDateForRule(raw: string): string {
  const s = trimStr(raw, 10);
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)) return s;
  return '2020-01-01';
}

function normalizeCategory(raw: string): 'Informasi' | 'Jadwal' | 'Persyaratan' | 'Hasil Seleksi' {
  if (raw === 'Jadwal' || raw === 'Persyaratan' || raw === 'Hasil Seleksi') {
    return raw;
  }
  return 'Informasi';
}

export async function ensureAdminRecord(user: User): Promise<void> {
  const path = `admins/${user.uid}`;
  const ref = doc(db, 'admins', user.uid);
  try {
    const snap = await getDoc(ref);
    const email = trimStr(user.email, 160, 'admin@madrasah.sch.id');
    const fullName = trimStr(user.displayName, 120, 'Panitia PMB');
    if (snap.exists()) {
      await updateDoc(ref, {
        email,
        fullName,
        role: 'PANITIA',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        email,
        fullName,
        role: 'PANITIA',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncSchoolSettingsToFirestore(settings: SchoolSettings): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = 'school_settings/main';
  const ref = doc(db, 'school_settings', 'main');
  try {
    const snap = await getDoc(ref);
    const payload = {
      settingId: 'main',
      schoolName: trimStr(settings.schoolName, 120, 'MI Almaarif 06 Toyomarto'),
      subtitle: trimStr(
        settings.subtitle,
        200,
        'Sistem Penerimaan Murid Baru (PMB) Tahun Pelajaran 2027/2028'
      ),
      address: trimStr(
        settings.address,
        250,
        'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153'
      ),
      hasCustomLogo: Boolean(settings.hasCustomLogo),
      logoVersion: Math.max(1, Number(settings.logoVersion) || 1),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncAnnouncementToFirestore(item: AnnouncementItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const docId = `ann_${item.id}`;
  const path = `announcements/${docId}`;
  const ref = doc(db, 'announcements', docId);
  try {
    const snap = await getDoc(ref);
    const baseData = {
      title: trimStr(item.title, 160, 'Pengumuman PMB'),
      content: trimStr(item.content, 1500, '-'),
      category: normalizeCategory(item.category),
      isActive: Boolean(item.isActive),
      createdByName: trimStr(item.createdByName, 120, 'Panitia PMB'),
      authorUid: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, baseData);
    } else {
      await setDoc(ref, {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAnnouncementFromFirestore(id: number): Promise<void> {
  if (!auth.currentUser) return;
  const docId = `ann_${id}`;
  const path = `announcements/${docId}`;
  try {
    await deleteDoc(doc(db, 'announcements', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncApplicantToFirestore(
  applicant: ApplicantRecord,
  includeHistory = true
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  if (!/^PMB-2027-[0-9]{4,8}$/.test(applicant.registrationNumber)) {
    return;
  }
  const docId = applicant.registrationNumber;
  const path = `applicants/${docId}`;
  const ref = doc(db, 'applicants', docId);

  try {
    const snap = await getDoc(ref);
    const documentsMeta = (applicant.documents || []).slice(0, 10).map((d) => ({
      id: d.id,
      docType: d.docType,
      originalName: d.originalName,
      mimeType: d.mimeType,
      fileSize: d.fileSize,
      uploadedAt: d.uploadedAt,
    }));

    const mutableFields = {
      localId: Math.max(1, Number(applicant.id) || 1),
      nik: applicant.nik,
      fullName: trimStr(applicant.fullName, 120, 'Calon Murid'),
      birthPlace: trimStr(applicant.birthPlace, 80, '-'),
      birthDate: normalizeBirthDateForRule(applicant.birthDate),
      address: trimStr(applicant.address, 250, '-'),
      previousSchool: trimStr(applicant.previousSchool, 120, '-'),
      whatsapp: normalizeWhatsappForRule(applicant.whatsapp),
      status: applicant.status,
      isLocked: Boolean(applicant.isLocked),
      completionPercentage: Math.min(100, Math.max(0, Math.round(applicant.completionPercentage))),
      declarationAccepted: Boolean(applicant.declarationAccepted),
      revisionNote: trimStr(applicant.revisionNote || '', 500),
      committeeNote: trimStr(applicant.committeeNote || '', 500),
      biodata: applicant.biodata,
      documentsMeta,
      ownerUid: '',
      submittedAt: trimStr(applicant.submittedAt || '', 40),
      verifiedAt: trimStr(applicant.verifiedAt || '', 40),
      decidedAt: trimStr(applicant.decidedAt || '', 40),
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ...mutableFields,
        registrationNumber: docId,
        createdAt: serverTimestamp(),
      });
    }

    if (includeHistory && Array.isArray(applicant.statusHistory)) {
      for (const h of applicant.statusHistory) {
        const histId = `hist_${h.id}`;
        const histPath = `${path}/status_history/${histId}`;
        const histRef = doc(db, 'applicants', docId, 'status_history', histId);
        const histSnap = await getDoc(histRef);
        if (!histSnap.exists()) {
          await setDoc(histRef, {
            applicantId: docId,
            fromStatus: trimStr(h.fromStatus || '', 32),
            toStatus: h.toStatus,
            note: trimStr(h.note || '', 500),
            changedByName: trimStr(h.changedByName, 120, 'Panitia PMB'),
            changedByRole: h.changedByRole === 'PESERTA' ? 'PESERTA' : 'PANITIA',
            actorUid: user.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          // status_history is immutable by rule
          void histPath;
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteApplicantFromFirestore(registrationNumber: string): Promise<void> {
  if (!auth.currentUser) return;
  if (!/^PMB-2027-[0-9]{4,8}$/.test(registrationNumber)) return;
  const path = `applicants/${registrationNumber}`;
  try {
    await deleteDoc(doc(db, 'applicants', registrationNumber));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncActivityLogToFirestore(log: ActivityLogItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const docId = `log_${log.id}`;
  const path = `activity_logs/${docId}`;
  const ref = doc(db, 'activity_logs', docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        username: trimStr(log.username, 80, 'admin'),
        role: log.role === 'PESERTA' ? 'PESERTA' : 'PANITIA',
        action: trimStr(log.action, 80, 'AKSI'),
        targetType: trimStr(log.targetType, 40, 'SYSTEM'),
        targetId: trimStr(log.targetId, 80, '-'),
        detail: trimStr(log.detail, 400, '-'),
        actorUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncAllToFirestore(payload: {
  schoolSettings: SchoolSettings | null;
  announcements: AnnouncementItem[];
  applicants: ApplicantRecord[];
  logs: ActivityLogItem[];
}): Promise<{ applicants: number; announcements: number; logs: number }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan hubungkan akun Google Admin terlebih dahulu sebelum sinkronisasi.');
  }

  await ensureAdminRecord(user);

  if (payload.schoolSettings) {
    await syncSchoolSettingsToFirestore(payload.schoolSettings);
  }

  for (const ann of payload.announcements) {
    await syncAnnouncementToFirestore(ann);
  }

  for (const app of payload.applicants) {
    await syncApplicantToFirestore(app, true);
  }

  for (const log of payload.logs.slice(0, 40)) {
    await syncActivityLogToFirestore(log);
  }

  return {
    applicants: payload.applicants.length,
    announcements: payload.announcements.length,
    logs: Math.min(payload.logs.length, 40),
  };
}

export async function fetchFirestoreCounts(): Promise<{
  applicants: number;
  announcements: number;
  logs: number;
}> {
  if (!auth.currentUser) {
    return { applicants: 0, announcements: 0, logs: 0 };
  }
  try {
    const [appCount, annCount, logCount] = await Promise.all([
      getCountFromServer(collection(db, 'applicants')),
      getCountFromServer(collection(db, 'announcements')),
      getCountFromServer(collection(db, 'activity_logs')),
    ]);
    return {
      applicants: appCount.data().count,
      announcements: annCount.data().count,
      logs: logCount.data().count,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'applicants');
  }
}

export async function fetchCloudSnapshotFromFirestore(): Promise<{
  schoolSettings: Partial<SchoolSettings> | null;
  announcements: Array<Record<string, unknown>>;
  applicants: Array<Record<string, unknown>>;
}> {
  if (!auth.currentUser) {
    throw new Error('Silakan masuk dengan akun Google Admin untuk menarik data dari Firebase.');
  }
  try {
    const [settingsSnap, annSnap, appSnap] = await Promise.all([
      getDoc(doc(db, 'school_settings', 'main')),
      getDocs(query(collection(db, 'announcements'), limit(100))),
      getDocs(query(collection(db, 'applicants'), limit(200))),
    ]);

    return {
      schoolSettings: settingsSnap.exists()
        ? (settingsSnap.data() as Partial<SchoolSettings>)
        : null,
      announcements: annSnap.docs.map((d) => d.data() as Record<string, unknown>),
      applicants: appSnap.docs.map((d) => d.data() as Record<string, unknown>),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'applicants');
  }
}

export async function fetchPublicPortalFromFirestore(): Promise<{
  schoolSettings: Partial<SchoolSettings> | null;
  announcements: AnnouncementItem[];
}> {
  try {
    const [settingsSnap, annSnap] = await Promise.all([
      getDoc(doc(db, 'school_settings', 'main')),
      getDocs(
        query(collection(db, 'announcements'), where('isActive', '==', true), limit(20))
      ),
    ]);

    const announcements: AnnouncementItem[] = annSnap.docs.map((d, idx) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: idx + 1,
        title: String(data.title || ''),
        content: String(data.content || ''),
        category: String(data.category || 'Informasi'),
        isActive: Boolean(data.isActive),
        createdByName: String(data.createdByName || 'Panitia PMB'),
        createdAt: new Date().toISOString(),
      };
    });

    return {
      schoolSettings: settingsSnap.exists()
        ? (settingsSnap.data() as Partial<SchoolSettings>)
        : null,
      announcements,
    };
  } catch {
    return { schoolSettings: null, announcements: [] };
  }
}

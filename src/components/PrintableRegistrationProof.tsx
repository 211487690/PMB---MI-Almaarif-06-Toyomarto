import { Printer } from 'lucide-react';
import {
  DOCUMENT_SLOTS,
  STATUS_META,
  type ApplicantRecord,
  type SchoolSettings,
} from '../types/spmb';
import { SchoolLogo } from './SchoolLogo';

interface PrintableRegistrationProofProps {
  schoolSettings: SchoolSettings | null;
  applicant: ApplicantRecord;
  onBack?: () => void;
}

export function PrintableRegistrationProof({
  schoolSettings,
  applicant,
  onBack,
}: PrintableRegistrationProofProps) {
  const statusInfo = STATUS_META[applicant.status];
  const uploadedSet = new Set(applicant.documents.map((d) => d.docType));
  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';
  const schoolAddress =
    schoolSettings?.address || 'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153';

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-5 shadow-sm">
        <div>
          <h2 className="text-base font-semibold text-[#14221B]">Bukti Pendaftaran Resmi</h2>
          <p className="text-sm text-[#4B5E53]">
            Gunakan tombol cetak untuk menyimpan sebagai PDF atau mencetak bukti fisik.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 text-sm font-medium border border-[#B5CEBE] bg-white rounded-xl hover:bg-emerald-50"
            >
              Kembali
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>
      </div>

      {/* Printable Sheet */}
      <div className="bg-white border border-[#B5CEBE] rounded-2xl p-8 md:p-10 print:border-0 print:p-0 shadow-sm">
        <div className="flex items-center gap-6 pb-6 border-b-2 border-[#064E3B]">
          <SchoolLogo settings={schoolSettings} className="w-24 h-24 rounded-2xl" />
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#047857]">
              Panitia Penerimaan Murid Baru (PMB) 2027/2028
            </p>
            <h1 className="text-xl md:text-2xl font-bold text-[#14221B] mt-0.5">{schoolName}</h1>
            <p className="text-xs text-[#4B5E53] mt-0.5">{schoolAddress}</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-[#4B5E53]">Nomor Pendaftaran</p>
            <p className="text-lg font-mono font-bold text-[#047857] tabular-nums">
              {applicant.registrationNumber}
            </p>
          </div>
        </div>

        <div className="mt-6 text-center">
          <h2 className="text-lg font-bold underline underline-offset-4 text-[#14221B]">
            TANDA BUKTI PENDAFTARAN CALON MURID BARU
          </h2>
          <p className="text-sm text-[#4B5E53] mt-1">
            Status Terkini: <strong className="text-[#14221B]">{statusInfo.label}</strong> ·
            Kelengkapan Data:{' '}
            <strong className="tabular-nums text-[#14221B]">
              {applicant.completionPercentage}%
            </strong>
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div className="border border-[#B5CEBE] rounded-xl p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B5E53] mb-3">
              Identitas Calon Murid
            </h3>
            <dl className="space-y-2">
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">Nama Lengkap</dt>
                <dd className="font-semibold text-right">{applicant.fullName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">NIK</dt>
                <dd className="font-mono tabular-nums text-right">{applicant.nik}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">Tempat, Tgl Lahir</dt>
                <dd className="text-right">
                  {applicant.birthPlace}, {applicant.birthDate}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">Jenis Kelamin</dt>
                <dd className="text-right">
                  {applicant.biodata.pribadi.jenisKelamin === 'L'
                    ? 'Laki-laki'
                    : applicant.biodata.pribadi.jenisKelamin === 'P'
                    ? 'Perempuan'
                    : '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">Asal TK/RA/PAUD</dt>
                <dd className="text-right">{applicant.previousSchool}</dd>
              </div>
            </dl>
          </div>

          <div className="border border-[#B5CEBE] rounded-xl p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B5E53] mb-3">
              Orang Tua / Wali & Kontak
            </h3>
            <dl className="space-y-2">
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">Nama Ayah</dt>
                <dd className="text-right">{applicant.biodata.ayah.namaLengkap || '-'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">Nama Ibu</dt>
                <dd className="text-right">{applicant.biodata.ibu.namaLengkap || '-'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">No. WhatsApp</dt>
                <dd className="font-mono tabular-nums text-right">{applicant.whatsapp}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#4B5E53]">Alamat</dt>
                <dd className="text-right max-w-[220px]">{applicant.address}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-6 border border-[#B5CEBE] rounded-xl p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B5E53] mb-3">
            Status Berkas Persyaratan
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
            {DOCUMENT_SLOTS.map((slot) => {
              const ok = uploadedSet.has(slot.type);
              return (
                <div
                  key={slot.type}
                  className="flex items-center justify-between py-1 border-b border-emerald-50"
                >
                  <span>{slot.label}</span>
                  <span className={ok ? 'font-semibold text-[#047857]' : 'text-[#4B5E53]'}>
                    {ok ? 'Sudah Diunggah' : slot.required ? 'Belum Diunggah' : 'Opsional'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-emerald-100 grid grid-cols-2 gap-8 text-xs text-[#4B5E53]">
          <div>
            <p>Tanggal Daftar Awal: {new Date(applicant.createdAt).toLocaleDateString('id-ID')}</p>
            <p className="mt-1">
              Tanggal Finalisasi:{' '}
              {applicant.submittedAt
                ? new Date(applicant.submittedAt).toLocaleDateString('id-ID')
                : 'Belum difinalisasi'}
            </p>
            <p className="mt-3 italic">
              Harap simpan bukti ini untuk keperluan verifikasi berkas di {schoolName}.
            </p>
          </div>
          <div className="text-right">
            <p>Toyomarto, {new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}</p>
            <p className="mt-1 font-medium text-[#14221B]">Panitia PMB {schoolName}</p>
            <div className="h-14" />
            <p className="font-mono text-[11px] text-[#4B5E53]">
              Reg. {applicant.registrationNumber}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

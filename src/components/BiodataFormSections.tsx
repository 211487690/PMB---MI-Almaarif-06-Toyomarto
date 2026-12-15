import { useState } from 'react';
import { ArrowRight, Lock, Save } from 'lucide-react';
import type { CompleteBiodata, SectionChecklistItem } from '../types/spmb';
import { ConfirmationCard } from './ConfirmationCard';

interface BiodataFormSectionsProps {
  biodata: CompleteBiodata;
  sectionsChecklist: SectionChecklistItem[];
  isLocked: boolean;
  saving: boolean;
  activeSection: string;
  onSelectSection: (sectionKey: string) => void;
  onChange: (updated: CompleteBiodata) => void;
  onSaveDraft: (nextSection?: string) => Promise<void>;
}

const SECTION_ORDER = ['pribadi', 'ayah', 'ibu', 'wali', 'alamat', 'pendidikan', 'kesehatan'];

export function BiodataFormSections({
  biodata,
  sectionsChecklist,
  isLocked,
  saving,
  activeSection,
  onSelectSection,
  onChange,
  onSaveDraft,
}: BiodataFormSectionsProps) {
  const [savedToast, setSavedToast] = useState(false);

  const biodataSections = sectionsChecklist.filter((s) => SECTION_ORDER.includes(s.key));
  const currentIdx = SECTION_ORDER.indexOf(activeSection);
  const nextSection =
    currentIdx >= 0 && currentIdx < SECTION_ORDER.length - 1
      ? SECTION_ORDER[currentIdx + 1]
      : undefined;

  async function handleSaveClick(advance = false) {
    await onSaveDraft(advance ? nextSection : undefined);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3500);
  }

  function updatePribadi<K extends keyof CompleteBiodata['pribadi']>(
    field: K,
    val: CompleteBiodata['pribadi'][K]
  ) {
    onChange({ ...biodata, pribadi: { ...biodata.pribadi, [field]: val } });
  }

  function updateAyah<K extends keyof CompleteBiodata['ayah']>(
    field: K,
    val: CompleteBiodata['ayah'][K]
  ) {
    onChange({ ...biodata, ayah: { ...biodata.ayah, [field]: val } });
  }

  function updateIbu<K extends keyof CompleteBiodata['ibu']>(
    field: K,
    val: CompleteBiodata['ibu'][K]
  ) {
    onChange({ ...biodata, ibu: { ...biodata.ibu, [field]: val } });
  }

  function updateWali<K extends keyof CompleteBiodata['wali']>(
    field: K,
    val: CompleteBiodata['wali'][K]
  ) {
    onChange({ ...biodata, wali: { ...biodata.wali, [field]: val } });
  }

  function updateAlamat<K extends keyof CompleteBiodata['alamat']>(
    field: K,
    val: CompleteBiodata['alamat'][K]
  ) {
    onChange({ ...biodata, alamat: { ...biodata.alamat, [field]: val } });
  }

  function updatePendidikan<K extends keyof CompleteBiodata['pendidikan']>(
    field: K,
    val: CompleteBiodata['pendidikan'][K]
  ) {
    onChange({ ...biodata, pendidikan: { ...biodata.pendidikan, [field]: val } });
  }

  function updateKesehatan<K extends keyof CompleteBiodata['kesehatan']>(
    field: K,
    val: CompleteBiodata['kesehatan'][K]
  ) {
    onChange({ ...biodata, kesehatan: { ...biodata.kesehatan, [field]: val } });
  }

  const inputClass =
    'w-full px-4 py-2.5 text-sm bg-white border border-[#B5CEBE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#059669]/25 focus:border-[#059669] disabled:bg-[#E8F2EC] disabled:text-[#4B5E53]';

  return (
    <div className="space-y-6">
      {isLocked && (
        <div className="border border-[#B5CEBE] bg-[#EDF7F1] rounded-2xl p-4 flex items-start gap-3 text-sm text-[#14221B]">
          <Lock className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Biodata Terkunci Setelah Finalisasi</p>
            <p className="text-[#4B5E53] mt-0.5">
              Formulir tidak dapat diubah secara mandiri karena pendaftaran sedang diproses panitia.
              Perubahan hanya terbuka apabila panitia mengembalikan berkas dengan status Perlu Perbaikan.
            </p>
          </div>
        </div>
      )}

      {savedToast && (
        <ConfirmationCard
          tone="success"
          title="Draf Biodata Tersimpan"
          description="Perubahan biodata Anda telah disimpan sementara ke database. Anda dapat melanjutkan pengisian kapan saja."
          onClose={() => setSavedToast(false)}
        />
      )}

      {/* Section Navigation Tabs */}
      <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-2 flex flex-wrap gap-1.5 shadow-sm">
        {biodataSections.map((sec) => {
          const active = activeSection === sec.key;
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => onSelectSection(sec.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-sm'
                  : 'text-[#4B5E53] hover:bg-[#E8F2EC] hover:text-[#14221B]'
              }`}
            >
              <span>
                {sec.code}. {sec.label.replace('Data ', '')}
              </span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  active ? 'text-emerald-100' : sec.completed ? 'text-[#047857]' : 'text-[#4B5E53]'
                }`}
              >
                {sec.filledCount}/{sec.totalCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Form Card */}
      <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 md:p-8 shadow-sm">
        {activeSection === 'pribadi' && (
          <div className="space-y-5">
            <div className="border-b border-[#D4E4DA] pb-4">
              <h2 className="text-xl font-bold text-[#14221B]">A. Data Pribadi Calon Murid</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Lengkapi identitas calon murid sesuai Akta Kelahiran dan Kartu Keluarga.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium mb-1.5">Nama Lengkap *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.namaLengkap}
                  onChange={(e) => updatePribadi('namaLengkap', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Nama Panggilan *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.namaPanggilan}
                  onChange={(e) => updatePribadi('namaPanggilan', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  NIK Calon Murid (Terkunci dari Tahap 1)
                </label>
                <input
                  type="text"
                  disabled
                  value={biodata.pribadi.nik}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Nomor Kartu Keluarga (KK) *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  disabled={isLocked}
                  value={biodata.pribadi.noKk}
                  onChange={(e) =>
                    updatePribadi('noKk', e.target.value.replace(/\D/g, '').slice(0, 16))
                  }
                  placeholder="16 digit nomor KK"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Jenis Kelamin *</label>
                <select
                  disabled={isLocked}
                  value={biodata.pribadi.jenisKelamin}
                  onChange={(e) =>
                    updatePribadi('jenisKelamin', e.target.value as 'L' | 'P' | '')
                  }
                  className={inputClass}
                >
                  <option value="">-- Pilih Jenis Kelamin --</option>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Agama *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.agama}
                  onChange={(e) => updatePribadi('agama', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Tempat Lahir *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.tempatLahir}
                  onChange={(e) => updatePribadi('tempatLahir', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Tanggal Lahir *</label>
                <input
                  type="date"
                  disabled={isLocked}
                  value={biodata.pribadi.tanggalLahir}
                  onChange={(e) => updatePribadi('tanggalLahir', e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Anak Ke- *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isLocked}
                  value={biodata.pribadi.anakKe}
                  onChange={(e) => updatePribadi('anakKe', e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 1"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Jumlah Saudara Kandung *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isLocked}
                  value={biodata.pribadi.jumlahSaudara}
                  onChange={(e) =>
                    updatePribadi('jumlahSaudara', e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="Contoh: 2"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Kewarganegaraan</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.kewarganegaraan}
                  onChange={(e) => updatePribadi('kewarganegaraan', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Bahasa Sehari-hari</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.bahasaSehariHari}
                  onChange={(e) => updatePribadi('bahasaSehariHari', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Hobi / Kegemaran</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.hobi}
                  onChange={(e) => updatePribadi('hobi', e.target.value)}
                  placeholder="Opsional"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Cita-cita</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pribadi.citaCita}
                  onChange={(e) => updatePribadi('citaCita', e.target.value)}
                  placeholder="Opsional"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

        {activeSection === 'ayah' && (
          <div className="space-y-5">
            <div className="border-b border-[#D4E4DA] pb-4">
              <h2 className="text-xl font-bold text-[#14221B]">B. Data Ayah Kandung</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Isi data ayah kandung sesuai dokumen kependudukan.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium mb-1.5">Nama Lengkap Ayah *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.ayah.namaLengkap}
                  onChange={(e) => updateAyah('namaLengkap', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Status Ayah *</label>
                <select
                  disabled={isLocked}
                  value={biodata.ayah.statusHidup}
                  onChange={(e) =>
                    updateAyah('statusHidup', e.target.value as 'Hidup' | 'Meninggal' | '')
                  }
                  className={inputClass}
                >
                  <option value="Hidup">Masih Hidup</option>
                  <option value="Meninggal">Sudah Meninggal Dunia</option>
                </select>
              </div>
              {biodata.ayah.statusHidup !== 'Meninggal' && (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">NIK Ayah *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      disabled={isLocked}
                      value={biodata.ayah.nik}
                      onChange={(e) =>
                        updateAyah('nik', e.target.value.replace(/\D/g, '').slice(0, 16))
                      }
                      placeholder="16 digit NIK Ayah"
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Nomor HP / WhatsApp *</label>
                    <input
                      type="tel"
                      disabled={isLocked}
                      value={biodata.ayah.noHp}
                      onChange={(e) => updateAyah('noHp', e.target.value)}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Tempat Lahir</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={biodata.ayah.tempatLahir}
                      onChange={(e) => updateAyah('tempatLahir', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Tanggal Lahir</label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={biodata.ayah.tanggalLahir}
                      onChange={(e) => updateAyah('tanggalLahir', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Pendidikan Terakhir *</label>
                    <select
                      disabled={isLocked}
                      value={biodata.ayah.pendidikanTerakhir}
                      onChange={(e) => updateAyah('pendidikanTerakhir', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">-- Pilih Pendidikan --</option>
                      <option value="SD/MI">SD / MI</option>
                      <option value="SMP/MTs">SMP / MTs</option>
                      <option value="SMA/SMK/MA">SMA / SMK / MA</option>
                      <option value="D1-D3">Diploma (D1–D3)</option>
                      <option value="S1/D4">Sarjana (S1 / D4)</option>
                      <option value="S2/S3">Pascasarjana (S2 / S3)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Pekerjaan Utama *</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={biodata.ayah.pekerjaan}
                      onChange={(e) => updateAyah('pekerjaan', e.target.value)}
                      placeholder="Contoh: Wiraswasta / Karyawan Swasta"
                      className={inputClass}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium mb-1.5">
                      Penghasilan Bulanan (Kisaran)
                    </label>
                    <select
                      disabled={isLocked}
                      value={biodata.ayah.penghasilanBulanan}
                      onChange={(e) => updateAyah('penghasilanBulanan', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">-- Pilih Kisaran Penghasilan --</option>
                      <option value="Kurang dari Rp 1.000.000">Kurang dari Rp 1.000.000</option>
                      <option value="Rp 1.000.000 - Rp 2.500.000">Rp 1.000.000 – Rp 2.500.000</option>
                      <option value="Rp 2.500.000 - Rp 5.000.000">Rp 2.500.000 – Rp 5.000.000</option>
                      <option value="Lebih dari Rp 5.000.000">Lebih dari Rp 5.000.000</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activeSection === 'ibu' && (
          <div className="space-y-5">
            <div className="border-b border-[#D4E4DA] pb-4">
              <h2 className="text-xl font-bold text-[#14221B]">C. Data Ibu Kandung</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Isi data ibu kandung sesuai dokumen kependudukan.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium mb-1.5">Nama Lengkap Ibu *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.ibu.namaLengkap}
                  onChange={(e) => updateIbu('namaLengkap', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Status Ibu *</label>
                <select
                  disabled={isLocked}
                  value={biodata.ibu.statusHidup}
                  onChange={(e) =>
                    updateIbu('statusHidup', e.target.value as 'Hidup' | 'Meninggal' | '')
                  }
                  className={inputClass}
                >
                  <option value="Hidup">Masih Hidup</option>
                  <option value="Meninggal">Sudah Meninggal Dunia</option>
                </select>
              </div>
              {biodata.ibu.statusHidup !== 'Meninggal' && (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">NIK Ibu *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      disabled={isLocked}
                      value={biodata.ibu.nik}
                      onChange={(e) =>
                        updateIbu('nik', e.target.value.replace(/\D/g, '').slice(0, 16))
                      }
                      placeholder="16 digit NIK Ibu"
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Nomor HP / WhatsApp *</label>
                    <input
                      type="tel"
                      disabled={isLocked}
                      value={biodata.ibu.noHp}
                      onChange={(e) => updateIbu('noHp', e.target.value)}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Tempat Lahir</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={biodata.ibu.tempatLahir}
                      onChange={(e) => updateIbu('tempatLahir', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Tanggal Lahir</label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={biodata.ibu.tanggalLahir}
                      onChange={(e) => updateIbu('tanggalLahir', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Pendidikan Terakhir *</label>
                    <select
                      disabled={isLocked}
                      value={biodata.ibu.pendidikanTerakhir}
                      onChange={(e) => updateIbu('pendidikanTerakhir', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">-- Pilih Pendidikan --</option>
                      <option value="SD/MI">SD / MI</option>
                      <option value="SMP/MTs">SMP / MTs</option>
                      <option value="SMA/SMK/MA">SMA / SMK / MA</option>
                      <option value="D1-D3">Diploma (D1–D3)</option>
                      <option value="S1/D4">Sarjana (S1 / D4)</option>
                      <option value="S2/S3">Pascasarjana (S2 / S3)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Pekerjaan Utama *</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={biodata.ibu.pekerjaan}
                      onChange={(e) => updateIbu('pekerjaan', e.target.value)}
                      placeholder="Contoh: Ibu Rumah Tangga / Guru"
                      className={inputClass}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium mb-1.5">
                      Penghasilan Bulanan (Kisaran)
                    </label>
                    <select
                      disabled={isLocked}
                      value={biodata.ibu.penghasilanBulanan}
                      onChange={(e) => updateIbu('penghasilanBulanan', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">-- Pilih Kisaran Penghasilan --</option>
                      <option value="Tidak Berpenghasilan">Tidak Berpenghasilan</option>
                      <option value="Kurang dari Rp 1.000.000">Kurang dari Rp 1.000.000</option>
                      <option value="Rp 1.000.000 - Rp 2.500.000">Rp 1.000.000 – Rp 2.500.000</option>
                      <option value="Rp 2.500.000 - Rp 5.000.000">Rp 2.500.000 – Rp 5.000.000</option>
                      <option value="Lebih dari Rp 5.000.000">Lebih dari Rp 5.000.000</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activeSection === 'wali' && (
          <div className="space-y-5">
            <div className="border-b border-[#D4E4DA] pb-4">
              <h2 className="text-xl font-bold text-[#14221B]">D. Data Wali Murid</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Wajib diisi apabila calon murid tinggal bersama wali selain orang tua kandung.
              </p>
            </div>

            <label className="flex items-center gap-3 p-4 rounded-xl border border-[#B5CEBE] bg-[#EDF7F1] cursor-pointer">
              <input
                type="checkbox"
                disabled={isLocked}
                checked={biodata.wali.adaWali}
                onChange={(e) => updateWali('adaWali', e.target.checked)}
                className="w-4 h-4 accent-[#059669]"
              />
              <span className="text-sm font-medium text-[#14221B]">
                Calon murid memiliki wali / tinggal bersama wali
              </span>
            </label>

            {biodata.wali.adaWali ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Nama Lengkap Wali *</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={biodata.wali.namaLengkap}
                    onChange={(e) => updateWali('namaLengkap', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">
                    Hubungan dengan Calon Murid *
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={biodata.wali.hubunganWali}
                    onChange={(e) => updateWali('hubunganWali', e.target.value)}
                    placeholder="Contoh: Kakek / Paman / Bibi"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">NIK Wali</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    disabled={isLocked}
                    value={biodata.wali.nik}
                    onChange={(e) =>
                      updateWali('nik', e.target.value.replace(/\D/g, '').slice(0, 16))
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">No. HP / WhatsApp Wali *</label>
                  <input
                    type="tel"
                    disabled={isLocked}
                    value={biodata.wali.noHp}
                    onChange={(e) => updateWali('noHp', e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Pendidikan Terakhir</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={biodata.wali.pendidikanTerakhir}
                    onChange={(e) => updateWali('pendidikanTerakhir', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Pekerjaan Wali *</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={biodata.wali.pekerjaan}
                    onChange={(e) => updateWali('pekerjaan', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1.5">Alamat Lengkap Wali *</label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    value={biodata.wali.alamat}
                    onChange={(e) => updateWali('alamat', e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#4B5E53]">
                Jika calon murid tinggal bersama kedua orang tua kandung, bagian ini sudah dianggap
                lengkap dan Anda dapat melanjutkan ke bagian alamat.
              </p>
            )}
          </div>
        )}

        {activeSection === 'alamat' && (
          <div className="space-y-5">
            <div className="border-b border-[#D4E4DA] pb-4">
              <h2 className="text-xl font-bold text-[#14221B]">E. Data Alamat Tempat Tinggal</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Isi alamat domisili calon murid saat ini secara lengkap.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1.5">Jalan / Dusun / Perumahan *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.alamat.alamatJalan}
                  onChange={(e) => updateAlamat('alamatJalan', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">RT / RW *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.alamat.rtRw}
                  onChange={(e) => updateAlamat('rtRw', e.target.value)}
                  placeholder="Contoh: RT 02 / RW 05"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Desa / Kelurahan *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.alamat.desaKelurahan}
                  onChange={(e) => updateAlamat('desaKelurahan', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Kecamatan *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.alamat.kecamatan}
                  onChange={(e) => updateAlamat('kecamatan', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Kabupaten / Kota *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.alamat.kabupatenKota}
                  onChange={(e) => updateAlamat('kabupatenKota', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Provinsi *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.alamat.provinsi}
                  onChange={(e) => updateAlamat('provinsi', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Kode Pos</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  disabled={isLocked}
                  value={biodata.alamat.kodePos}
                  onChange={(e) =>
                    updateAlamat('kodePos', e.target.value.replace(/\D/g, '').slice(0, 5))
                  }
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Jarak Tempat Tinggal ke Madrasah *
                </label>
                <select
                  disabled={isLocked}
                  value={biodata.alamat.jarakKeMadrasah}
                  onChange={(e) => updateAlamat('jarakKeMadrasah', e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Pilih Jarak --</option>
                  <option value="Kurang dari 1 km">Kurang dari 1 km</option>
                  <option value="1 - 3 km">1 – 3 km</option>
                  <option value="3 - 5 km">3 – 5 km</option>
                  <option value="Lebih dari 5 km">Lebih dari 5 km</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Moda Transportasi *</label>
                <select
                  disabled={isLocked}
                  value={biodata.alamat.modaTransportasi}
                  onChange={(e) => updateAlamat('modaTransportasi', e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Pilih Transportasi --</option>
                  <option value="Jalan Kaki">Jalan Kaki</option>
                  <option value="Sepeda / Sepeda Motor (Antar Jemput)">
                    Sepeda / Sepeda Motor (Antar Jemput)
                  </option>
                  <option value="Angkutan Umum / Jemputan">Angkutan Umum / Jemputan</option>
                  <option value="Mobil Pribadi">Mobil Pribadi</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Tinggal Bersama *</label>
                <select
                  disabled={isLocked}
                  value={biodata.alamat.tinggalBersama}
                  onChange={(e) =>
                    updateAlamat(
                      'tinggalBersama',
                      e.target.value as 'Orang Tua' | 'Wali' | 'Lainnya' | ''
                    )
                  }
                  className={inputClass}
                >
                  <option value="Orang Tua">Orang Tua</option>
                  <option value="Wali">Wali</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'pendidikan' && (
          <div className="space-y-5">
            <div className="border-b border-[#D4E4DA] pb-4">
              <h2 className="text-xl font-bold text-[#14221B]">F. Data Pendidikan Sebelumnya</h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Informasi TK / RA / PAUD asal calon murid.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium mb-1.5">Nama Sekolah Asal *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pendidikan.asalSekolah}
                  onChange={(e) => updatePendidikan('asalSekolah', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Status Sekolah Asal *</label>
                <select
                  disabled={isLocked}
                  value={biodata.pendidikan.statusSekolahAsal}
                  onChange={(e) =>
                    updatePendidikan('statusSekolahAsal', e.target.value as 'Negeri' | 'Swasta' | '')
                  }
                  className={inputClass}
                >
                  <option value="">-- Pilih Status --</option>
                  <option value="Swasta">Swasta</option>
                  <option value="Negeri">Negeri</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1.5">Alamat Sekolah Asal *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pendidikan.alamatSekolahAsal}
                  onChange={(e) => updatePendidikan('alamatSekolahAsal', e.target.value)}
                  placeholder="Desa/Kecamatan lokasi TK/RA/PAUD asal"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Pernah Mengikuti PAUD/TK? *</label>
                <select
                  disabled={isLocked}
                  value={biodata.pendidikan.pernahPaudTk}
                  onChange={(e) =>
                    updatePendidikan('pernahPaudTk', e.target.value as 'Ya' | 'Tidak' | '')
                  }
                  className={inputClass}
                >
                  <option value="Ya">Ya</option>
                  <option value="Tidak">Tidak</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Tahun Lulus *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  disabled={isLocked}
                  value={biodata.pendidikan.tahunLulus}
                  onChange={(e) => updatePendidikan('tahunLulus', e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">NPSN / NSM Asal (Opsional)</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pendidikan.npsnNsmAsal}
                  onChange={(e) => updatePendidikan('npsnNsmAsal', e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Nomor Ijazah / Surat Keterangan TK (Opsional)
                </label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.pendidikan.nomorIjazahTk}
                  onChange={(e) => updatePendidikan('nomorIjazahTk', e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

        {activeSection === 'kesehatan' && (
          <div className="space-y-5">
            <div className="border-b border-[#D4E4DA] pb-4">
              <h2 className="text-xl font-bold text-[#14221B]">
                G. Data Kesehatan & Kebutuhan Khusus
              </h2>
              <p className="text-sm text-[#4B5E53] mt-1">
                Informasi kesehatan dasar dan pendampingan belajar yang dibutuhkan calon murid.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium mb-1.5">Golongan Darah *</label>
                <select
                  disabled={isLocked}
                  value={biodata.kesehatan.golonganDarah}
                  onChange={(e) =>
                    updateKesehatan(
                      'golonganDarah',
                      e.target.value as CompleteBiodata['kesehatan']['golonganDarah']
                    )
                  }
                  className={inputClass}
                >
                  <option value="">-- Pilih Golongan Darah --</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="AB">AB</option>
                  <option value="O">O</option>
                  <option value="Belum Diketahui">Belum Diketahui</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Status Imunisasi Dasar *</label>
                <select
                  disabled={isLocked}
                  value={biodata.kesehatan.imunisasiDasar}
                  onChange={(e) =>
                    updateKesehatan(
                      'imunisasiDasar',
                      e.target.value as 'Lengkap' | 'Sebagian' | 'Belum' | ''
                    )
                  }
                  className={inputClass}
                >
                  <option value="">-- Pilih Status Imunisasi --</option>
                  <option value="Lengkap">Lengkap</option>
                  <option value="Sebagian">Sebagian</option>
                  <option value="Belum">Belum</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Tinggi Badan (cm) *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isLocked}
                  value={biodata.kesehatan.tinggiBadanCm}
                  onChange={(e) =>
                    updateKesehatan('tinggiBadanCm', e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="Contoh: 115"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Berat Badan (kg) *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isLocked}
                  value={biodata.kesehatan.beratBadanKg}
                  onChange={(e) =>
                    updateKesehatan('beratBadanKg', e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="Contoh: 21"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Riwayat Penyakit</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.kesehatan.riwayatPenyakit}
                  onChange={(e) => updateKesehatan('riwayatPenyakit', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Alergi Makanan / Obat</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.kesehatan.alergi}
                  onChange={(e) => updateKesehatan('alergi', e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Kebutuhan Khusus *</label>
                <select
                  disabled={isLocked}
                  value={biodata.kesehatan.kebutuhanKhusus}
                  onChange={(e) => updateKesehatan('kebutuhanKhusus', e.target.value)}
                  className={inputClass}
                >
                  <option value="Tidak Ada">Tidak Ada</option>
                  <option value="Kesulitan Belajar Ringan">Kesulitan Belajar Ringan</option>
                  <option value="Gangguan Penglihatan (Low Vision)">
                    Gangguan Penglihatan (Low Vision)
                  </option>
                  <option value="Gangguan Pendengaran">Gangguan Pendengaran</option>
                  <option value="Hambatan Bicara / Bahasa">Hambatan Bicara / Bahasa</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  Catatan Pendampingan Madrasah (Opsional)
                </label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={biodata.kesehatan.catatanPendampingan}
                  onChange={(e) => updateKesehatan('catatanPendampingan', e.target.value)}
                  placeholder="Informasi tambahan untuk guru pendamping"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}

        {/* Action Bar */}
        {!isLocked && (
          <div className="mt-8 pt-6 border-t border-[#D4E4DA] flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveClick(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#B5CEBE] bg-white hover:bg-[#EDF7F1] text-[#14221B] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Sementara'}</span>
            </button>

            {nextSection && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveClick(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:brightness-110 rounded-xl transition-all whitespace-nowrap shrink-0 shadow-sm"
              >
                <span>Simpan & Lanjut</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { ApplicantRecord } from '../types/spmb';

interface DashboardChartsProps {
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
}

export function DashboardCharts({ applicants, stats }: DashboardChartsProps) {
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  // 1. Status Breakdown for Donut Chart
  const statusSegments = useMemo(() => {
    const draftCount = applicants.filter((a) => a.status === 'DRAFT').length;
    return [
      { key: 'DRAFT', label: 'Pengisian Biodata', count: draftCount, color: '#64748B' },
      { key: 'DIAJUKAN', label: 'Diajukan', count: stats.diajukan, color: '#0D9488' },
      {
        key: 'PERLU_PERBAIKAN',
        label: 'Perlu Perbaikan',
        count: stats.perluPerbaikan,
        color: '#D97706',
      },
      { key: 'TERVERIFIKASI', label: 'Terverifikasi', count: stats.terverifikasi, color: '#10B981' },
      { key: 'DITERIMA', label: 'Diterima', count: stats.diterima, color: '#047857' },
      { key: 'CADANGAN', label: 'Cadangan', count: stats.cadangan, color: '#F59E0B' },
      { key: 'TIDAK_DITERIMA', label: 'Belum Diterima', count: stats.tidakDiterima, color: '#DC2626' },
    ];
  }, [applicants, stats]);

  const totalCount = Math.max(stats.total, 0);
  const donutRadius = 62;
  const donutCircumference = 2 * Math.PI * donutRadius;

  const donutArcs = useMemo(() => {
    let offset = 0;
    return statusSegments
      .filter((s) => s.count > 0)
      .map((seg) => {
        const fraction = totalCount > 0 ? seg.count / totalCount : 0;
        const dashLength = fraction * donutCircumference;
        const currentOffset = offset;
        offset += dashLength;
        return {
          ...seg,
          percent: Math.round(fraction * 100),
          dashArray: `${dashLength} ${donutCircumference - dashLength}`,
          dashOffset: -currentOffset,
        };
      });
  }, [statusSegments, totalCount, donutCircumference]);

  // 2. Completion Percentage Distribution
  const completionBuckets = useMemo(() => {
    const buckets = [
      { label: '0% – 39%', count: 0, gradient: 'from-slate-400 to-slate-500' },
      { label: '40% – 69%', count: 0, gradient: 'from-amber-400 to-amber-500' },
      { label: '70% – 99%', count: 0, gradient: 'from-teal-500 to-emerald-500' },
      { label: '100% Lengkap', count: 0, gradient: 'from-[#064E3B] via-[#047857] to-[#059669]' },
    ];
    for (const a of applicants) {
      if (a.completionPercentage < 40) buckets[0].count += 1;
      else if (a.completionPercentage < 70) buckets[1].count += 1;
      else if (a.completionPercentage < 100) buckets[2].count += 1;
      else buckets[3].count += 1;
    }
    const maxCount = Math.max(...buckets.map((b) => b.count), 1);
    return buckets.map((b) => ({
      ...b,
      widthPct: Math.round((b.count / maxCount) * 100),
    }));
  }, [applicants]);

  // 3. Top Asal Sekolah (TK/RA/PAUD)
  const schoolBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of applicants) {
      const name = a.previousSchool.trim() || 'Lainnya';
      map.set(name, (map.get(name) || 0) + 1);
    }
    const sorted = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const maxVal = Math.max(...sorted.map((s) => s[1]), 1);
    return sorted.map(([name, count]) => ({
      name,
      count,
      pct: Math.round((count / maxVal) * 100),
    }));
  }, [applicants]);

  const activeHover = donutArcs.find((a) => a.key === hoveredSlice);

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white rounded-2xl p-5 shadow-md">
          <p className="text-sm text-emerald-100 font-medium">Total Pendaftar</p>
          <p className="text-3xl font-bold tabular-nums mt-1">{stats.total}</p>
          <p className="text-xs text-emerald-200 mt-2">Terdaftar pada Tahap 1</p>
        </div>
        <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-5 shadow-sm">
          <p className="text-sm text-[#4B5E53] font-medium">Menunggu Verifikasi</p>
          <p className="text-3xl font-bold text-[#0D9488] tabular-nums mt-1">{stats.diajukan}</p>
          <p className="text-xs text-[#556B5E] mt-2">Siap diperiksa panitia</p>
        </div>
        <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-5 shadow-sm">
          <p className="text-sm text-[#4B5E53] font-medium">Belum Lengkapi Biodata</p>
          <p className="text-3xl font-bold text-amber-700 tabular-nums mt-1">
            {stats.belumLengkap}
          </p>
          <p className="text-xs text-[#556B5E] mt-2">Masih pengisian draf</p>
        </div>
        <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-5 shadow-sm">
          <p className="text-sm text-[#4B5E53] font-medium">Terverifikasi & Diterima</p>
          <p className="text-3xl font-bold text-[#059669] tabular-nums mt-1">
            {stats.terverifikasi + stats.diterima}
          </p>
          <p className="text-xs text-[#556B5E] mt-2">
            {stats.diterima} diterima · {stats.terverifikasi} terverifikasi
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Donut Chart: Status Pendaftaran */}
        <div className="lg:col-span-6 bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-semibold text-[#14221B]">
            Diagram Status Pendaftaran
          </h3>
          <p className="text-sm text-[#4B5E53] mt-0.5">
            Distribusi pendaftar berdasarkan tahapan proses PMB saat ini.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-44 h-44 shrink-0">
              <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                <circle
                  cx="80"
                  cy="80"
                  r={donutRadius}
                  fill="none"
                  stroke="#D4E4DA"
                  strokeWidth="22"
                />
                {donutArcs.map((arc) => (
                  <circle
                    key={arc.key}
                    cx="80"
                    cy="80"
                    r={donutRadius}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={hoveredSlice === arc.key ? 26 : 22}
                    strokeDasharray={arc.dashArray}
                    strokeDashoffset={arc.dashOffset}
                    className="transition-all duration-200 cursor-pointer"
                    onMouseEnter={() => setHoveredSlice(arc.key)}
                    onMouseLeave={() => setHoveredSlice(null)}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                <span className="text-2xl font-bold tabular-nums text-[#14221B]">
                  {activeHover ? activeHover.count : totalCount}
                </span>
                <span className="text-xs text-[#4B5E53] leading-tight">
                  {activeHover ? `${activeHover.label} (${activeHover.percent}%)` : 'Total Pendaftar'}
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {statusSegments.map((seg) => {
                const pct = totalCount > 0 ? Math.round((seg.count / totalCount) * 100) : 0;
                return (
                  <div
                    key={seg.key}
                    onMouseEnter={() => setHoveredSlice(seg.key)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className="flex items-center justify-between text-sm px-2 py-1 rounded-lg hover:bg-[#E8F2EC] transition-colors cursor-default"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-[#14221B] truncate">{seg.label}</span>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#14221B] shrink-0">
                      {seg.count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bar Charts: Kelengkapan Biodata & Asal Sekolah */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
            <h3 className="text-base font-semibold text-[#14221B]">
              Statistik Kelengkapan Biodata & Berkas
            </h3>
            <div className="mt-4 space-y-3.5">
              {completionBuckets.map((b) => (
                <div key={b.label} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-[#14221B]">{b.label}</span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#047857]">
                      {b.count} pendaftar
                    </span>
                  </div>
                  <div className="h-3 bg-[#D4E4DA] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${b.count === 0 ? 0 : Math.max(b.widthPct, 6)}%` }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className={`h-full rounded-full bg-gradient-to-r ${b.gradient}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#F6FAF7] border border-[#B5CEBE] rounded-2xl p-6 shadow-sm">
            <h3 className="text-base font-semibold text-[#14221B]">
              Sebaran Asal Sekolah (TK / RA / PAUD)
            </h3>
            {schoolBreakdown.length === 0 ? (
              <p className="text-sm text-[#4B5E53] mt-3">
                Belum ada data pendaftar untuk ditampilkan.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {schoolBreakdown.map((item) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex justify-between text-sm gap-3">
                      <span className="text-[#14221B] truncate">{item.name}</span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#047857] shrink-0">
                        {item.count} anak
                      </span>
                    </div>
                    <div className="h-2.5 bg-[#D4E4DA] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#10B981]"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

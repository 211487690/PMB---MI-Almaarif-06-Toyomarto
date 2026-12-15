import { STATUS_META, type ApplicantRecord, type SchoolSettings } from '../types/spmb';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ============================================================================
// 1. PURE TYPESCRIPT GENUINE .XLSX (OOXML) GENERATOR
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipUint8(entries: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + endRecord.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(endRecord, pos);
  return out;
}

function xmlEsc(val: string | number): string {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(idx: number): string {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

type CellSpec = { value: string | number; style?: number; numeric?: boolean };

function buildWorksheetXml(
  rows: CellSpec[][],
  colWidths: number[],
  freezeRow = 4
): string {
  const colsXml = colWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
    )
    .join('');

  const rowsXml = rows
    .map((cells, rIdx) => {
      const rNum = rIdx + 1;
      const ht = rIdx === 0 ? '26' : rIdx === freezeRow - 1 ? '24' : '20';
      const cellsXml = cells
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rNum}`;
          const styleAttr = cell.style !== undefined ? ` s="${cell.style}"` : '';
          if (cell.numeric && typeof cell.value === 'number' && Number.isFinite(cell.value)) {
            return `<c r="${ref}"${styleAttr}><v>${cell.value}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${xmlEsc(cell.value)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}" ht="${ht}" customHeight="1">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="${freezeRow}" topLeftCell="A${freezeRow + 1}" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  <pageSetup orientation="landscape" paperSize="9"/>
</worksheet>`;
}

export function exportApplicantsToExcel(
  applicants: ApplicantRecord[],
  schoolSettings: SchoolSettings | null
): void {
  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';
  const schoolAddress =
    schoolSettings?.address || 'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153';
  const exportedAt = new Date().toLocaleString('id-ID');

  // Styles:
  // 0: default
  // 1: title bold 14pt emerald
  // 2: subtitle muted
  // 3: table header (emerald fill #064E3B, white bold, thin border)
  // 4: data cell normal + border
  // 5: data cell center + border
  // 6: data cell zebra (#EDF7F1) + border
  // 7: data cell zebra center + border
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><name val="Calibri"/><color rgb="FF14221B"/></font>
    <font><b/><sz val="14"/><name val="Calibri"/><color rgb="FF064E3B"/></font>
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF4B5E53"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF064E3B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEDF7F1"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFB5CEBE"/></left>
      <right style="thin"><color rgb="FFB5CEBE"/></right>
      <top style="thin"><color rgb="FFB5CEBE"/></top>
      <bottom style="thin"><color rgb="FFB5CEBE"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

  const sheet1Rows: CellSpec[][] = [
    [{ value: `DATA PENDAFTAR PMB 2027/2028 — ${schoolName.toUpperCase()}`, style: 1 }],
    [{ value: `${schoolAddress} | Diekspor pada: ${exportedAt}`, style: 2 }],
    [],
    [
      { value: 'No', style: 3 },
      { value: 'No. Pendaftaran', style: 3 },
      { value: 'NIK Calon Murid', style: 3 },
      { value: 'Nama Lengkap', style: 3 },
      { value: 'Jenis Kelamin', style: 3 },
      { value: 'Tempat Lahir', style: 3 },
      { value: 'Tanggal Lahir', style: 3 },
      { value: 'Asal Sekolah (TK/RA/PAUD)', style: 3 },
      { value: 'Nama Ayah', style: 3 },
      { value: 'Nama Ibu', style: 3 },
      { value: 'No. WhatsApp', style: 3 },
      { value: 'Alamat Lengkap', style: 3 },
      { value: 'Kelengkapan (%)', style: 3 },
      { value: 'Berkas (File)', style: 3 },
      { value: 'Status Pendaftaran', style: 3 },
    ],
  ];

  applicants.forEach((a, idx) => {
    const zebra = idx % 2 === 1;
    const textStyle = zebra ? 6 : 4;
    const centerStyle = zebra ? 7 : 5;
    const jk =
      a.biodata.pribadi.jenisKelamin === 'L'
        ? 'Laki-laki'
        : a.biodata.pribadi.jenisKelamin === 'P'
        ? 'Perempuan'
        : '-';
    sheet1Rows.push([
      { value: idx + 1, style: centerStyle, numeric: true },
      { value: a.registrationNumber, style: centerStyle },
      { value: a.nik, style: centerStyle },
      { value: a.fullName, style: textStyle },
      { value: jk, style: centerStyle },
      { value: a.birthPlace, style: textStyle },
      { value: a.birthDate, style: centerStyle },
      { value: a.previousSchool, style: textStyle },
      { value: a.biodata.ayah.namaLengkap || '-', style: textStyle },
      { value: a.biodata.ibu.namaLengkap || '-', style: textStyle },
      { value: a.whatsapp, style: centerStyle },
      { value: a.address, style: textStyle },
      { value: a.completionPercentage, style: centerStyle, numeric: true },
      { value: a.documents.length, style: centerStyle, numeric: true },
      { value: STATUS_META[a.status].label, style: centerStyle },
    ]);
  });

  const sheet2Rows: CellSpec[][] = [
    [{ value: `REKAPITULASI STATISTIK PMB 2027/2028 — ${schoolName.toUpperCase()}`, style: 1 }],
    [{ value: `Tanggal Cetak: ${exportedAt}`, style: 2 }],
    [],
    [
      { value: 'Kategori Status', style: 3 },
      { value: 'Jumlah Pendaftar', style: 3 },
    ],
    [{ value: 'Total Pendaftar Terdaftar', style: 4 }, { value: applicants.length, style: 5, numeric: true }],
    [
      { value: 'Pengisian Biodata (Draft)', style: 6 },
      { value: applicants.filter((a) => a.status === 'DRAFT').length, style: 7, numeric: true },
    ],
    [
      { value: 'Diajukan (Menunggu Verifikasi)', style: 4 },
      { value: applicants.filter((a) => a.status === 'DIAJUKAN').length, style: 5, numeric: true },
    ],
    [
      { value: 'Perlu Perbaikan', style: 6 },
      { value: applicants.filter((a) => a.status === 'PERLU_PERBAIKAN').length, style: 7, numeric: true },
    ],
    [
      { value: 'Terverifikasi', style: 4 },
      { value: applicants.filter((a) => a.status === 'TERVERIFIKASI').length, style: 5, numeric: true },
    ],
    [
      { value: 'Diterima', style: 6 },
      { value: applicants.filter((a) => a.status === 'DITERIMA').length, style: 7, numeric: true },
    ],
    [
      { value: 'Cadangan', style: 4 },
      { value: applicants.filter((a) => a.status === 'CADANGAN').length, style: 5, numeric: true },
    ],
    [
      { value: 'Belum Diterima', style: 6 },
      { value: applicants.filter((a) => a.status === 'TIDAK_DITERIMA').length, style: 7, numeric: true },
    ],
  ];

  const sheet1Xml = buildWorksheetXml(
    sheet1Rows,
    [6, 18, 20, 26, 14, 16, 14, 26, 22, 22, 16, 36, 16, 14, 20],
    4
  );
  const sheet2Xml = buildWorksheetXml(sheet2Rows, [36, 22], 4);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Data Pendaftar" sheetId="1" r:id="rId1"/>
    <sheet name="Rekap Statistik" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipBytes = createZipUint8([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheet1Xml },
    { name: 'xl/worksheets/sheet2.xml', content: sheet2Xml },
  ]);

  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `Data_Pendaftar_PMB_2027_2028_${stamp}.xlsx`);
}

// ============================================================================
// 2. PURE TYPESCRIPT PRINT-READY A4 LANDSCAPE PDF 1.4 GENERATOR
// ============================================================================

function pdfText(str: string): string {
  // Escape PDF string special chars & normalize non-Latin1 chars cleanly
  const clean = str
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
  return clean.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function fitText(str: string, maxChars: number): string {
  if (str.length <= maxChars) return str;
  return str.slice(0, Math.max(1, maxChars - 2)) + '..';
}

export function exportApplicantsToLandscapePdf(
  applicants: ApplicantRecord[],
  schoolSettings: SchoolSettings | null
): void {
  const schoolName = schoolSettings?.schoolName || 'MI Almaarif 06 Toyomarto';
  const schoolSubtitle =
    schoolSettings?.subtitle || 'Sistem Penerimaan Murid Baru (PMB) Tahun Pelajaran 2027/2028';
  const schoolAddress =
    schoolSettings?.address || 'Desa Toyomarto, Kec. Singosari, Kab. Malang, Jawa Timur 65153';
  const printDate = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // A4 Landscape: 842 x 595 pt
  const W = 842;
  const H = 595;
  const MARGIN_X = 32;
  const TABLE_W = W - MARGIN_X * 2; // 778 pt

  const columns = [
    { label: 'No', width: 26, maxChars: 4, align: 'center' as const },
    { label: 'No. Pendaftaran', width: 88, maxChars: 15, align: 'left' as const },
    { label: 'NIK', width: 92, maxChars: 16, align: 'left' as const },
    { label: 'Nama Calon Murid', width: 126, maxChars: 22, align: 'left' as const },
    { label: 'Tempat, Tgl Lahir', width: 98, maxChars: 17, align: 'left' as const },
    { label: 'JK', width: 24, maxChars: 3, align: 'center' as const },
    { label: 'Asal TK/RA/PAUD', width: 112, maxChars: 20, align: 'left' as const },
    { label: 'WhatsApp', width: 76, maxChars: 14, align: 'left' as const },
    { label: 'Data', width: 42, maxChars: 5, align: 'center' as const },
    { label: 'Status', width: 94, maxChars: 16, align: 'left' as const },
  ];

  const ROWS_FIRST_PAGE = 15;
  const ROWS_NEXT_PAGE = 19;

  const pagesRows: ApplicantRecord[][] = [];
  if (applicants.length === 0) {
    pagesRows.push([]);
  } else {
    pagesRows.push(applicants.slice(0, ROWS_FIRST_PAGE));
    let cursor = ROWS_FIRST_PAGE;
    while (cursor < applicants.length) {
      pagesRows.push(applicants.slice(cursor, cursor + ROWS_NEXT_PAGE));
      cursor += ROWS_NEXT_PAGE;
    }
  }

  const totalPages = pagesRows.length;
  const pageStreams: string[] = [];

  let globalRowIndex = 0;
  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    const cmds: string[] = [];
    const pageRows = pagesRows[pIdx];
    const isFirst = pIdx === 0;
    const isLast = pIdx === totalPages - 1;

    // Top Emerald Kop Banner
    cmds.push('0.024 0.306 0.231 rg'); // #064E3B
    cmds.push(`${MARGIN_X} ${H - 86} ${TABLE_W} 56 re f`);

    cmds.push('1 1 1 rg');
    cmds.push('BT /F2 13 Tf');
    cmds.push(`${MARGIN_X + 16} ${H - 52} Td (${pdfText(schoolName.toUpperCase())}) Tj ET`);

    cmds.push('0.82 0.96 0.90 rg');
    cmds.push('BT /F1 9 Tf');
    cmds.push(`${MARGIN_X + 16} ${H - 66} Td (${pdfText(schoolSubtitle)}) Tj ET`);
    cmds.push(`${MARGIN_X + 16} ${H - 78} Td (${pdfText(schoolAddress)}) Tj ET`);

    cmds.push('1 1 1 rg');
    cmds.push('BT /F2 10 Tf');
    cmds.push(`${W - MARGIN_X - 185} ${H - 52} Td (LAPORAN PENDAFTAR PMB 2027/2028) Tj ET`);
    cmds.push('BT /F1 8.5 Tf');
    cmds.push(`${W - MARGIN_X - 185} ${H - 66} Td (Dicetak: ${pdfText(printDate)}) Tj ET`);

    let y = H - 102;

    if (isFirst) {
      // KPI Strip
      const diterima = applicants.filter((a) => a.status === 'DITERIMA').length;
      const terverifikasi = applicants.filter((a) => a.status === 'TERVERIFIKASI').length;
      const diajukan = applicants.filter((a) => a.status === 'DIAJUKAN').length;
      const draft = applicants.filter((a) => a.status === 'DRAFT').length;

      const kpis = [
        { title: 'Total Pendaftar', val: `${applicants.length}` },
        { title: 'Menunggu Verifikasi', val: `${diajukan}` },
        { title: 'Terverifikasi', val: `${terverifikasi}` },
        { title: 'Diterima', val: `${diterima}` },
        { title: 'Pengisian Biodata', val: `${draft}` },
      ];
      const boxW = (TABLE_W - 24) / 5;
      kpis.forEach((kpi, kIdx) => {
        const bx = MARGIN_X + kIdx * (boxW + 6);
        cmds.push('0.929 0.969 0.945 rg'); // #EDF7F1
        cmds.push(`${bx} ${y - 34} ${boxW} 34 re f`);
        cmds.push('0.710 0.808 0.745 RG 0.6 w');
        cmds.push(`${bx} ${y - 34} ${boxW} 34 re S`);
        cmds.push('0.294 0.369 0.325 rg');
        cmds.push(`BT /F1 7.5 Tf ${bx + 8} ${y - 13} Td (${pdfText(kpi.title)}) Tj ET`);
        cmds.push('0.024 0.306 0.231 rg');
        cmds.push(`BT /F2 11 Tf ${bx + 8} ${y - 27} Td (${pdfText(kpi.val)}) Tj ET`);
      });
      y -= 48;
    }

    // Table Header
    const headerH = 22;
    cmds.push('0.016 0.471 0.341 rg'); // #047857
    cmds.push(`${MARGIN_X} ${y - headerH} ${TABLE_W} ${headerH} re f`);

    let curX = MARGIN_X;
    cmds.push('1 1 1 rg');
    for (const col of columns) {
      cmds.push(`BT /F2 8 Tf ${curX + 5} ${y - 14} Td (${pdfText(col.label)}) Tj ET`);
      curX += col.width;
    }
    y -= headerH;

    // Table Rows
    const rowH = 19;
    if (pageRows.length === 0) {
      cmds.push('0.965 0.980 0.969 rg');
      cmds.push(`${MARGIN_X} ${y - 28} ${TABLE_W} 28 re f`);
      cmds.push('0.71 0.81 0.75 RG 0.5 w');
      cmds.push(`${MARGIN_X} ${y - 28} ${TABLE_W} 28 re S`);
      cmds.push('0.29 0.37 0.33 rg');
      cmds.push(`BT /F1 9 Tf ${MARGIN_X + 12} ${y - 18} Td (Belum ada data pendaftar untuk dicetak.) Tj ET`);
      y -= 28;
    } else {
      pageRows.forEach((item, rIdx) => {
        globalRowIndex += 1;
        const zebra = rIdx % 2 === 1;
        cmds.push(zebra ? '0.929 0.969 0.945 rg' : '1 1 1 rg');
        cmds.push(`${MARGIN_X} ${y - rowH} ${TABLE_W} ${rowH} re f`);

        cmds.push('0.78 0.86 0.81 RG 0.4 w');
        cmds.push(`${MARGIN_X} ${y - rowH} ${TABLE_W} ${rowH} re S`);

        const vals = [
          String(globalRowIndex),
          item.registrationNumber,
          item.nik,
          item.fullName,
          `${item.birthPlace}, ${item.birthDate}`,
          item.biodata.pribadi.jenisKelamin || '-',
          item.previousSchool,
          item.whatsapp,
          `${item.completionPercentage}%`,
          STATUS_META[item.status].label,
        ];

        let cellX = MARGIN_X;
        cmds.push('0.078 0.133 0.106 rg');
        columns.forEach((col, cIdx) => {
          const textVal = fitText(vals[cIdx], col.maxChars);
          cmds.push(`BT /F1 7.8 Tf ${cellX + 5} ${y - 13} Td (${pdfText(textVal)}) Tj ET`);
          cellX += col.width;
        });

        y -= rowH;
      });
    }

    // Signature block on last page if space allows
    if (isLast && y > 110) {
      cmds.push('0.08 0.13 0.11 rg');
      cmds.push(`BT /F1 8.5 Tf ${W - MARGIN_X - 185} ${y - 24} Td (Toyomarto, ${pdfText(printDate)}) Tj ET`);
      cmds.push(`BT /F2 8.5 Tf ${W - MARGIN_X - 185} ${y - 36} Td (Ketua Panitia PMB 2027/2028) Tj ET`);
      cmds.push(`BT /F1 8 Tf ${W - MARGIN_X - 185} ${y - 72} Td (........................................) Tj ET`);
    }

    // Footer bar on every page
    cmds.push('0.71 0.81 0.75 RG 0.6 w');
    cmds.push(`${MARGIN_X} 34 m ${W - MARGIN_X} 34 l S`);
    cmds.push('0.29 0.37 0.33 rg');
    cmds.push(
      `BT /F1 8 Tf ${MARGIN_X} 20 Td (${pdfText(schoolName)}  |  Developer by Panitia PMB 2027/2028) Tj ET`
    );
    cmds.push(
      `BT /F1 8 Tf ${W - MARGIN_X - 85} 20 Td (Halaman ${pIdx + 1} dari ${totalPages}) Tj ET`
    );

    pageStreams.push(cmds.join('\n'));
  }

  // Assemble PDF 1.4 objects
  // Obj 1: Catalog
  // Obj 2: Pages
  // Obj 3: Font F1 (Helvetica)
  // Obj 4: Font F2 (Helvetica-Bold)
  // For each page i: Page Obj (5 + i*2) and Content Stream Obj (6 + i*2)
  const objects: string[] = [];
  const pageObjIds = pageStreams.map((_, i) => 5 + i * 2);

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`
  );
  objects.push(
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`
  );
  objects.push(
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`
  );

  pageStreams.forEach((stream, i) => {
    const pageId = 5 + i * 2;
    const contentId = 6 + i * 2;
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  });

  let pdfBody = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdfBody.length);
    pdfBody += obj;
  }

  const xrefStart = pdfBody.length;
  pdfBody += `xref\n0 ${objects.length + 1}\n`;
  pdfBody += `0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdfBody += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdfBody += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([pdfBody], { type: 'application/pdf' });
  triggerDownload(blob, `Laporan_PMB_2027_2028_Landscape_${stamp}.pdf`);
}

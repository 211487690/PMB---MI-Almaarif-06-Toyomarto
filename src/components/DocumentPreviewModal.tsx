import { useEffect, useState } from 'react';
import { Download, ExternalLink, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import type { UploadedDocument } from '../types/spmb';

interface DocumentPreviewModalProps {
  doc: UploadedDocument | null;
  onClose: () => void;
}

export function DocumentPreviewModal({ doc, onClose }: DocumentPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) return;
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setBlobUrl(null);

    api
      .fetchDocumentBlobUrl(doc.id)
      .then((res) => {
        if (!active) {
          URL.revokeObjectURL(res.url);
          return;
        }
        createdUrl = res.url;
        setBlobUrl(res.url);
        setMimeType(res.mimeType || doc.mimeType);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat dokumen.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [doc]);

  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#052E23]/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${doc.originalName}`}
    >
      <div className="bg-white border border-[#B5CEBE] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold truncate">{doc.originalName}</h3>
            <p className="text-xs text-emerald-100 tabular-nums">
              {(doc.fileSize / 1024).toFixed(0)} KB · {doc.mimeType}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {blobUrl && (
              <a
                href={blobUrl}
                download={doc.originalName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/15 hover:bg-white/25 text-white rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-emerald-100 hover:text-white hover:bg-white/15"
              aria-label="Tutup pratinjau"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#DCE8E0] overflow-auto p-6 flex items-center justify-center min-h-[380px]">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-[#4B5E53]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Memuat dokumen...</span>
            </div>
          ) : error ? (
            <div className="text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">
              {error}
            </div>
          ) : blobUrl && mimeType.startsWith('image/') ? (
            <img
              src={blobUrl}
              alt={doc.originalName}
              className="max-w-full max-h-[70vh] object-contain rounded-lg border border-[#B5CEBE] bg-white"
            />
          ) : blobUrl ? (
            <div className="w-full h-[70vh] flex flex-col gap-3">
              <iframe
                src={blobUrl}
                title={doc.originalName}
                className="w-full flex-1 rounded-lg border border-[#B5CEBE] bg-white"
              />
              <div className="text-center">
                <a
                  href={blobUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka PDF di tab baru jika pratinjau tidak tampil</span>
                </a>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

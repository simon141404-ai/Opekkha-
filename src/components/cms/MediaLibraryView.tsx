import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileAudio,
  FileText,
  FileVideo,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MediaAsset, MediaAssetType } from '../../types';
import { detectMediaType, formatFileSize } from '../../utils/cmsUtils';
import { toBnNum } from '../../utils/helpers';

interface MediaLibraryViewProps {
  assets: MediaAsset[];
  maxUploadSizeMb: number;
  uploaderName: string;
  pickerMode?: boolean;
  onSelectAsset?: (asset: MediaAsset) => void;
  onAddAssets: (assets: MediaAsset[]) => void;
  onUpdateAsset: (asset: MediaAsset) => void;
  onDeleteAsset: (id: string) => void;
}

const ACCEPTED_MIME =
  'image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/mp3,audio/wav,audio/m4a,audio/aac,audio/ogg,video/mp4,video/webm,.pdf,.doc,.docx';

async function compressImageToDataUrl(file: File): Promise<{ url: string; mimeType: string; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 180 * 1024) {
        resolve({ url: rawUrl, mimeType: file.type, sizeBytes: file.size });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ url: rawUrl, mimeType: file.type, sizeBytes: file.size });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const webpUrl = canvas.toDataURL('image/webp', 0.84);
        const approxBytes = Math.round((webpUrl.length * 3) / 4);
        resolve({ url: webpUrl, mimeType: 'image/webp', sizeBytes: approxBytes });
      };
      img.onerror = () => resolve({ url: rawUrl, mimeType: file.type, sizeBytes: file.size });
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const MediaLibraryView: React.FC<MediaLibraryViewProps> = ({
  assets,
  maxUploadSizeMb,
  uploaderName,
  pickerMode = false,
  onSelectAsset,
  onAddAssets,
  onUpdateAsset,
  onDeleteAsset,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MediaAssetType>('all');
  const [dragOver, setDragOver] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [externalName, setExternalName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => assets.find((a) => a.id === selectedId) || null, [assets, selectedId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.altText || '').toLowerCase().includes(q) ||
        (a.caption || '').toLowerCase().includes(q)
      );
    });
  }, [assets, search, typeFilter]);

  const handleFiles = async (files: FileList | null, replaceTarget?: MediaAsset) => {
    if (!files || files.length === 0) return;
    const maxBytes = maxUploadSizeMb * 1024 * 1024;
    const added: MediaAsset[] = [];
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      if (file.size > maxBytes) {
        errors.push(`${file.name} (${toBnNum(maxUploadSizeMb)} MB সীমা ছাড়িয়েছে)`);
        continue;
      }
      const mediaType = detectMediaType(file.type, file.name);
      try {
        let url = '';
        let mimeType = file.type;
        let sizeBytes = file.size;

        if (mediaType === 'image') {
          const result = await compressImageToDataUrl(file);
          url = result.url;
          mimeType = result.mimeType;
          sizeBytes = result.sizeBytes;
        } else {
          url = URL.createObjectURL(file);
        }

        if (replaceTarget) {
          onUpdateAsset({
            ...replaceTarget,
            name: file.name,
            type: mediaType,
            mimeType,
            sizeBytes,
            url,
            uploadedAt: new Date().toLocaleDateString('bn-BD'),
          });
          setUploadNotice(`“${file.name}” প্রতিস্থাপন করা হয়েছে`);
          return;
        }

        added.push({
          id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          type: mediaType,
          mimeType,
          sizeBytes,
          url,
          altText: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' '),
          caption: '',
          description: '',
          uploadedBy: uploaderName,
          uploadedAt: new Date().toLocaleDateString('bn-BD'),
        });
      } catch {
        errors.push(`${file.name} আপলোড ব্যর্থ`);
      }
    }

    if (added.length > 0) {
      onAddAssets(added);
      setSelectedId(added[0].id);
      setUploadNotice(
        `${toBnNum(added.length)}টি ফাইল যুক্ত হয়েছে${errors.length > 0 ? ` · ব্যর্থ: ${errors.join(', ')}` : ''}`
      );
    } else if (errors.length > 0) {
      setUploadNotice(errors.join(', '));
    }
  };

  const handleAddExternal = (e: React.FormEvent) => {
    e.preventDefault();
    const url = externalUrl.trim();
    if (!url || !/^https?:\/\//i.test(url)) return;
    const guessedName = externalName.trim() || url.split('/').pop()?.split('?')[0] || 'media-link';
    const type = detectMediaType('', url);
    const asset: MediaAsset = {
      id: `media-${Date.now()}`,
      name: guessedName,
      type,
      mimeType: type === 'image' ? 'image/jpeg' : type === 'audio' ? 'audio/mpeg' : type === 'video' ? 'video/mp4' : 'application/octet-stream',
      sizeBytes: 0,
      url,
      altText: guessedName,
      uploadedBy: uploaderName,
      uploadedAt: new Date().toLocaleDateString('bn-BD'),
    };
    onAddAssets([asset]);
    setSelectedId(asset.id);
    setExternalUrl('');
    setExternalName('');
    setUploadNotice('বাহ্যিক মিডিয়া URL লাইব্রেরিতে যুক্ত হয়েছে');
  };

  const copyUrl = async (asset: MediaAsset) => {
    try {
      await navigator.clipboard.writeText(asset.url);
      setCopiedId(asset.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const renderIcon = (type: MediaAssetType) => {
    if (type === 'audio') return <FileAudio className="h-8 w-8" />;
    if (type === 'video') return <FileVideo className="h-8 w-8" />;
    if (type === 'document') return <FileText className="h-8 w-8" />;
    return <ImageIcon className="h-8 w-8" />;
  };

  return (
    <div className="space-y-5">
      {/* Header & Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className="rounded-lg border-2 border-dashed p-6 text-center transition-colors"
        style={{
          borderColor: dragOver ? 'var(--primary)' : 'var(--border)',
          backgroundColor: dragOver ? 'var(--surface-muted)' : 'var(--surface)',
        }}
      >
        <Upload className="mx-auto h-7 w-7 mb-2" style={{ color: 'var(--primary)' }} />
        <p className="font-editorial text-lg font-bold">ফাইল আপলোড বা Drag & Drop করুন</p>
        <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
          ছবি (JPG, PNG, WebP, GIF — স্বয়ংক্রিয়ভাবে WebP-তে কম্প্রেসড) · অডিও (MP3, WAV, M4A) · ভিডিও (MP4, WebM) · PDF/DOCX · সর্বোচ্চ {toBnNum(maxUploadSizeMb)} MB
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            <Upload className="h-3.5 w-3.5" /> ফাইল নির্বাচন করুন
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_MIME}
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept={ACCEPTED_MIME}
            className="hidden"
            onChange={(e) => {
              if (selected) void handleFiles(e.target.files, selected);
              e.target.value = '';
            }}
          />
        </div>

        {/* Add External Media URL */}
        <form onSubmit={handleAddExternal} className="mt-4 flex flex-col sm:flex-row gap-2 max-w-2xl mx-auto pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
          <input
            type="url"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            placeholder="অথবা HTTPS ইমেজ/অডিও/ভিডিও URL যুক্ত করুন..."
            className="flex-1 rounded-md border px-3 py-1.5 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <input
            type="text"
            value={externalName}
            onChange={(e) => setExternalName(e.target.value)}
            placeholder="নাম (ঐচ্ছিক)"
            className="sm:w-36 rounded-md border px-3 py-1.5 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <button
            type="submit"
            className="rounded-md border px-3.5 py-1.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
            style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}
          >
            URL যুক্ত করুন
          </button>
        </form>

        {uploadNotice && (
          <p className="mt-3 text-xs font-medium" style={{ color: 'var(--primary)' }}>
            {uploadNotice}
          </p>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ফাইলের নাম বা Alt টেক্সট খুঁজুন..."
            className="w-full rounded-md border pl-9 pr-3 py-2 text-xs outline-none"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            ['all', `সব (${toBnNum(assets.length)})`],
            ['image', 'ছবি'],
            ['audio', 'অডিও'],
            ['video', 'ভিডিও'],
            ['document', 'ডকুমেন্ট'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTypeFilter(id)}
              className="rounded-md border px-3 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: typeFilter === id ? 'var(--primary)' : 'var(--surface)',
                borderColor: typeFilter === id ? 'var(--primary)' : 'var(--border)',
                color: typeFilter === id ? 'var(--primary-ink)' : 'var(--text)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid + Inspector */}
      <div className={`grid gap-5 ${selected ? 'lg:grid-cols-12' : ''}`}>
        <div className={selected ? 'lg:col-span-8' : ''}>
          {filtered.length === 0 ? (
            <div
              className="rounded-lg border p-12 text-center text-sm"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text-muted)' }}
            >
              কোনো মিডিয়া ফাইল পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filtered.map((asset) => {
                const active = selectedId === asset.id;
                return (
                  <div
                    key={asset.id}
                    onClick={() => setSelectedId(asset.id)}
                    className="group cursor-pointer overflow-hidden rounded-lg border transition-all"
                    style={{
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                      backgroundColor: 'var(--surface)',
                      boxShadow: active ? '0 0 0 1px var(--primary)' : 'none',
                    }}
                  >
                    <div
                      className="aspect-[4/3] w-full overflow-hidden flex items-center justify-center relative"
                      style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
                    >
                      {asset.type === 'image' ? (
                        <img
                          src={asset.url}
                          alt={asset.altText || asset.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        renderIcon(asset.type)
                      )}
                      {pickerMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectAsset?.(asset);
                          }}
                          className="absolute bottom-2 right-2 rounded px-2 py-1 text-[11px] font-semibold opacity-95"
                          style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                        >
                          নির্বাচন
                        </button>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-medium truncate">{asset.name}</p>
                      <p className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {asset.type} {asset.sizeBytes > 0 ? `· ${formatFileSize(asset.sizeBytes)}` : '· URL'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Details Inspector */}
        {selected && (
          <aside
            className="lg:col-span-4 rounded-lg border p-4 space-y-4 h-fit"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-sm font-bold">ফাইলের বিস্তারিত</h3>
              <button type="button" onClick={() => setSelectedId(null)} className="p-1 opacity-70 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-md overflow-hidden border" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}>
              {selected.type === 'image' ? (
                <img src={selected.url} alt={selected.altText || selected.name} className="w-full max-h-48 object-contain" />
              ) : selected.type === 'audio' ? (
                <div className="p-4">
                  <audio controls src={selected.url} className="w-full" />
                </div>
              ) : selected.type === 'video' ? (
                <video controls src={selected.url} className="w-full max-h-48" />
              ) : (
                <div className="p-8 flex flex-col items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <FileText className="h-8 w-8" />
                  <span>{selected.name}</span>
                </div>
              )}
            </div>

            <div className="text-[11px] space-y-1 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              <p>ফরম্যাট: {selected.mimeType} {selected.sizeBytes > 0 ? `· ${formatFileSize(selected.sizeBytes)}` : ''}</p>
              <p>আপলোড: {selected.uploadedAt} · {selected.uploadedBy}</p>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">ফাইলের নাম (Rename)</label>
                <input
                  type="text"
                  value={selected.name}
                  onChange={(e) => onUpdateAsset({ ...selected, name: e.target.value })}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Alt Text (SEO)</label>
                <input
                  type="text"
                  value={selected.altText || ''}
                  onChange={(e) => onUpdateAsset({ ...selected, altText: e.target.value })}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Caption</label>
                <input
                  type="text"
                  value={selected.caption || ''}
                  onChange={(e) => onUpdateAsset({ ...selected, caption: e.target.value })}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={selected.description || ''}
                  onChange={(e) => onUpdateAsset({ ...selected, description: e.target.value })}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              {pickerMode && (
                <button
                  type="button"
                  onClick={() => onSelectAsset?.(selected)}
                  className="flex-1 rounded-md px-3 py-1.5 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  এডিটরে যুক্ত করুন
                </button>
              )}
              <button
                type="button"
                onClick={() => void copyUrl(selected)}
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                {copiedId === selected.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedId === selected.id ? 'কপি হয়েছে' : 'URL কপি'}
              </button>
              <button
                type="button"
                onClick={() => replaceInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" /> বদলান
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteAsset(selected.id);
                  setSelectedId(null);
                }}
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs"
                style={{ borderColor: 'var(--border)', color: '#B44332' }}
              >
                <Trash2 className="h-3.5 w-3.5" /> মুছুন
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

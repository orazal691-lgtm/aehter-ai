'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FolderOpen,
  Upload,
  Search,
  LayoutGrid,
  List,
  Eye,
  Download,
  Trash2,
  X,
  FileText,
  FileArchive,
  FileVideo,
  FileImage,
  FileCode2,
  File as FileIcon,
  HardDrive,
  Loader2,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ExternalLink,
  MessageSquare,
  Cloud,
  Server,
  RefreshCw,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useApp } from '@/components/AppProvider';
import {
  formatStorageSize,
  LIBRARY_CATEGORY_LABELS,
  LIBRARY_UPLOAD_ACCEPT,
  type FileCategory,
  type FileCategoryFilter,
  type FileSortOption,
  type LibraryFileItem,
  type StorageSummary,
} from '@/lib/file-library';

const CATEGORY_ORDER: FileCategoryFilter[] = [
  'all',
  'pdf',
  'images',
  'documents',
  'videos',
  'archives',
  'others',
];

function getCategoryStyle(category: FileCategory): {
  icon: typeof FileIcon;
  color: string;
  bg: string;
  border: string;
  label: string;
} {
  switch (category) {
    case 'pdf':
      return {
        icon: FileText,
        color: 'text-rose-400',
        bg: 'bg-rose-500/15',
        border: 'border-rose-400/30',
        label: 'PDF',
      };
    case 'images':
      return {
        icon: FileImage,
        color: 'text-pink-400',
        bg: 'bg-pink-500/15',
        border: 'border-pink-400/30',
        label: 'Image',
      };
    case 'documents':
      return {
        icon: FileCode2,
        color: 'text-blue-400',
        bg: 'bg-blue-500/15',
        border: 'border-blue-400/30',
        label: 'Document',
      };
    case 'videos':
      return {
        icon: FileVideo,
        color: 'text-amber-400',
        bg: 'bg-amber-500/15',
        border: 'border-amber-400/30',
        label: 'Video',
      };
    case 'archives':
      return {
        icon: FileArchive,
        color: 'text-purple-400',
        bg: 'bg-purple-500/15',
        border: 'border-purple-400/30',
        label: 'Archive',
      };
    default:
      return {
        icon: FileIcon,
        color: 'text-cyan-400',
        bg: 'bg-cyan-500/15',
        border: 'border-cyan-400/30',
        label: 'Other',
      };
  }
}

export default function LibraryPage() {
  const { user, authLoading, toast } = useApp();

  const [files, setFiles] = useState<LibraryFileItem[]>([]);
  const [storage, setStorage] = useState<StorageSummary | null>(null);
  const [categoryCounts, setCategoryCounts] = useState<Record<FileCategoryFilter, number>>({
    all: 0,
    pdf: 0,
    images: 0,
    documents: 0,
    videos: 0,
    archives: 0,
    others: 0,
  });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState<FileCategoryFilter>('all');
  const [sort, setSort] = useState<FileSortOption>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 24,
    total: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Preview Modal State
  const [previewFile, setPreviewFile] = useState<LibraryFileItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<LibraryFileItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Debounce filename search
  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(id);
  }, [searchInput]);

  const loadLibrary = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({
          category,
          sort,
          page: String(page),
          pageSize: '24',
        });
        if (debouncedQuery) params.set('q', debouncedQuery);

        const res = await fetch(`/api/files?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setError(data?.error || 'Could not load your file library.');
          return;
        }
        setFiles(data?.files || []);
        if (data?.storage) setStorage(data.storage);
        if (data?.categoryCounts) setCategoryCounts(data.categoryCounts);
        if (data?.pagination) setPagination(data.pagination);
      } catch {
        setError('Network error while loading your Library.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, category, sort, page, debouncedQuery]
  );

  useEffect(() => {
    if (!authLoading) {
      loadLibrary();
    }
  }, [authLoading, loadLibrary]);

  const uploadFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setUploading(true);
    let successCount = 0;
    try {
      for (const file of arr) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/files', { method: 'POST', body: fd });
        const data = await res.json().catch(() => ({ error: 'Upload failed' }));
        if (!res.ok) {
          toast(data.error || `Failed to upload ${file.name}`, 'error');
        } else {
          successCount += 1;
          if (data.storage) setStorage(data.storage);
        }
      }
      if (successCount > 0) {
        toast(
          `Uploaded ${successCount} file${successCount === 1 ? '' : 's'} to your Library`,
          'success'
        );
        setPage(1);
        await loadLibrary({ silent: true });
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openPreview = async (item: LibraryFileItem) => {
    setPreviewFile(item);
    setPreviewUrl(null);
    setPreviewText(null);
    setPreviewError(null);

    if (item.previewKind === 'none') return;

    setPreviewLoading(true);
    try {
      if (item.previewKind === 'text') {
        const res = await fetch(`/api/files/${item.id}?meta=true`, { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setPreviewError(data?.error || 'Could not load file preview.');
          return;
        }
        if (data?.file?.extractedText) {
          setPreviewText(data.file.extractedText);
        } else {
          const rawRes = await fetch(`/api/files/${item.id}`, { cache: 'no-store' });
          if (rawRes.ok) {
            const rawTxt = await rawRes.text();
            setPreviewText(rawTxt.slice(0, 60_000));
          } else {
            setPreviewError('Could not load text preview.');
          }
        }
        return;
      }

      const res = await fetch(`/api/files/${item.id}?signed=true`, { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        setPreviewError(data?.error || 'Could not generate secure preview link.');
        return;
      }
      setPreviewUrl(data.url);
    } catch {
      setPreviewError('Unable to preview this file right now.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownload = async (item: LibraryFileItem) => {
    try {
      const res = await fetch(`/api/files/${item.id}?signed=true&download=true`, {
        cache: 'no-store',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        toast(data?.error || 'Could not start download.', 'error');
        return;
      }
      const a = document.createElement('a');
      a.href = data.url;
      a.download = item.originalName;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      toast('Download failed. Please try again.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/files/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setDeleteError(
          data?.error ||
            'Could not confirm deletion from storage and database. The file was not removed.'
        );
        return;
      }

      const reclaimed = formatStorageSize(data.releasedBytes || deleteTarget.sizeBytes);
      const removedName = deleteTarget.originalName;
      if (data.storage) setStorage(data.storage);
      if (previewFile?.id === deleteTarget.id) setPreviewFile(null);
      setDeleteTarget(null);
      toast(`Deleted "${removedName}" — released ${reclaimed}`, 'success');

      // If deleting the last item on a later page, step back cleanly
      if (files.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await loadLibrary({ silent: true });
      }
    } catch {
      setDeleteError('Network error while deleting file. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const barColor =
    (storage?.usagePercent || 0) >= 90
      ? 'from-rose-500 via-orange-500 to-rose-400'
      : (storage?.usagePercent || 0) >= 75
      ? 'from-amber-500 via-orange-400 to-yellow-300'
      : 'from-purple-500 via-blue-500 to-cyan-400';

  const formatDate = (iso: string) => {
    if (!mounted) return iso.slice(0, 10);
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <AppShell>
      <div
        className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 relative min-h-full"
        onDragOver={(e) => {
          if (!user) return;
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragActive(false);
        }}
        onDrop={(e) => {
          if (!user) return;
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files);
        }}
      >
        {/* Drag-and-Drop Overlay */}
        <AnimatePresence>
          {dragActive && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-md flex items-center justify-center p-6 pointer-events-none"
            >
              <div className="liquid-glow-border rounded-3xl p-10 text-center space-y-3 max-w-md w-full">
                <Upload className="h-10 w-10 text-cyan-400 mx-auto" />
                <div className="font-display text-xl font-bold">Drop files to upload</div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Saved directly to your private EATHER AI Library
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-400">
              <FolderOpen className="h-4 w-4" />
              <span>Private File Library</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Your <span className="text-gradient-eather">Library</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Preview, download, search, and manage every file uploaded across chats and studios.
            </p>
          </div>

          {user && (
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept={LIBRARY_UPLOAD_ACCEPT}
                onChange={(e) => e.target.files && uploadFiles(e.target.files)}
              />
              <button
                onClick={() => loadLibrary({ silent: true })}
                disabled={refreshing || loading}
                className="btn-glass rounded-xl px-3 py-2.5 text-xs font-medium inline-flex items-center gap-1.5"
                title="Refresh Library"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="btn-eather rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>{uploading ? 'Uploading…' : 'Upload File'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Auth Gate */}
        {!authLoading && !user ? (
          <div className="liquid-glow-border rounded-3xl p-8 sm:p-12 text-center space-y-4 max-w-xl mx-auto mt-10">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-purple-600/30 to-cyan-500/25 border border-purple-400/35 flex items-center justify-center mx-auto">
              <FolderOpen className="h-7 w-7 text-cyan-400" />
            </div>
            <h2 className="font-display text-xl font-bold">Sign in to access your Library</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Your private Library securely stores all uploaded PDFs, images, documents, videos, and archives — visible only to your account.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/auth" className="btn-eather rounded-xl px-6 py-2.5 text-sm font-semibold">
                Sign In
              </Link>
              <Link href="/auth?mode=register" className="btn-glass rounded-xl px-6 py-2.5 text-sm font-semibold">
                Create Free Account
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Storage Dashboard */}
            <div className="liquid-glass rounded-3xl p-5 sm:p-6 border border-[var(--border-glass)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-purple-600/25 to-cyan-500/20 border border-cyan-400/30 flex items-center justify-center">
                    <HardDrive className="h-5 w-5 text-cyan-400" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Storage Usage</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {storage ? `${storage.planName} Plan · Calculated from actual file sizes` : 'Loading usage…'}
                    </div>
                  </div>
                </div>

                {storage && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium border ${
                      storage.backend === 'supabase'
                        ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300'
                        : storage.backend === 'local'
                        ? 'bg-amber-500/12 border-amber-400/30 text-amber-300'
                        : 'bg-rose-500/12 border-rose-400/30 text-rose-300'
                    }`}
                  >
                    {storage.backend === 'supabase' ? (
                      <>
                        <Cloud className="h-3.5 w-3.5" />
                        <span>Private Bucket: {storage.bucket}</span>
                      </>
                    ) : storage.backend === 'local' ? (
                      <>
                        <Server className="h-3.5 w-3.5" />
                        <span>Local Dev Storage</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Storage Setup Required</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              {/* Usage Bar */}
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`}
                    style={{ width: `${Math.min(100, storage?.usagePercent || 0)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{storage ? `${storage.usagePercent.toFixed(1)}% used` : '—'}</span>
                  <span>
                    {storage
                      ? `${formatStorageSize(storage.usedBytes)} of ${formatStorageSize(storage.limitBytes)}`
                      : '—'}
                  </span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                {[
                  {
                    label: 'Storage Used',
                    value: storage ? formatStorageSize(storage.usedBytes) : '—',
                    accent: 'text-purple-300',
                  },
                  {
                    label: 'Storage Limit',
                    value: storage ? formatStorageSize(storage.limitBytes) : '—',
                    accent: 'text-cyan-300',
                  },
                  {
                    label: 'Available Space',
                    value: storage ? formatStorageSize(storage.availableBytes) : '—',
                    accent: 'text-emerald-300',
                  },
                  {
                    label: 'Uploaded Files',
                    value: storage ? String(storage.fileCount) : '—',
                    accent: 'text-blue-300',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl p-3.5 bg-white/5 border border-[var(--border-glass)]"
                  >
                    <div className="text-[11px] text-[var(--text-muted)]">{stat.label}</div>
                    <div className={`font-display text-lg sm:text-xl font-bold mt-0.5 ${stat.accent}`}>
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Search, Filter, Sort & View Controls */}
            <div className="space-y-3">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                  <input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search files by filename..."
                    className="input-eather w-full rounded-xl pl-10 pr-9 py-2.5 text-sm"
                  />
                  {searchInput && (
                    <button
                      onClick={() => setSearchInput('')}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value as FileSortOption);
                      setPage(1);
                    }}
                    className="input-eather rounded-xl px-3 py-2.5 text-xs sm:text-sm"
                    aria-label="Sort files"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="name">Filename (A–Z)</option>
                    <option value="size_desc">Largest size</option>
                    <option value="size_asc">Smallest size</option>
                  </select>

                  <div className="flex items-center p-1 rounded-xl liquid-glass border border-[var(--border-glass)]">
                    <button
                      onClick={() => setViewMode('grid')}
                      className={`p-2 rounded-lg transition ${
                        viewMode === 'grid'
                          ? 'bg-purple-600/35 text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                      title="Grid View"
                      aria-label="Grid View"
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setViewMode('list')}
                      className={`p-2 rounded-lg transition ${
                        viewMode === 'list'
                          ? 'bg-purple-600/35 text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                      title="List View"
                      aria-label="List View"
                    >
                      <List className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Category Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CATEGORY_ORDER.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => {
                        setCategory(cat);
                        setPage(1);
                      }}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium border transition inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-gradient-to-r from-purple-600/35 to-cyan-500/30 border-cyan-400/50 text-white'
                          : 'liquid-glass border-[var(--border-glass)] text-[var(--text-secondary)] hover:border-cyan-400/35'
                      }`}
                    >
                      <span>{LIBRARY_CATEGORY_LABELS[cat]}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/10">
                        {categoryCounts[cat] ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Error Notice */}
            {error && (
              <div className="rounded-2xl p-4 bg-rose-500/12 border border-rose-400/35 text-xs text-rose-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  onClick={() => loadLibrary()}
                  className="btn-glass rounded-lg px-3 py-1 text-xs shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* File Listing */}
            {loading ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-52 rounded-2xl bg-white/5 animate-pulse border border-[var(--border-glass)]" />
                ))}
              </div>
            ) : files.length === 0 ? (
              <div className="liquid-glass rounded-3xl p-10 text-center space-y-3 border border-[var(--border-glass)]">
                <FolderOpen className="h-10 w-10 text-cyan-400/80 mx-auto" />
                <div className="font-display font-bold text-lg">
                  {debouncedQuery || category !== 'all'
                    ? 'No matching files found'
                    : 'Your Library is empty'}
                </div>
                <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                  {debouncedQuery || category !== 'all'
                    ? 'Try clearing your search or choosing a different file type filter.'
                    : 'Upload PDFs, images, Word/Excel documents, ZIP archives, MP4 videos, or attach files in any chat — everything appears here automatically.'}
                </p>
                {debouncedQuery || category !== 'all' ? (
                  <button
                    onClick={() => {
                      setSearchInput('');
                      setDebouncedQuery('');
                      setCategory('all');
                      setPage(1);
                    }}
                    className="btn-glass rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    Clear Filters
                  </button>
                ) : (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-eather rounded-xl px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-2"
                  >
                    <Upload className="h-4 w-4" /> Upload Your First File
                  </button>
                )}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {files.map((item) => {
                  const style = getCategoryStyle(item.category);
                  const Icon = style.icon;
                  return (
                    <div
                      key={item.id}
                      className="liquid-glass rounded-2xl border border-[var(--border-glass)] hover:border-cyan-400/40 transition flex flex-col overflow-hidden group"
                    >
                      {/* Thumbnail / Icon Header */}
                      <button
                        type="button"
                        onClick={() => openPreview(item)}
                        className="relative h-36 w-full bg-black/25 flex items-center justify-center overflow-hidden border-b border-[var(--border-glass)]"
                      >
                        {item.previewKind === 'image' ? (
                          <img
                            src={`/api/files/${item.id}`}
                            alt={item.originalName}
                            loading="lazy"
                            className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <div
                            className={`h-16 w-16 rounded-2xl ${style.bg} border ${style.border} flex items-center justify-center group-hover:scale-105 transition`}
                          >
                            <Icon className={`h-8 w-8 ${style.color}`} />
                          </div>
                        )}
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-black/60 border border-white/15 text-white backdrop-blur-md">
                          {item.extension || style.label}
                        </span>
                      </button>

                      {/* Meta */}
                      <div className="p-3.5 flex-1 flex flex-col gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate" title={item.originalName}>
                            {item.originalName}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] mt-1">
                            <span>{formatStorageSize(item.sizeBytes)}</span>
                            <span>{formatDate(item.createdAt)}</span>
                          </div>
                        </div>

                        {item.conversationId && (
                          <Link
                            href={`/chat?c=${item.conversationId}`}
                            className="inline-flex items-center gap-1 text-[10px] text-cyan-400 hover:underline truncate"
                            title={item.conversationTitle || 'Open linked chat'}
                          >
                            <MessageSquare className="h-3 w-3 shrink-0" />
                            <span className="truncate">{item.conversationTitle || 'Linked chat'}</span>
                          </Link>
                        )}

                        <div className="mt-auto pt-2 border-t border-[var(--border-glass)] flex items-center gap-1.5">
                          <button
                            onClick={() => openPreview(item)}
                            className="btn-glass flex-1 rounded-xl py-1.5 text-[11px] font-medium inline-flex items-center justify-center gap-1"
                            title="Preview / Open"
                          >
                            <Eye className="h-3.5 w-3.5 text-cyan-400" />
                            <span>{item.previewKind === 'none' ? 'Details' : 'Preview'}</span>
                          </button>
                          <button
                            onClick={() => handleDownload(item)}
                            className="btn-glass rounded-xl p-1.5"
                            title="Download"
                            aria-label={`Download ${item.originalName}`}
                          >
                            <Download className="h-3.5 w-3.5 text-purple-300" />
                          </button>
                          <button
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(item);
                            }}
                            className="btn-glass rounded-xl p-1.5 hover:border-rose-400/50 hover:bg-rose-500/15"
                            title="Delete"
                            aria-label={`Delete ${item.originalName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* List View */
              <div className="liquid-glass rounded-2xl border border-[var(--border-glass)] overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="border-b border-[var(--border-glass)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <tr>
                      <th className="py-3 px-4">File Name</th>
                      <th className="py-3 px-3">Type</th>
                      <th className="py-3 px-3">Size</th>
                      <th className="py-3 px-3">Uploaded</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-glass)]/60">
                    {files.map((item) => {
                      const style = getCategoryStyle(item.category);
                      const Icon = style.icon;
                      return (
                        <tr key={item.id} className="hover:bg-white/5 transition">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`h-9 w-9 rounded-xl ${style.bg} border ${style.border} flex items-center justify-center shrink-0 overflow-hidden`}
                              >
                                {item.previewKind === 'image' ? (
                                  <img
                                    src={`/api/files/${item.id}`}
                                    alt={item.originalName}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Icon className={`h-4 w-4 ${style.color}`} />
                                )}
                              </div>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => openPreview(item)}
                                  className="font-semibold text-sm truncate max-w-[280px] block hover:text-cyan-400 transition text-left"
                                  title={item.originalName}
                                >
                                  {item.originalName}
                                </button>
                                {item.conversationId && (
                                  <Link
                                    href={`/chat?c=${item.conversationId}`}
                                    className="text-[10px] text-cyan-400/90 hover:underline inline-flex items-center gap-1"
                                  >
                                    <MessageSquare className="h-2.5 w-2.5" />
                                    {item.conversationTitle || 'Linked chat'}
                                  </Link>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${style.bg} ${style.color} border ${style.border}`}>
                              {item.extension || style.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-[var(--text-secondary)]">
                            {formatStorageSize(item.sizeBytes)}
                          </td>
                          <td className="py-3 px-3 text-[var(--text-muted)]">
                            {formatDate(item.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openPreview(item)}
                                className="btn-glass rounded-lg p-1.5"
                                title={item.previewKind === 'none' ? 'Details' : 'Preview'}
                              >
                                <Eye className="h-3.5 w-3.5 text-cyan-400" />
                              </button>
                              <button
                                onClick={() => handleDownload(item)}
                                className="btn-glass rounded-lg p-1.5"
                                title="Download"
                              >
                                <Download className="h-3.5 w-3.5 text-purple-300" />
                              </button>
                              <button
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(item);
                                }}
                                className="btn-glass rounded-lg p-1.5 hover:bg-rose-500/15 hover:border-rose-400/50"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-2 text-xs text-[var(--text-muted)]">
                <span>
                  Showing page <strong className="text-[var(--text-primary)]">{pagination.page}</strong> of{' '}
                  <strong className="text-[var(--text-primary)]">{pagination.totalPages}</strong> ({pagination.total} files)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={!pagination.hasPrev}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn-glass rounded-xl px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    disabled={!pagination.hasNext}
                    onClick={() => setPage((p) => p + 1)}
                    className="btn-glass rounded-xl px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Preview Modal */}
      <AnimatePresence>
        {previewFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setPreviewFile(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="liquid-glass-strong max-w-4xl w-full max-h-[88vh] rounded-3xl border border-purple-500/35 flex flex-col overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-glass)]">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm sm:text-base truncate">
                    {previewFile.originalName}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {(previewFile.extension || previewFile.mimeType).toUpperCase()} ·{' '}
                    {formatStorageSize(previewFile.sizeBytes)} · {formatDate(previewFile.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {previewUrl && (
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-glass rounded-xl p-2"
                      title="Open in new tab"
                    >
                      <ExternalLink className="h-4 w-4 text-cyan-400" />
                    </a>
                  )}
                  <button
                    onClick={() => handleDownload(previewFile)}
                    className="btn-glass rounded-xl px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5 text-purple-300" />
                    <span className="hidden sm:inline">Download</span>
                  </button>
                  <button
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(previewFile);
                    }}
                    className="btn-glass rounded-xl p-2 hover:bg-rose-500/15"
                    title="Delete file"
                  >
                    <Trash2 className="h-4 w-4 text-rose-400" />
                  </button>
                  <button
                    onClick={() => setPreviewFile(null)}
                    className="p-2 rounded-xl hover:bg-white/10"
                    aria-label="Close preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-auto p-5 flex items-center justify-center min-h-[280px] bg-black/25">
                {previewLoading ? (
                  <div className="flex items-center gap-2 text-xs text-cyan-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Preparing secure preview…</span>
                  </div>
                ) : previewError ? (
                  <div className="text-center space-y-3 max-w-md">
                    <AlertTriangle className="h-8 w-8 text-amber-400 mx-auto" />
                    <p className="text-xs text-[var(--text-secondary)]">{previewError}</p>
                    <button
                      onClick={() => handleDownload(previewFile)}
                      className="btn-eather rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" /> Download File
                    </button>
                  </div>
                ) : previewFile.previewKind === 'image' && previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={previewFile.originalName}
                    className="max-h-[68vh] max-w-full rounded-2xl object-contain"
                  />
                ) : previewFile.previewKind === 'video' && previewUrl ? (
                  <video
                    src={previewUrl}
                    controls
                    className="max-h-[68vh] max-w-full rounded-2xl bg-black"
                  />
                ) : previewFile.previewKind === 'pdf' && previewUrl ? (
                  <iframe
                    src={previewUrl}
                    title={previewFile.originalName}
                    className="w-full h-[68vh] rounded-2xl bg-white"
                  />
                ) : previewFile.previewKind === 'text' && previewText !== null ? (
                  <pre className="w-full max-h-[68vh] overflow-auto rounded-2xl p-4 bg-black/45 border border-[var(--border-glass)] text-xs font-mono whitespace-pre-wrap text-[var(--text-primary)] self-start">
                    {previewText || '(Empty text file)'}
                  </pre>
                ) : (
                  (() => {
                    const style = getCategoryStyle(previewFile.category);
                    const Icon = style.icon;
                    return (
                      <div className="text-center space-y-4 py-8">
                        <div
                          className={`h-20 w-20 rounded-3xl ${style.bg} border ${style.border} flex items-center justify-center mx-auto`}
                        >
                          <Icon className={`h-10 w-10 ${style.color}`} />
                        </div>
                        <div className="space-y-1">
                          <div className="font-display font-bold text-base">
                            Preview not available for this format
                          </div>
                          <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                            {previewFile.mimeType} · {formatStorageSize(previewFile.sizeBytes)}. Download the file to open it on your device.
                          </p>
                        </div>
                        <button
                          onClick={() => handleDownload(previewFile)}
                          className="btn-eather rounded-xl px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-2"
                        >
                          <Download className="h-4 w-4" /> Download File
                        </button>
                      </div>
                    );
                  })()
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => !deleting && setDeleteTarget(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 border border-rose-500/40 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center shrink-0">
                  <Trash2 className="h-5 w-5 text-rose-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-lg">Delete file permanently?</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    This permanently removes <strong className="break-all text-white">{deleteTarget.originalName}</strong> (
                    {formatStorageSize(deleteTarget.sizeBytes)}) from storage and your database. Your{' '}
                    <strong>{formatStorageSize(deleteTarget.sizeBytes)}</strong> of storage space will be released immediately.
                  </p>
                </div>
              </div>

              {deleteError && (
                <div className="rounded-xl p-3 bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="btn-glass rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  disabled={deleting}
                  onClick={confirmDelete}
                  className="rounded-xl px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center gap-1.5 disabled:opacity-60 transition"
                >
                  {deleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>{deleting ? 'Deleting…' : 'Delete Permanently'}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}

import React, { useState } from 'react';
import { Download, Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import { downloadCsvTemplate, importProductsCsv } from '../../services/adminMarketplaceApi';

export default function BulkImportTab({ showToast, onImportComplete }) {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('create_only');
  const [dryRun, setDryRun] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleDownloadTemplate = async () => {
    setError('');
    try {
      await downloadCsvTemplate();
      showToast?.('CSV template downloaded.', 'success');
    } catch (err) {
      setError(err.message || 'Unable to download template.');
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a CSV file first.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res = await importProductsCsv(file, { mode, dryRun });
      setResult(res);
      showToast?.(res?.summary || 'Import processed.', res?.error_count > 0 ? 'error' : 'success');
      if (!dryRun && onImportComplete) onImportComplete();
    } catch (err) {
      setError(err.message || 'CSV import failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="p-6 bg-[#EFEDE8]/50 border border-[#D8D6D1] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-xs uppercase tracking-widest font-bold text-[#000000]">
            Scalable Supplier CSV Importer
          </h3>
          <p className="text-xs text-[#555555] leading-relaxed">
            Import thousands of catalog records in validated batches. Existing SKUs are never
            overwritten silently — choose <strong>Create Only</strong> to skip existing SKUs, or
            explicitly select <strong>Upsert</strong> to update matching SKUs.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="bg-[#181818] text-[#EFEDE8] px-5 py-3 text-xs uppercase tracking-widest font-bold inline-flex items-center gap-2 hover:bg-[#000000] shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download CSV Template</span>
        </button>
      </div>

      <form onSubmit={handleImport} className="p-8 border border-[#D8D6D1] bg-[#F7F7F5] space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <label className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
              CSV File (.csv, UTF-8)
            </label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#333333] file:mr-3 file:py-2 file:px-4 file:border file:border-[#000000] file:bg-[#EFEDE8] file:text-[10px] file:uppercase file:tracking-widest file:font-bold"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] uppercase tracking-widest font-bold text-[#777777] block">
              Import Mode
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#EFEDE8] border border-[#D8D6D1] text-xs"
            >
              <option value="create_only">Create Only (skip existing SKUs safely)</option>
              <option value="upsert">Upsert (update matching SKUs explicitly)</option>
            </select>
          </div>

          <div className="space-y-2 flex flex-col justify-end">
            <label className="flex items-center gap-2 text-xs text-[#333333] pb-2">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(e) => setDryRun(e.target.checked)}
              />
              <span>Dry Run (validate only, no database writes)</span>
            </label>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !file}
          className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold inline-flex items-center gap-2 hover:bg-[#333333] disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          <span>{busy ? 'PROCESSING CSV...' : dryRun ? 'VALIDATE CSV (DRY RUN)' : 'IMPORT PRODUCTS'}</span>
        </button>
      </form>

      {result && (
        <div className="space-y-6">
          <div className="p-6 bg-[#EFEDE8]/50 border border-[#D8D6D1] space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#000000]">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>
                {result.dry_run ? 'Dry-Run Validation Report' : 'Import Complete'} ({result.mode})
              </span>
            </div>
            <p className="text-xs text-[#333333]">{result.summary}</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              {[
                { label: 'Total Rows', val: result.total_rows },
                { label: 'Created', val: result.created_count },
                { label: 'Updated', val: result.updated_count },
                { label: 'Skipped', val: result.skipped_count },
                { label: 'Errors', val: result.error_count },
              ].map((stat) => (
                <div key={stat.label} className="p-3 bg-[#F7F7F5] border border-[#D8D6D1]">
                  <div className="font-serif-editorial text-2xl text-[#000000]">{stat.val}</div>
                  <div className="text-[10px] uppercase tracking-widest text-[#777777]">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {Array.isArray(result.errors) && result.errors.length > 0 && (
            <div className="overflow-x-auto border border-rose-200 bg-[#F7F7F5]">
              <table className="w-full text-left text-xs">
                <thead className="bg-rose-50 border-b border-rose-200 text-[10px] uppercase tracking-widest text-rose-800">
                  <tr>
                    <th className="p-3">Row</th>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Field</th>
                    <th className="p-3">Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100">
                  {result.errors.map((err, idx) => (
                    <tr key={idx}>
                      <td className="p-3 font-mono">{err.row}</td>
                      <td className="p-3 font-mono">{err.sku || '—'}</td>
                      <td className="p-3">{err.field || '—'}</td>
                      <td className="p-3 text-rose-700">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

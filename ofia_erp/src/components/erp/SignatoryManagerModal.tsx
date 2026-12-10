"use client";

import React, { useState, useEffect } from "react";
import {
  Signatory,
  SignatoryDisplayMode,
  getSignatoryDisplayMode,
  loadSignatories,
  saveSignatories,
  uploadSignatureFile,
  formatSignatoryLabel,
} from "@/lib/signatories";
import { IconPlus, IconTrash, IconCheck, IconSignature } from "@tabler/icons-react";

const DISPLAY_MODE_OPTIONS: { value: SignatoryDisplayMode; label: string }[] = [
  { value: "name_and_role", label: "Name & Role" },
  { value: "name_only", label: "Name only" },
  { value: "role_only", label: "Role only" },
];

function DisplayModeToggle({
  value,
  onChange,
  label = "Show on documents",
}: {
  value: SignatoryDisplayMode;
  onChange: (next: SignatoryDisplayMode) => void;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] font-bold text-slate-600">{label}:</span>
      <div
        role="radiogroup"
        aria-label={label}
        className="inline-flex items-center rounded-xl bg-slate-200/70 p-0.5 gap-0.5"
      >
        {DISPLAY_MODE_OPTIONS.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border-none cursor-pointer transition-all ${
                active
                  ? "bg-[#1A56DB] text-white shadow-sm"
                  : "bg-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface SignatoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSignatory?: (sig: Signatory) => void;
  onUpdated?: (list: Signatory[]) => void;
}

export function SignatoryManagerModal({
  isOpen,
  onClose,
  onSelectSignatory,
  onUpdated,
}: SignatoryManagerModalProps) {
  const [signatories, setSignatories] = useState<Signatory[]>([]);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("Chief Accountant");
  const [displayMode, setDisplayMode] = useState<SignatoryDisplayMode>("name_and_role");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSignatories(loadSignatories());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const persist = (next: Signatory[]) => {
    setSignatories(next);
    saveSignatories(next);
    onUpdated?.(next);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !file) return;
    setSaving(true);
    try {
      const signatureUrl = await uploadSignatureFile(file);
      const isFirst = signatories.length === 0;
      const newSig: Signatory = {
        id: `sig-${Date.now()}`,
        name: name.trim(),
        title: title.trim() || "Authorized Signatory",
        signatureUrl,
        isDefault: isFirst,
        displayMode,
        showRole: displayMode !== "name_only",
        createdAt: new Date().toISOString(),
      };
      persist([newSig, ...signatories]);
      setName("");
      setTitle("Chief Accountant");
      setDisplayMode("name_and_role");
      setFile(null);
      setPreviewUrl("");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = (id: string) => {
    persist(signatories.map((s) => ({ ...s, isDefault: s.id === id })));
  };

  const handleDisplayModeChange = (id: string, next: SignatoryDisplayMode) => {
    persist(
      signatories.map((s) =>
        s.id === id ? { ...s, displayMode: next, showRole: next !== "name_only" } : s
      )
    );
  };

  const handleDelete = (id: string) => {
    persist(signatories.filter((s) => s.id !== id));
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-gray-100 flex flex-col overflow-hidden max-h-[90vh]">
        <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <IconSignature className="w-5 h-5 text-[#1A56DB]" />
            <div>
              <h3 className="font-black text-slate-800 text-sm">Signatory Manager</h3>
              <p className="text-[11px] text-slate-500 font-semibold">
                Save uploaded signatures for quick invoice and receipt authorization
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 font-bold border-none bg-transparent cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex flex-col gap-6">
          <form onSubmit={handleAdd} className="p-4 rounded-2xl bg-slate-50 border border-gray-200 flex flex-col gap-3">
            <p className="text-xs font-extrabold text-slate-700">Add New Signatory</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Signatory Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Adaobi Nwosu"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Role / Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chief Accountant"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <DisplayModeToggle value={displayMode} onChange={setDisplayMode} />
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="flex-1 px-3 py-2 bg-white hover:bg-slate-100 border border-dashed border-gray-300 rounded-xl text-xs font-bold text-slate-700 cursor-pointer text-center">
                {file ? file.name : "+ Upload Signature Image (PNG / JPG / SVG)"}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.svg"
                  required
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Signature preview"
                  className="h-10 w-28 object-contain bg-white border border-gray-200 rounded-lg p-1"
                />
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-[#1A56DB] hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border-none cursor-pointer disabled:opacity-60"
              >
                <IconPlus className="w-4 h-4" />
                {saving ? "Saving..." : "Save Signatory"}
              </button>
            </div>
          </form>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-extrabold text-slate-700">Saved Signatories ({signatories.length})</p>
            {signatories.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {signatories.map((sig) => (
                  <div
                    key={sig.id}
                    className="p-3.5 rounded-2xl border border-gray-200 bg-white flex flex-col gap-2.5 justify-between"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-800">{sig.name}</p>
                        <p className="text-[11px] text-slate-500 font-semibold">{sig.title}</p>
                        <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                          Prints as: <span className="text-slate-600">{formatSignatoryLabel(sig)}</span>
                        </p>
                      </div>
                      {sig.isDefault && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="h-14 bg-slate-50 rounded-xl border border-gray-100 flex items-center justify-center p-2">
                      <img
                        src={sig.signatureUrl}
                        alt={sig.name}
                        className="max-h-10 max-w-full object-contain"
                      />
                    </div>
                    <DisplayModeToggle
                      value={getSignatoryDisplayMode(sig)}
                      onChange={(next) => handleDisplayModeChange(sig.id, next)}
                      label="Display"
                    />
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        {onSelectSignatory && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectSignatory(sig);
                              onClose();
                            }}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold border-none cursor-pointer"
                          >
                            Use Signature
                          </button>
                        )}
                        {!sig.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleSetDefault(sig.id)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold border-none cursor-pointer inline-flex items-center gap-1"
                          >
                            <IconCheck className="w-3 h-3" />
                            Set Default
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(sig.id)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg border-none bg-transparent cursor-pointer"
                        title="Remove Signatory"
                      >
                        <IconTrash className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 font-semibold italic py-6 text-center">
                No saved signatories yet. Upload one above to reuse on invoices and receipts.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

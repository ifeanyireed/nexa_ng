"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaModal } from "@/components/nexa/NexaModal";
import { socialFetch, type SocialPostRecord } from "@/lib/social-client";
import {
  Calendar as CalendarIcon,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Send,
  ShieldCheck,
  Clock,
  Trash2,
  Edit3,
  Loader2,
  List,
} from "lucide-react";

const STATUS_BADGE_CLASS: Record<string, string> = {
  draft: "bg-slate-500/10 text-slate-600 border-slate-500/20",
  pending_approval: "bg-amber-500/10 text-amber-600 border-amber-500/20",
  changes_requested: "bg-orange-500/10 text-orange-600 border-orange-500/20",
  approved: "bg-blue-500/10 text-blue-600 border-blue-500/20",
  scheduled: "bg-indigo-500/10 text-indigo-600 border-indigo-500/20",
  publishing: "bg-purple-500/10 text-purple-600 border-purple-500/20",
  published: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  paused_out_of_stock: "bg-rose-500/10 text-rose-600 border-rose-500/20",
  failed: "bg-rose-500/10 text-rose-600 border-rose-500/20",
};

export default function SocialCalendarPage() {
  const [view, setView] = useState<"calendar" | "queue" | "approvals">("calendar");
  const [posts, setPosts] = useState<SocialPostRecord[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [quota, setQuota] = useState({ used: 0, limit: 250 });
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [monthDate, setMonthDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedPost, setSelectedPost] = useState<SocialPostRecord | null>(null);
  const [approvalComment, setApprovalComment] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/posts");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to load posts.");
      }
      setPosts(json.posts || []);
      setCanApprove(Boolean(json.canApprove));
      if (json.quota) setQuota(json.quota);
    } catch (err: any) {
      setError(err?.message || "Failed to load content calendar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handleApproval = async (
    postId: string,
    decision: "submitted" | "approved" | "changes_requested" | "rejected"
  ) => {
    setBusyId(postId);
    setError(null);
    try {
      const res = await socialFetch(`/api/erp/social/posts/${encodeURIComponent(postId)}/approve`, {
        method: "POST",
        body: JSON.stringify({ decision, comment: approvalComment }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Approval update failed.");
      }
      setToast(`Post ${decision.replace("_", " ")}.`);
      setApprovalComment("");
      setSelectedPost(null);
      await loadPosts();
    } catch (err: any) {
      setError(err?.message || "Approval action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishNow = async (postId: string) => {
    setBusyId(postId);
    setError(null);
    try {
      const res = await socialFetch(
        `/api/erp/social/posts/${encodeURIComponent(postId)}/publish-now`,
        { method: "POST" }
      );
      const json = await res.json();
      if (json.pausedOutOfStock) {
        setError(json.reason || "Paused: promoted SKU is out of stock.");
      } else if (!res.ok || !json.published) {
        throw new Error(
          json?.error ||
            (json?.errors ? JSON.stringify(json.errors) : "Publishing failed.")
        );
      } else {
        setToast("Post published across connected channels!");
      }
      setSelectedPost(null);
      await loadPosts();
    } catch (err: any) {
      setError(err?.message || "Publish failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (postId: string) => {
    setBusyId(postId);
    setError(null);
    try {
      const res = await socialFetch(`/api/erp/social/posts/${encodeURIComponent(postId)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Delete failed.");
      }
      setToast("Post deleted.");
      setSelectedPost(null);
      await loadPosts();
    } catch (err: any) {
      setError(err?.message || "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const filteredPosts = useMemo(() => {
    return posts.filter((p) =>
      statusFilter === "ALL" ? true : p.status === statusFilter
    );
  }, [posts, statusFilter]);

  const approvalPosts = useMemo(
    () =>
      posts.filter((p) =>
        ["pending_approval", "changes_requested"].includes(p.status)
      ),
    [posts]
  );

  // Build calendar cells for current month
  const calendarDays = useMemo(() => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const yyyy = year;
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({ dateStr: `${yyyy}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [monthDate]);

  const postsByDate = useMemo(() => {
    const map = new Map<string, SocialPostRecord[]>();
    for (const p of filteredPosts) {
      const rawDate = p.scheduledAt || p.publishedAt || p.createdAt;
      if (!rawDate) continue;
      const dateStr = rawDate.slice(0, 10);
      if (!map.has(dateStr)) map.set(dateStr, []);
      map.get(dateStr)!.push(p);
    }
    return map;
  }, [filteredPosts]);

  return (
    <ErpAdminShell
      activeModule="social"
      title="Visual Content Calendar"
      action={
        <Link href="/erp/admin/social/composer">
          <NexaButton size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />}>
            New Post
          </NexaButton>
        </Link>
      }
    >
      <div className="space-y-5">
        {toast && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* CONTROLS BAR */}
        <NexaCard className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <NexaButton
              size="sm"
              variant={view === "calendar" ? "primary" : "outline"}
              leftIcon={<CalendarIcon className="w-3.5 h-3.5" />}
              onClick={() => setView("calendar")}
            >
              Month Calendar
            </NexaButton>
            <NexaButton
              size="sm"
              variant={view === "queue" ? "primary" : "outline"}
              leftIcon={<List className="w-3.5 h-3.5" />}
              onClick={() => setView("queue")}
            >
              Queue &amp; List ({filteredPosts.length})
            </NexaButton>
            <NexaButton
              size="sm"
              variant={view === "approvals" ? "primary" : "outline"}
              leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
              onClick={() => setView("approvals")}
            >
              Approvals Queue ({approvalPosts.length})
            </NexaButton>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <NexaBadge variant="neutral">
              Monthly Quota: {quota.used} / {quota.limit}
            </NexaBadge>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="changes_requested">Changes Requested</option>
              <option value="approved">Approved</option>
              <option value="scheduled">Scheduled</option>
              <option value="published">Published</option>
              <option value="paused_out_of_stock">Paused (Out of Stock)</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </NexaCard>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading content calendar...</span>
          </div>
        ) : view === "calendar" ? (
          <NexaCard className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[var(--nexa-text-primary)]">
                {monthDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </h3>
              <div className="flex items-center gap-1.5">
                <NexaButton
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setMonthDate(new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1))
                  }
                >
                  <ChevronLeft className="w-4 h-4" />
                </NexaButton>
                <NexaButton
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const d = new Date();
                    setMonthDate(new Date(d.getFullYear(), d.getMonth(), 1));
                  }}
                >
                  Today
                </NexaButton>
                <NexaButton
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setMonthDate(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1))
                  }
                >
                  <ChevronRight className="w-4 h-4" />
                </NexaButton>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-bold text-[var(--nexa-text-muted)]">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {calendarDays.map((cell, idx) => {
                if (!cell.dateStr) {
                  return <div key={`empty-${idx}`} className="min-h-[96px] rounded-xl bg-[var(--nexa-bg-base)]/30" />;
                }
                const dayPosts = postsByDate.get(cell.dateStr) || [];
                return (
                  <div
                    key={cell.dateStr}
                    className="min-h-[104px] p-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[var(--nexa-text-primary)]">
                        {cell.dayNum}
                      </span>
                      <Link
                        href={`/erp/admin/social/composer?date=${cell.dateStr}`}
                        className="text-[10px] text-rose-600 hover:underline font-bold"
                        title="Schedule on this day"
                      >
                        +
                      </Link>
                    </div>
                    <div className="space-y-1 overflow-y-auto max-h-20">
                      {dayPosts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPost(p)}
                          className={`w-full text-left px-1.5 py-1 rounded-lg border text-[10px] font-semibold truncate cursor-pointer ${
                            STATUS_BADGE_CLASS[p.status] || STATUS_BADGE_CLASS.draft
                          }`}
                        >
                          {p.title || p.caption}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </NexaCard>
        ) : (
          <NexaCard className="p-4 space-y-3">
            {(view === "approvals" ? approvalPosts : filteredPosts).length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--nexa-text-muted)]">
                No posts match this view.
              </div>
            ) : (
              (view === "approvals" ? approvalPosts : filteredPosts).map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedPost(p)}
                  className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] hover:border-rose-500/40 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                          STATUS_BADGE_CLASS[p.status] || STATUS_BADGE_CLASS.draft
                        }`}
                      >
                        {p.status.replace(/_/g, " ")}
                      </span>
                      <span className="text-xs font-extrabold text-[var(--nexa-text-primary)] truncate">
                        {p.title || "Untitled Post"}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--nexa-text-muted)]">
                        {p.postType}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--nexa-text-secondary)] line-clamp-2">
                      {p.caption}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-[var(--nexa-text-muted)]">
                      {p.scheduledAt && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(p.scheduledAt).toLocaleString()}
                        </span>
                      )}
                      {p.lastError && <span className="text-rose-500 truncate">{p.lastError}</span>}
                    </div>
                  </div>
                  <NexaButton size="sm" variant="outline">
                    Inspect
                  </NexaButton>
                </div>
              ))
            )}
          </NexaCard>
        )}
      </div>

      {/* POST DETAIL & APPROVAL MODAL */}
      <NexaModal
        isOpen={!!selectedPost}
        onClose={() => setSelectedPost(null)}
        title={selectedPost?.title || "Social Post Details"}
        subtitle={`Status: ${(selectedPost?.status || "").replace(/_/g, " ").toUpperCase()}`}
      >
        {selectedPost && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs whitespace-pre-wrap">
              {selectedPost.caption}
            </div>

            {selectedPost.lastError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600">
                {selectedPost.lastError}
              </div>
            )}

            {/* Approval Actions */}
            {canApprove && ["pending_approval", "changes_requested", "draft"].includes(selectedPost.status) && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--nexa-border)]">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                  Review Comment (Optional)
                </label>
                <textarea
                  rows={2}
                  value={approvalComment}
                  onChange={(e) => setApprovalComment(e.target.value)}
                  placeholder="Feedback for marketing team..."
                  className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <NexaButton
                    size="sm"
                    variant="primary"
                    disabled={busyId === selectedPost.id}
                    onClick={() => handleApproval(selectedPost.id, "approved")}
                  >
                    Approve &amp; Schedule
                  </NexaButton>
                  <NexaButton
                    size="sm"
                    variant="outline"
                    disabled={busyId === selectedPost.id}
                    onClick={() => handleApproval(selectedPost.id, "changes_requested")}
                  >
                    Request Changes
                  </NexaButton>
                  <NexaButton
                    size="sm"
                    variant="outline"
                    disabled={busyId === selectedPost.id}
                    onClick={() => handleApproval(selectedPost.id, "rejected")}
                  >
                    Reject to Draft
                  </NexaButton>
                </div>
              </div>
            )}

            {!canApprove && ["draft", "changes_requested"].includes(selectedPost.status) && (
              <NexaButton
                size="sm"
                variant="primary"
                disabled={busyId === selectedPost.id}
                onClick={() => handleApproval(selectedPost.id, "submitted")}
              >
                Submit for Manager Approval
              </NexaButton>
            )}

            {/* Audit History */}
            {selectedPost.approvals && selectedPost.approvals.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--nexa-border)]">
                <span className="text-[11px] font-bold uppercase text-[var(--nexa-text-muted)]">
                  Approval Audit Trail
                </span>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {selectedPost.approvals.map((a) => (
                    <div
                      key={a.id}
                      className="text-[11px] p-2 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] flex justify-between gap-2"
                    >
                      <span>
                        <strong className="uppercase">{a.decision}</strong> by {a.reviewerRole}
                        {a.comment ? ` — "${a.comment}"` : ""}
                      </span>
                      <span className="text-[var(--nexa-text-muted)] font-mono">
                        {a.createdAt ? new Date(a.createdAt).toLocaleDateString() : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--nexa-border)] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Link href={`/erp/admin/social/composer?edit=${selectedPost.id}`}>
                  <NexaButton size="sm" variant="outline" leftIcon={<Edit3 className="w-3.5 h-3.5" />}>
                    Edit
                  </NexaButton>
                </Link>
                <NexaButton
                  size="sm"
                  variant="outline"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  disabled={busyId === selectedPost.id}
                  onClick={() => handleDelete(selectedPost.id)}
                >
                  Delete
                </NexaButton>
              </div>

              {selectedPost.status !== "published" &&
                (canApprove || ["approved", "scheduled"].includes(selectedPost.status)) && (
                  <NexaButton
                    size="sm"
                    variant="primary"
                    leftIcon={<Send className="w-3.5 h-3.5" />}
                    disabled={busyId === selectedPost.id}
                    onClick={() => handlePublishNow(selectedPost.id)}
                  >
                    Publish Now
                  </NexaButton>
                )}
            </div>
          </div>
        )}
      </NexaModal>
    </ErpAdminShell>
  );
}

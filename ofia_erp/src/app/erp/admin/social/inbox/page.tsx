"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaModal } from "@/components/nexa/NexaModal";
import {
  socialFetch,
  type SocialAssigneeOption,
  type SocialInboxMessage,
  type SocialInboxOrderContext,
} from "@/lib/social-client";
import {
  MessageSquare,
  Send,
  UserPlus,
  ShoppingBag,
  CheckCircle2,
  AlertTriangle,
  Plus,
  ExternalLink,
  Loader2,
} from "lucide-react";

export default function SocialInboxPage() {
  const [messages, setMessages] = useState<SocialInboxMessage[]>([]);
  const [assignees, setAssignees] = useState<SocialAssigneeOption[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<any[]>([]);
  const [matchedOrders, setMatchedOrders] = useState<SocialInboxOrderContext[]>([]);
  const [replyText, setReplyText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sendingReply, setSendingReply] = useState(false);
  const [converting, setConverting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Convert Lead Form
  const [leadName, setLeadName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadCompany, setLeadCompany] = useState("");
  const [assignedCloserId, setAssignedCloserId] = useState("");

  // Manual DM Modal
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newPlatform, setNewPlatform] = useState("whatsapp");
  const [newHandle, setNewHandle] = useState("");
  const [newName, setNewName] = useState("");
  const [newBody, setNewBody] = useState("");

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (platformFilter) qs.set("platform", platformFilter);
      const res = await socialFetch(`/api/erp/social/inbox?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to load social inbox.");
      }
      setMessages(json.messages || []);
      setAssignees(json.assignees || []);
      if (!selectedId && json.messages?.length > 0) {
        setSelectedId(json.messages[0].id);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load inbox.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, platformFilter, selectedId]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const selectedMessage = messages.find((m) => m.id === selectedId) || null;

  useEffect(() => {
    if (!selectedId) {
      setThread([]);
      setMatchedOrders([]);
      return;
    }
    socialFetch(`/api/erp/social/inbox/${encodeURIComponent(selectedId)}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setThread(json.thread || []);
          setMatchedOrders(json.matchedOrders || []);
          const m = json.message;
          if (m) {
            setLeadName(m.sender_name || m.sender_handle || "");
            setAssignedCloserId(m.assigned_to_user_id || "");
          }
        }
      })
      .catch(() => {});
  }, [selectedId]);

  const handleSendReply = async (resolve: boolean) => {
    if (!selectedId || !replyText.trim()) return;
    setSendingReply(true);
    setError(null);
    try {
      const res = await socialFetch(
        `/api/erp/social/inbox/${encodeURIComponent(selectedId)}/reply`,
        {
          method: "POST",
          body: JSON.stringify({ text: replyText, resolve }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Reply failed.");
      }
      setReplyText("");
      setToast(resolve ? "Reply sent & conversation resolved." : "Reply sent.");
      await loadInbox();
      const detail = await socialFetch(
        `/api/erp/social/inbox/${encodeURIComponent(selectedId)}`
      ).then((r) => r.json());
      if (detail.success) setThread(detail.thread || []);
    } catch (err: any) {
      setError(err?.message || "Reply failed.");
    } finally {
      setSendingReply(false);
    }
  };

  const handleConvertLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setConverting(true);
    setError(null);
    try {
      const closerObj = assignees.find((a) => a.id === assignedCloserId);
      const res = await socialFetch(
        `/api/erp/social/inbox/${encodeURIComponent(selectedId)}/convert-lead`,
        {
          method: "POST",
          body: JSON.stringify({
            name: leadName,
            email: leadEmail,
            phone: leadPhone,
            company: leadCompany,
            assignedCloserId,
            assignedCloser: closerObj?.name || closerObj?.email || "",
          }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Lead conversion failed.");
      }
      setToast(`Converted to CRM Lead (${json.leadId})!`);
      await loadInbox();
    } catch (err: any) {
      setError(err?.message || "Lead conversion failed.");
    } finally {
      setConverting(false);
    }
  };

  const handleUpdateStatus = async (status: string) => {
    if (!selectedId) return;
    await socialFetch(`/api/erp/social/inbox/${encodeURIComponent(selectedId)}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await loadInbox();
  };

  const handleLogManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await socialFetch("/api/erp/social/inbox", {
      method: "POST",
      body: JSON.stringify({
        platform: newPlatform,
        senderHandle: newHandle,
        senderName: newName || newHandle,
        body: newBody,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setIsNewOpen(false);
      setNewHandle("");
      setNewName("");
      setNewBody("");
      setSelectedId(json.message.id);
      await loadInbox();
    }
  };

  return (
    <ErpAdminShell
      activeModule="social"
      title="Unified Social Inbox"
      action={
        <NexaButton
          size="sm"
          variant="primary"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => setIsNewOpen(true)}
        >
          Log DM / Inquiry
        </NexaButton>
      }
    >
      <div className="space-y-4">
        {toast && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT: MESSAGE LIST */}
          <NexaCard className="p-4 lg:col-span-4 space-y-3">
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
              >
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="escalated">Escalated</option>
                <option value="resolved">Resolved</option>
              </select>
              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
              >
                <option value="">All Platforms</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="x">X</option>
                <option value="linkedin">LinkedIn</option>
                <option value="bio">Link-in-Bio</option>
              </select>
            </div>

            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading inbox...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--nexa-text-muted)]">
                No inbox conversations yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {messages.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer space-y-1 ${
                      selectedId === m.id
                        ? "bg-rose-500/5 border-rose-500/50"
                        : "bg-[var(--nexa-bg-base)] border-[var(--nexa-border)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[var(--nexa-text-primary)] truncate">
                        {m.senderName || m.senderHandle}
                      </span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600">
                        {m.platform}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--nexa-text-secondary)] line-clamp-2">
                      {m.body}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-[var(--nexa-text-muted)]">
                      <span>{m.status}</span>
                      {m.crmLeadId && (
                        <span className="text-emerald-600 font-bold">CRM Lead</span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </NexaCard>

          {/* CENTER: CONVERSATION & REPLY */}
          <NexaCard className="p-4 lg:col-span-5 flex flex-col justify-between min-h-[540px] space-y-4">
            {!selectedMessage ? (
              <div className="flex-1 flex flex-col items-center justify-center text-xs text-[var(--nexa-text-muted)] gap-2">
                <MessageSquare className="w-6 h-6 opacity-40" />
                <span>Select a conversation to view thread and reply.</span>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--nexa-border)]">
                    <div>
                      <h3 className="text-sm font-extrabold">
                        {selectedMessage.senderName || selectedMessage.senderHandle}
                      </h3>
                      <p className="text-[11px] font-mono text-[var(--nexa-text-muted)]">
                        {selectedMessage.platform} · {selectedMessage.messageType} · {selectedMessage.senderHandle}
                      </p>
                    </div>
                    <select
                      value={selectedMessage.status}
                      onChange={(e) => handleUpdateStatus(e.target.value)}
                      className="px-2.5 py-1 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="escalated">Escalated</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>

                  <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {thread.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3 rounded-2xl text-xs max-w-[88%] ${
                          item.direction === "outbound"
                            ? "ml-auto bg-rose-600 text-white"
                            : "bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)]"
                        }`}
                      >
                        <div className="font-bold text-[10px] opacity-80 mb-0.5">
                          {item.senderName}
                        </div>
                        <div className="whitespace-pre-wrap">{item.body}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[var(--nexa-border)]">
                  <textarea
                    rows={3}
                    placeholder="Write a reply..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <NexaButton
                      size="sm"
                      variant="outline"
                      disabled={sendingReply}
                      onClick={() => handleSendReply(false)}
                    >
                      Send Reply
                    </NexaButton>
                    <NexaButton
                      size="sm"
                      variant="primary"
                      disabled={sendingReply}
                      leftIcon={<Send className="w-3.5 h-3.5" />}
                      onClick={() => handleSendReply(true)}
                    >
                      Reply &amp; Resolve
                    </NexaButton>
                  </div>
                </div>
              </>
            )}
          </NexaCard>

          {/* RIGHT: CRM HANDOFF & ORDER CONTEXT */}
          <NexaCard className="p-4 lg:col-span-3 space-y-5">
            {!selectedMessage ? (
              <div className="text-xs text-[var(--nexa-text-muted)]">
                CRM &amp; Order context will appear here.
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-rose-500" />
                    <h4 className="text-xs font-extrabold uppercase tracking-wider">
                      CRM &amp; Sales Closer Handoff
                    </h4>
                  </div>

                  {selectedMessage.crmLeadId ? (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                      <NexaBadge variant="success">CRM Lead Linked</NexaBadge>
                      <div className="text-[11px] font-mono text-[var(--nexa-text-muted)]">
                        ID: {selectedMessage.crmLeadId}
                      </div>
                      <Link
                        href="/erp/admin/crm/leads"
                        className="text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline flex items-center gap-1"
                      >
                        <span>Open in CRM Leads</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  ) : (
                    <form onSubmit={handleConvertLead} className="space-y-2">
                      <input
                        type="text"
                        required
                        placeholder="Lead Name *"
                        value={leadName}
                        onChange={(e) => setLeadName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                      />
                      <input
                        type="email"
                        placeholder="Email"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                      />
                      <input
                        type="tel"
                        placeholder="Phone / WhatsApp"
                        value={leadPhone}
                        onChange={(e) => setLeadPhone(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Company (Optional)"
                        value={leadCompany}
                        onChange={(e) => setLeadCompany(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                      />
                      <select
                        value={assignedCloserId}
                        onChange={(e) => setAssignedCloserId(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                      >
                        <option value="">Assign Sales Closer...</option>
                        {assignees.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.role})
                          </option>
                        ))}
                      </select>
                      <NexaButton
                        type="submit"
                        size="sm"
                        variant="primary"
                        className="w-full"
                        disabled={converting}
                      >
                        {converting ? "Converting..." : "Convert to CRM Lead"}
                      </NexaButton>
                    </form>
                  )}
                </div>

                <div className="space-y-2 pt-3 border-t border-[var(--nexa-border)]">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-rose-500" />
                    <h4 className="text-xs font-extrabold uppercase tracking-wider">
                      Matched Shop Orders
                    </h4>
                  </div>
                  {matchedOrders.length === 0 ? (
                    <p className="text-[11px] text-[var(--nexa-text-muted)]">
                      No matching Shop orders found for this sender.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {matchedOrders.map((o) => (
                        <div
                          key={o.id}
                          className="p-2.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs space-y-0.5"
                        >
                          <div className="font-bold font-mono">{o.orderNumber}</div>
                          <div className="text-[11px] text-[var(--nexa-text-muted)]">
                            {o.totalAmount} · {o.status}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </NexaCard>
        </div>
      </div>

      {/* MANUAL DM MODAL */}
      <NexaModal
        isOpen={isNewOpen}
        onClose={() => setIsNewOpen(false)}
        title="Log Inbound Social Inquiry"
        subtitle="Capture a WhatsApp or social DM into the unified inbox"
      >
        <form onSubmit={handleLogManual} className="space-y-3">
          <select
            value={newPlatform}
            onChange={(e) => setNewPlatform(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold"
          >
            <option value="whatsapp">WhatsApp</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="x">X</option>
            <option value="linkedin">LinkedIn</option>
          </select>
          <input
            type="text"
            required
            placeholder="Sender Handle or Phone *"
            value={newHandle}
            onChange={(e) => setNewHandle(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs"
          />
          <input
            type="text"
            placeholder="Sender Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs"
          />
          <textarea
            rows={3}
            required
            placeholder="Message body *"
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs"
          />
          <div className="flex justify-end gap-2 pt-2">
            <NexaButton type="button" size="sm" variant="outline" onClick={() => setIsNewOpen(false)}>
              Cancel
            </NexaButton>
            <NexaButton type="submit" size="sm" variant="primary">
              Save to Inbox
            </NexaButton>
          </div>
        </form>
      </NexaModal>
    </ErpAdminShell>
  );
}

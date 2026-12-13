"use client";

import { useState } from "react";
import { supportApi, type SupportTicketItem } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function PublicSupportPage() {
  const [form, setForm] = useState({
    requester_name: "",
    requester_email: "",
    category: "GENERAL" as
      | "GENERAL"
      | "REGISTRATION"
      | "MEMBERSHIP"
      | "BILLING"
      | "TRAINING"
      | "COMPETITION"
      | "TECHNICAL"
      | "PRIVACY",
    subject: "",
    description: "",
    priority: "MEDIUM" as "LOW" | "MEDIUM" | "HIGH",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<SupportTicketItem | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await supportApi.createTicket(form);
      setCreated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit support ticket.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="FR-OPS Â· Help Desk & Grievance Support"
      title="IRSSPL Support Center"
      subtitle="Submit a registration, membership, billing, safeguarding, or technical support enquiry."
    >
      {created ? (
        <div style={cardStyle}>
          <h2 style={{ marginTop: 0, color: "#22543D" }}>Support Ticket Logged</h2>
          <p style={{ color: "#48494a" }}>
            Ticket Reference: <strong>{created.ticket_id}</strong> Â· Status:{" "}
            <strong>{created.status}</strong>
          </p>
          <p style={{ margin: 0, fontSize: "0.9rem" }}>
            Category: {created.category} Â· Priority: {created.priority}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ ...cardStyle, display: "grid", gap: 14 }}>
          {error && (
            <div style={{ background: "#fef2f2", color: "#d92d20", padding: 12, borderRadius: 10 }}>
              {error}
            </div>
          )}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 14,
            }}
          >
            <div>
              <label style={labelStyle} htmlFor="sup-name">
                Your Full Name *
              </label>
              <input
                id="sup-name"
                required
                style={inputStyle}
                value={form.requester_name}
                onChange={(e) => setForm({ ...form, requester_name: e.target.value })}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="sup-email">
                Email Address *
              </label>
              <input
                id="sup-email"
                type="email"
                required
                style={inputStyle}
                value={form.requester_email}
                onChange={(e) => setForm({ ...form, requester_email: e.target.value })}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="sup-cat">
                Category *
              </label>
              <select
                id="sup-cat"
                style={inputStyle}
                value={form.category}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category: e.target.value as typeof form.category,
                  })
                }
              >
                <option value="GENERAL">General Enquiry</option>
                <option value="REGISTRATION">Registration Help</option>
                <option value="MEMBERSHIP">Membership & ID Card</option>
                <option value="BILLING">Billing & Receipts</option>
                <option value="COMPETITION">Competition / External QR</option>
                <option value="PRIVACY">Privacy & Safeguarding</option>
                <option value="TECHNICAL">Technical Issue</option>
              </select>
            </div>
            <div>
              <label style={labelStyle} htmlFor="sup-prio">
                Priority *
              </label>
              <select
                id="sup-prio"
                style={inputStyle}
                value={form.priority}
                onChange={(e) =>
                  setForm({ ...form, priority: e.target.value as "LOW" | "MEDIUM" | "HIGH" })
                }
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>

          <div>
            <label style={labelStyle} htmlFor="sup-subject">
              Subject *
            </label>
            <input
              id="sup-subject"
              required
              style={inputStyle}
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </div>

          <div>
            <label style={labelStyle} htmlFor="sup-desc">
              Details *
            </label>
            <textarea
              id="sup-desc"
              required
              rows={4}
              style={inputStyle}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div>
            <button type="submit" disabled={submitting} style={primaryBtnStyle}>
              {submitting ? "Submitting..." : "Submit Support Ticket"}
            </button>
          </div>
        </form>
      )}
    </PublicRouteShell>
  );
}


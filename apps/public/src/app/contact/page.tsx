"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { supportApi } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryBtnStyle,
  secondaryBtnStyle,
} from "../../components/PublicRouteShell";

export default function PublicContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"GENERAL" | "REGISTRATION" | "MEMBERSHIP" | "COMPETITION">("GENERAL");
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setTicketId(null);
    try {
      const res = await supportApi.createTicket({
        requester_name: name,
        requester_email: email,
        category,
        subject,
        description,
        priority: "MEDIUM",
      });
      setTicketId(res.ticket_id);
      setSubject("");
      setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit enquiry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicRouteShell
      eyebrow="IRSSPL Helpdesk · Contact & Enquiries"
      title="Contact IRSSPL"
      subtitle="Reach central operations for registration help, academy partnerships, competition rules, or compliance enquiries."
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
          gap: 18,
        }}
      >
        <div style={cardStyle}>
          <h2 style={{ margin: "0 0 12px", fontSize: 18, color: "#5F1D00" }}>
            Central Secretariat & Operations
          </h2>
          <div style={{ display: "grid", gap: 10, fontSize: 14, color: "#785747", lineHeight: 1.5 }}>
            <div>
              <strong>National Rink Operations Desk</strong>
              <br />
              Shree Shiv Chhatrapati Sports Complex, Balewadi, Pune — 411045, Maharashtra
            </div>
            <div>
              <strong>Athlete & Academy Helpdesk:</strong> support@irsspl.in
            </div>
            <div>
              <strong>Sponsorship & Branding Desk:</strong> partners@irsspl.in
            </div>
            <div>
              <strong>Safeguarding & Privacy Officer:</strong> safeguarding@irsspl.in
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
            <Link href="/support" style={secondaryBtnStyle}>
              Support Ticket Tracker
            </Link>
            <Link href="/sponsors" style={secondaryBtnStyle}>
              Sponsor Enquiry
            </Link>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ ...cardStyle, display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18, color: "#5F1D00" }}>Send a Direct Enquiry</h2>
          {ticketId && (
            <div
              style={{
                padding: 10,
                borderRadius: 8,
                background: "#EAF7EE",
                color: "#1B5E20",
                fontSize: 13.5,
              }}
            >
              Enquiry logged in Admin Support Queue. Reference Ticket ID:{" "}
              <strong>{ticketId}</strong>
            </div>
          )}
          {error && (
            <div
              style={{
                padding: 10,
                borderRadius: 8,
                background: "#FDECEC",
                color: "#8B1E24",
                fontSize: 13.5,
              }}
            >
              {error}
            </div>
          )}
          <div>
            <label style={labelStyle} htmlFor="contact-name">
              Your Full Name
            </label>
            <input
              id="contact-name"
              required
              minLength={2}
              style={inputStyle}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label style={labelStyle} htmlFor="contact-email">
              Email Address
            </label>
            <input
              id="contact-email"
              type="email"
              required
              style={inputStyle}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label style={labelStyle} htmlFor="contact-cat">
              Topic
            </label>
            <select
              id="contact-cat"
              style={inputStyle}
              value={category}
              onChange={(e) =>
                setCategory(
                  e.target.value as "GENERAL" | "REGISTRATION" | "MEMBERSHIP" | "COMPETITION"
                )
              }
            >
              <option value="GENERAL">General Enquiry</option>
              <option value="REGISTRATION">Registration Assistance</option>
              <option value="MEMBERSHIP">Membership & Digital Card</option>
              <option value="COMPETITION">Competitions & Rules</option>
            </select>
          </div>
          <div>
            <label style={labelStyle} htmlFor="contact-subject">
              Subject
            </label>
            <input
              id="contact-subject"
              required
              minLength={4}
              style={inputStyle}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div>
            <label style={labelStyle} htmlFor="contact-desc">
              Message
            </label>
            <textarea
              id="contact-desc"
              required
              minLength={8}
              rows={4}
              style={inputStyle}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <button type="submit" disabled={submitting} style={primaryBtnStyle}>
            {submitting ? "Sending..." : "Submit Enquiry"}
          </button>
        </form>
      </div>
    </PublicRouteShell>
  );
}

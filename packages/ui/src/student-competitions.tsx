import { useState, type FormEvent } from "react";
import type { StudentCompetitionsData } from "@irsspl/shared";
import "./student-competitions.css";

type Event = StudentCompetitionsData["competitions"][number];
type Entry = StudentCompetitionsData["my_entries"][number];
type SubmitEntry = (eventId: string, category: string, coachCode?: string) => Promise<string | null>;

const opts = { timeZone: "Asia/Kolkata" } as const;
const dayFormat = new Intl.DateTimeFormat("en-IN", { ...opts, day: "numeric" });
const monthFormat = new Intl.DateTimeFormat("en-IN", { ...opts, month: "short", year: "numeric" });
const fullFormat = new Intl.DateTimeFormat("en-IN", { ...opts, day: "numeric", month: "short", year: "numeric" });
const pretty = (s: string) => s.toLowerCase().replace(/[_-]+/g, " ").replace(/(^|\s)\S/g, c => c.toUpperCase());
function eventDate(value: string | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function EventPass({ event, entry, loading, onApply, onMembership }: {
  event: Event; entry?: Entry; loading: boolean; onApply: SubmitEntry; onMembership: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [feedback, setFeedback] = useState("");
  const start = eventDate(event.starts_at), end = eventDate(event.ends_at);
  const fullStart = start ? fullFormat.format(start) : "Date not available";
  const fullEnd = end && fullFormat.format(end);
  const eligibility = event.eligibility;
  const reasons = eligibility?.blocking_reasons ?? [];
  const blocked = eligibility?.eligible === false;
  const eligible = eligibility?.eligible === true;
  const membershipBlock = blocked && reasons.some(reason => /membership/i.test(reason));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!eligible || loading || busy || submitted || entry) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const category = String(data.get("category") ?? "").trim();
    const coach = String(data.get("coach_user_code") ?? "").trim();
    if (!category) { setFeedback("Enter a race category before applying."); return; }
    setFeedback("");
    setBusy(true);
    try {
      const message = await onApply(event.event_id, category, coach || undefined);
      if (message) setFeedback(message);
      else { setSubmitted(true); form.reset(); }
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="irsspl-event-pass">
      <header className="irsspl-event-front">
        <div className="irsspl-event-date" aria-hidden="true">
          <strong>{start ? dayFormat.format(start) : "—"}</strong>
          {start && <span>{monthFormat.format(start)}</span>}
        </div>
        <div className="irsspl-event-info">
          <p>{event.event_code}{event.event_tier ? " · " + pretty(event.event_tier) : ""}</p>
          <h3>{event.title}</h3>
          <div className="irsspl-event-meta">{event.venue} <span aria-hidden="true">·</span> <span>{fullStart}{fullEnd && fullEnd !== fullStart ? " – " + fullEnd : ""}</span></div>
        </div>
        <div className="irsspl-event-badges">
          <span className="irsspl-event-badge">{pretty(event.status)}</span>
          <span className="irsspl-event-badge" data-tone={entry || submitted || eligible ? "ok" : "hold"}>
            {entry || submitted ? "Applied" : eligible ? "Eligible" : blocked ? "Not eligible yet" : "Eligibility unavailable"}
          </span>
        </div>
      </header>
      <div className="irsspl-event-details">
        {entry ? (
          <p className="irsspl-event-applied"><strong>{entry.category}</strong> · {pretty(entry.status)}{entry.coach_user_code ? " · BYOC " + pretty(entry.byoc_status) : ""}</p>
        ) : submitted ? (
          <p className="irsspl-event-applied" role="status">Application submitted.</p>
        ) : blocked ? (
          <div className="irsspl-event-block">
            <div><strong>Before you can apply</strong>
              {reasons.length ? <ul>{reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul> : <p>Review the entry requirements below.</p>}
            </div>
            {membershipBlock && <button className="irsspl-event-secondary" type="button" onClick={onMembership}>View membership</button>}
          </div>
        ) : !eligible ? (
          <p className="irsspl-event-applied">{loading ? "Checking eligibility…" : "Select Refresh to check eligibility before applying."}</p>
        ) : null}
        {!!eligibility?.requirements.length && (
          <details className="irsspl-event-rules">
            <summary>Entry requirements <span>{eligibility.requirements.length}</span></summary>
            <ul>{eligibility.requirements.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </details>
        )}
        {eligible && !entry && !submitted && (
          <details className="irsspl-event-apply">
            <summary>Continue to application <span aria-hidden="true">↗</span></summary>
            <form onSubmit={(e) => void submit(e)} aria-busy={busy}>
              <label><span>Race category</span><input name="category" required disabled={loading || busy} placeholder="e.g. 300 m time trial" /></label>
              <label><span>BYOC coach user ID <small>Optional</small></span><input name="coach_user_code" disabled={loading || busy} placeholder="Bring your own coach" /></label>
              {feedback && <p className="irsspl-event-error" role="alert">{feedback}</p>}
              <button className="irsspl-event-primary" type="submit" disabled={loading || busy}>{busy ? "Submitting…" : "Submit application"}</button>
            </form>
          </details>
        )}
      </div>
    </article>
  );
}

export function StudentCompetitions({ data, loading, onApply, onMembership }: {
  data: StudentCompetitionsData | null; loading: boolean; onApply: SubmitEntry; onMembership: () => void;
}) {
  const events = data?.competitions ?? [];
  const entries = data?.my_entries ?? [];
  const byEvent = new Map(entries.map(entry => [entry.event_id, entry]));
  return (
    <div className="irsspl-competitions" aria-busy={loading}>
      <div className="irsspl-competitions-top">
        <h3>Competition entries <span>{loading && !events.length ? "…" : events.length}</span></h3>
        <a href="#irsspl-my-competition-applications">My applications <span>{entries.length}</span> <span aria-hidden="true">↓</span></a>
      </div>
      {events.length ? events.map(event => <EventPass key={event.event_id} event={event} entry={byEvent.get(event.event_id)} loading={loading} onApply={onApply} onMembership={onMembership} />) : (
        <p className="irsspl-competition-empty">{loading ? "Loading competitions…" : data ? "No competitions are published yet." : "Competitions couldn’t be loaded. Select Refresh to try again."}</p>
      )}
      <section className="irsspl-competition-history" id="irsspl-my-competition-applications">
        <h3>My applications</h3>
        {entries.length ? <ul>{entries.map(entry => <li key={entry.entry_id}>
          <div><strong>{events.find(event => event.event_id === entry.event_id)?.title || entry.event_code}</strong>
            <p>{entry.category}{entry.coach_user_code ? " · BYOC " + entry.coach_user_code + " (" + pretty(entry.byoc_status) + ")" : ""}</p></div>
          <span className="irsspl-event-badge">{pretty(entry.status)}</span>
        </li>)}</ul> : <p>{loading ? "Loading applications…" : data ? "No competition applications yet." : "Applications couldn’t be loaded."}</p>}
      </section>
    </div>
  );
}

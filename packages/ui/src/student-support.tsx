import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { filesApi, supportApi, type SupportTicketItem } from "@irsspl/shared";
import "./student-support.css";

const categories = ["GENERAL", "REGISTRATION", "MEMBERSHIP", "BILLING", "TRAINING", "COMPETITION", "TECHNICAL", "PRIVACY"] as const;
const priorities = ["LOW", "MEDIUM", "HIGH"] as const;
const initial = { category: "GENERAL" as typeof categories[number], priority: "MEDIUM" as typeof priorities[number], subject: "", description: "" };
const label = (value: string) => value.toLowerCase().replace(/[_-]+/g, " ").replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());

export function StudentSupport({ token, refreshSignal = 0 }: { token: string; refreshSignal?: number }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [fileRef, setFileRef] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setListError(false);
    try { setTickets(await supportApi.listTickets(token)); }
    catch { setListError(true); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void refresh(); }, [refresh, refreshSignal]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const subject = form.subject.trim();
    const description = form.description.trim();
    if (!subject || !description) { setError("Enter a subject and describe the issue."); return; }
    const formElement = event.currentTarget;
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      let attachment = fileRef;
      if (file && !attachment) {
        const uploaded = await filesApi.uploadFile(file, "OTHER", token, "PRIVATE");
        attachment = uploaded.file_id + " (" + file.name + ")";
        setFileRef(attachment);
      }
      const fullDescription = attachment ? description + "\n\n[Attached File Ref: " + attachment + "]" : description;
      await supportApi.createTicket({ ...form, subject, description: fullDescription }, token);
      setForm(initial);
      setFile(null);
      setFileRef(null);
      formElement.reset();
      dialog.current?.close();
      setNotice("Support ticket submitted.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit the ticket.");
    } finally { setSubmitting(false); }
  }

  return (
    <div className="irsspl-support">
      <div className="irsspl-support-toolbar">
        <div><h3>Support inbox</h3><p>Track your tickets and see responses here.</p></div>
        <button className="irsspl-support-primary" type="button" onClick={() => { setError(""); dialog.current?.showModal(); }}>+ New ticket</button>
      </div>
      <p className="irsspl-support-notice" role="status">{notice}</p>
      <section className="irsspl-support-queue" aria-label="Support tickets" aria-busy={loading}>
        {loading ? <p className="irsspl-support-empty" role="status">Loading tickets...</p> : listError ? (
          <div className="irsspl-support-empty"><p role="status">Could not load your tickets.</p><button type="button" onClick={() => void refresh()}>Try again</button></div>
        ) : tickets.length === 0 ? (
          <div className="irsspl-support-empty irsspl-support-empty-inbox">
            <svg width="34" height="34" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h14l3 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L5 4Z"/><path d="M2 14h6l2 3h4l2-3h6"/></svg>
            <strong>No tickets yet</strong><p>Use New ticket when you need a hand.</p>
          </div>
        ) : (
          <ul>
            {tickets.map((ticket) => (
              <li key={ticket.ticket_id}>
                <details>
                  <summary>
                    <span><strong>{ticket.subject}</strong><small>{label(ticket.category)} · {label(ticket.priority)} priority</small></span>
                    <span className="irsspl-support-status">{label(ticket.status)}</span>
                  </summary>
                  <div className="irsspl-support-ticket"><p>{ticket.description || "No description provided."}</p>
                    {ticket.resolution_note && <p><strong>Support response:</strong> {ticket.resolution_note}</p>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <dialog ref={dialog} className="irsspl-support-dialog irsspl-support" aria-labelledby={id + "-composer"} onCancel={(event) => { if (submitting) event.preventDefault(); }}>
        <header><div><h3 id={id + "-composer"}>New support ticket</h3><p>Tell us what happened and where you got stuck.</p></div>
          <button type="button" autoFocus disabled={submitting} onClick={() => dialog.current?.close()} aria-label="Close ticket form">×</button>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          {error && <p className="irsspl-support-error" role="alert">{error}</p>}
          <fieldset disabled={submitting}>
            <legend className="irsspl-support-sr">Ticket details</legend>
            <label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value as typeof form.category })}>{categories.map((category) => <option key={category} value={category}>{label(category)}</option>)}</select></label>
            <label>Priority<select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as typeof form.priority })}>{priorities.map((priority) => <option key={priority} value={priority}>{label(priority)}</option>)}</select></label>
            <label className="irsspl-support-wide">Subject<input required value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} /></label>
            <label className="irsspl-support-wide">Description<textarea rows={4} required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            <label className="irsspl-support-wide">Attachment (optional)<small>PNG, JPG, or PDF. Uploaded when you submit.</small><input type="file" accept=".png,.jpg,.jpeg,.pdf" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setFileRef(null); }} /></label>
          </fieldset>
          <footer><button className="irsspl-support-primary" type="submit" disabled={submitting}>{submitting ? "Submitting..." : "Submit ticket"}</button></footer>
        </form>
      </dialog>
    </div>
  );
}

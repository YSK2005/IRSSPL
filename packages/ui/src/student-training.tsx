import { useId, useRef, useState, type FormEvent } from "react";
import type { StudentTrainingSummary } from "@irsspl/shared";
import "./student-training.css";

type LeaveDraft = { from_date: string; to_date: string; reason: string };
type Props = {
  training: StudentTrainingSummary | null;
  loading: boolean;
  leave: LeaveDraft;
  onLeaveChange: (next: LeaveDraft) => void;
  onSubmitLeave: (event: FormEvent<HTMLFormElement>) => Promise<string | null>;
};

const dateFormatter = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function DateLabel({ value }: { value: string }) {
  const day = value.slice(0, 10);
  const date = new Date(day + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(date.getTime())
    ? <time dateTime={day}>{dateFormatter.format(date)}</time> : <>{value}</>;
}

function pretty(status: string) {
  return status.toLowerCase().replace(/[_-]+/g, " ").replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function Icon({ attendance }: { attendance?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="15" rx="3" />
      <path d="M7.5 3.5v4m9-4v4m-13 2.5h17" />
      {attendance ? <path d="m8.7 15 2.1 2.1 4.3-4.3" /> : <path d="M9 15.5h6m-3-3v6" />}
    </svg>
  );
}

export function StudentTraining({ training, loading, leave, onLeaveChange, onSubmitLeave }: Props) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const [requestError, setRequestError] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [submittingError, setSubmittingError] = useState("");
  const sessions = training?.attendance ?? [];
  const requests = training?.leave_requests ?? [];
  const rate = training && sessions.length > 0 && Number.isFinite(training.attendance_percentage) ? training.attendance_percentage : null;
  const dateError = leave.from_date && leave.to_date && leave.to_date < leave.from_date ? "End date must be on or after the start date." : "";
  const disabled = loading || pending || !training;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || dateError) return;
    if (!leave.reason.trim()) {
      setSubmittingError("Enter a reason for your leave request.");
      return;
    }
    setSubmittingError("");
    setRequestError("");
    setPending(true);
    try {
      const error = await onSubmitLeave(event);
      if (error) setRequestError(error);
      else drawer.current?.close();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="irsspl-training-clock">
      <div className="irsspl-training-score">
        <div><span>Attendance rate</span><strong>{rate === null ? "—" : rate + "%"}</strong></div>
        <div><span>Sessions recorded</span><strong>{training ? sessions.length : "—"}</strong></div>
        <button ref={trigger} type="button" className="irsspl-training-action" aria-haspopup="dialog" disabled={!training || loading || pending}
          onClick={() => { if (drawer.current && !drawer.current.open) { drawer.current.showModal(); startInput.current?.focus(); } }}>
          <Icon /> Request Leave
        </button>
      </div>

      <section className="irsspl-training-feed" aria-labelledby={id + "-attendance"} aria-busy={loading}>
        <header><span className="irsspl-training-mark"><Icon attendance /></span><h3 id={id + "-attendance"}>Attendance timeline</h3></header>
        {sessions.length ? (
          <ol className="irsspl-training-track">
            {[...sessions].sort((a, b) => b.session_date.localeCompare(a.session_date)).map((entry) => (
              <li key={entry.attendance_id}>
                <div className="irsspl-training-day"><DateLabel value={entry.session_date} /></div>
                <div className="irsspl-training-stop">
                  <strong>{entry.batch_name}</strong>
                  {entry.notes && <p>{entry.notes}</p>}
                </div>
                <span className="irsspl-safety-status" data-tone={entry.status === "PRESENT" ? "clear" : "neutral"}>{pretty(entry.status)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="irsspl-training-start">
            <span className="irsspl-training-point" aria-hidden="true" />
            <div>
              <strong>{loading ? "Loading attendance…" : training ? "No attendance recorded yet" : "Attendance unavailable"}</strong>
              <p>{loading ? "Checking the latest training records." : training ? "Your first recorded session will start the timeline." : "Select Refresh to try again."}</p>
            </div>
          </div>
        )}
      </section>

      <section className="irsspl-training-leave-history" aria-labelledby={id + "-history"} aria-busy={loading}>
        <h3 id={id + "-history"}>Leave history</h3>
        {requests.length ? (
          <ul>
            {requests.map((entry) => (
              <li key={entry.leave_id}>
                <div><strong><DateLabel value={entry.from_date} />{entry.from_date !== entry.to_date && <> – <DateLabel value={entry.to_date} /></>}</strong><p>{entry.reason}</p></div>
                <span className="irsspl-safety-status" data-tone={entry.status === "APPROVED" ? "clear" : "neutral"}>{pretty(entry.status)}</span>
              </li>
            ))}
          </ul>
        ) : <p>{loading ? "Loading leave history…" : training ? "No leave requests yet." : "Leave history couldn’t be loaded."}</p>}
      </section>

      <dialog ref={drawer} className="irsspl-training-drawer" aria-labelledby={id + "-drawer"} onClose={() => trigger.current?.focus()}>
        <div className="irsspl-training-drawer-head">
          <div><h3 id={id + "-drawer"}>Request leave</h3><p>Choose the dates and add your reason.</p></div>
          <button type="button" className="irsspl-training-close" aria-label="Close leave drawer" onClick={() => drawer.current?.close()}>×</button>
        </div>
        <form className="irsspl-safety-form irsspl-training-drawer-form" onSubmit={(event) => void submit(event)} aria-busy={pending}>
          <fieldset className="irsspl-safety-fields" disabled={disabled}>
            <legend className="irsspl-safety-sr">Leave request details</legend>
            <label className="irsspl-safety-field"><span>Start date</span>
              <input ref={startInput} type="date" required value={leave.from_date} onChange={(event) => onLeaveChange({ ...leave, from_date: event.target.value })} />
            </label>
            <label className="irsspl-safety-field"><span>End date</span>
              <input type="date" required min={leave.from_date || undefined} value={leave.to_date} aria-invalid={dateError ? true : undefined} aria-describedby={dateError ? id + "-date-error" : undefined} onChange={(event) => onLeaveChange({ ...leave, to_date: event.target.value })} />
            </label>
            {dateError && <p id={id + "-date-error"} role="alert" className="irsspl-training-error irsspl-safety-full">{dateError}</p>}
            <label className="irsspl-safety-field irsspl-safety-full"><span>Reason for leave</span>
              <textarea required rows={4} value={leave.reason} aria-invalid={submittingError ? true : undefined} aria-describedby={submittingError ? id + "-reason-error" : undefined} onChange={(event) => { setSubmittingError(""); onLeaveChange({ ...leave, reason: event.target.value }); }} />
            </label>
            {submittingError && <p id={id + "-reason-error"} role="alert" className="irsspl-training-error irsspl-safety-full">{submittingError}</p>}
            {requestError && <p role="alert" className="irsspl-training-error irsspl-safety-full">{requestError}</p>}
          </fieldset>
          <div className="irsspl-safety-footer"><button type="submit" disabled={disabled}>{pending ? "Submitting…" : "Submit Leave Request"}</button></div>
        </form>
      </dialog>
    </div>
  );
}

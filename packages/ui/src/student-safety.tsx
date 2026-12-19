import { useId, useState, type FormEvent, type ReactNode } from "react";
import type { MedicalProfileData, SafetyIncidentItem } from "@irsspl/shared";
import "./student-safety.css";

type MedicalDraft = {
  blood_group: string;
  allergies: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  medical_details: string;
  fitness_declared: boolean;
};
type IncidentDraft = {
  scope_type: "TRAINING" | "COMPETITION" | "SAFEGUARDING";
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  is_safeguarding: boolean;
  description: string;
};
type Props = {
  medical: MedicalProfileData | null;
  medForm: MedicalDraft;
  incForm: IncidentDraft;
  incidents: SafetyIncidentItem[];
  loading: boolean;
  onMedicalChange: (data: MedicalDraft) => void;
  onIncidentChange: (data: IncidentDraft) => void;
  onSaveMedical: () => Promise<void>;
  onReportIncident: () => Promise<void>;
};

const incidentLabels = {
  TRAINING: "Training safety incident",
  COMPETITION: "Competition incident",
  SAFEGUARDING: "Confidential safeguarding report",
} as const;

function readable(status: string) {
  return status.toLowerCase().replace(/[_-]+/g, " ").replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function SafetyIcon({ type }: { type: "shield" | "medical" | "incident" }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === "shield" ? <><path d="M12 3 4.5 6v5.5c0 4.3 2.6 7.2 7.5 9.5 4.9-2.3 7.5-5.2 7.5-9.5V6L12 3Z" /><path d="m8.6 12 2.2 2.2 4.7-4.8" /></> :
        type === "medical" ? <><rect x="4" y="6" width="16" height="14" rx="3" /><path d="M9 6V4h6v2m-3 4v6m-3-3h6" /></> :
        <><path d="M12 3.8 3.2 18.2A1.1 1.1 0 0 0 4.1 20h15.8a1.1 1.1 0 0 0 .9-1.8L12 3.8Z" /><path d="M12 9v4.5m0 3h.01" /></>}
    </svg>
  );
}

function Field({ label, required, wide, children }: { label: string; required?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <label className={wide ? "irsspl-safety-field irsspl-safety-full" : "irsspl-safety-field"}>
      <span>{label}{required && <span className="irsspl-safety-required" aria-hidden="true"> *</span>}</span>
      {children}
    </label>
  );
}

export function StudentSafety({ medical, medForm, incForm, incidents, loading, onMedicalChange, onIncidentChange, onSaveMedical, onReportIncident }: Props) {
  const id = useId();
  const [view, setView] = useState<"medical" | "incident" | null>(null);
  const [pending, setPending] = useState<"medical" | "incident" | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, kind: "medical" | "incident") {
    event.preventDefault();
    if (loading || pending) return;
    setPending(kind);
    try {
      await (kind === "medical" ? onSaveMedical() : onReportIncident());
    } finally {
      setPending(null);
    }
  }

  const locked = loading || pending !== null;
  return (
    <div className="irsspl-safety-content">
      <section className="irsspl-safety-pass" aria-labelledby={id + "-clearance"}>
        <div className="irsspl-safety-pass-main" aria-busy={loading}>
          <div>
            <div className="irsspl-safety-pass-title">
              <span className="irsspl-safety-icon"><SafetyIcon type="shield" /></span>
              <h3 id={id + "-clearance"}>Athlete health pass</h3>
            </div>
            <div className="irsspl-safety-pass-clearance">
              <span>Clearance status</span>
              <strong className="irsspl-safety-status" data-tone={medical?.clearance_status === "CLEARED" ? "clear" : "neutral"}>
                {medical ? readable(medical.clearance_status) : loading ? "Loading..." : "Not available"}
              </strong>
            </div>
          </div>
          <div className="irsspl-safety-blood">
            <span>Blood group</span>
            <strong>{medical?.blood_group || (loading ? "Loading..." : "Not set")}</strong>
          </div>
        </div>
        {!!medical?.active_restrictions.length && (
          <div className="irsspl-safety-restrictions">
            <strong>Active restrictions</strong>
            <ul>{medical.active_restrictions.map((item) => (
              <li key={item.restriction_id}>{item.reason} <span>· Set by {item.imposed_by_user_code}</span></li>
            ))}</ul>
          </div>
        )}
        <div className="irsspl-safety-pass-actions">
          <button type="button" disabled={locked} aria-expanded={view === "medical"} aria-controls={id + "-editor"} onClick={() => setView(view === "medical" ? null : "medical")}>
            <SafetyIcon type="medical" /> {view === "medical" ? "Close editor" : "Edit medical profile"}
          </button>
          <button type="button" disabled={locked} aria-expanded={view === "incident"} aria-controls={id + "-report"} onClick={() => setView(view === "incident" ? null : "incident")}>
            <SafetyIcon type="incident" /> {view === "incident" ? "Close report form" : "Report an incident"}
          </button>
        </div>
      </section>

      <section className="irsspl-safety-worksheet" id={id + "-editor"} hidden={view !== "medical"} aria-labelledby={id + "-medical"}>
        <header className="irsspl-safety-worksheet-heading">
          <span className="irsspl-safety-icon"><SafetyIcon type="medical" /></span>
          <h3 id={id + "-medical"}>Medical profile</h3>
        </header>
        <form className="irsspl-safety-form" onSubmit={(event) => void submit(event, "medical")} aria-busy={pending === "medical"}>
          <fieldset className="irsspl-safety-group" disabled={locked}>
            <legend>Health details</legend>
            <div className="irsspl-safety-fields">
              <Field label="Blood group"><input value={medForm.blood_group} placeholder="e.g. O+" onChange={(event) => onMedicalChange({ ...medForm, blood_group: event.target.value })} /></Field>
              <Field label="Allergies"><input value={medForm.allergies} onChange={(event) => onMedicalChange({ ...medForm, allergies: event.target.value })} /></Field>
            </div>
          </fieldset>
          <fieldset className="irsspl-safety-group" disabled={locked}>
            <legend>Emergency contact</legend>
            <div className="irsspl-safety-fields">
              <Field label="Emergency contact name" required><input required autoComplete="off" value={medForm.emergency_contact_name} onChange={(event) => onMedicalChange({ ...medForm, emergency_contact_name: event.target.value })} /></Field>
              <Field label="Emergency contact phone" required><input required type="tel" autoComplete="off" value={medForm.emergency_contact_phone} onChange={(event) => onMedicalChange({ ...medForm, emergency_contact_phone: event.target.value })} /></Field>
            </div>
          </fieldset>
          <fieldset className="irsspl-safety-group" disabled={locked}>
            <legend>Private notes</legend>
            <div className="irsspl-safety-fields">
              <Field label="Confidential medical notes" wide><textarea rows={3} value={medForm.medical_details} onChange={(event) => onMedicalChange({ ...medForm, medical_details: event.target.value })} /></Field>
            </div>
          </fieldset>
          <div className="irsspl-safety-footer"><button type="submit" disabled={locked}>{pending === "medical" ? "Saving..." : "Save Medical Profile"}</button></div>
        </form>
      </section>

      <section className="irsspl-safety-worksheet" id={id + "-report"} hidden={view !== "incident"} aria-labelledby={id + "-report-title"}>
        <header className="irsspl-safety-worksheet-heading"><span className="irsspl-safety-icon"><SafetyIcon type="incident" /></span><h3 id={id + "-report-title"}>Incident report</h3></header>
        <form className="irsspl-safety-form" onSubmit={(event) => void submit(event, "incident")} aria-busy={pending === "incident"}>
          <fieldset className="irsspl-safety-fields" disabled={locked}>
            <legend className="irsspl-safety-sr">Incident details</legend>
            <Field label="Incident type" wide>
              <select value={incForm.scope_type} onChange={(event) => {
                const scope_type = event.target.value as IncidentDraft["scope_type"];
                onIncidentChange({ ...incForm, scope_type, is_safeguarding: scope_type === "SAFEGUARDING" });
              }}>
                {Object.entries(incidentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Severity" wide>
              <select value={incForm.severity} onChange={(event) => onIncidentChange({ ...incForm, severity: event.target.value as IncidentDraft["severity"] })}>
                {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((severity) => <option key={severity} value={severity}>{readable(severity)}</option>)}
              </select>
            </Field>
            <Field label="Incident description" required wide><textarea required rows={3} value={incForm.description} onChange={(event) => onIncidentChange({ ...incForm, description: event.target.value })} /></Field>
          </fieldset>
          <div className="irsspl-safety-footer"><button type="submit" disabled={locked}>{pending === "incident" ? "Reporting…" : "Submit incident report"}</button></div>
        </form>
      </section>

      {incidents.length > 0 && (
        <section className="irsspl-safety-history" aria-labelledby={id + "-history"}>
          <h3 id={id + "-history"}>Incident History</h3>
          <ul>
            {incidents.map((item) => (
              <li key={item.incident_id}>
                <div><strong>{incidentLabels[item.scope_type as keyof typeof incidentLabels] || readable(item.scope_type)}</strong><span className="irsspl-safety-status">{readable(item.severity)}</span><span className="irsspl-safety-status">{readable(item.status)}</span></div>
                <p>{item.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

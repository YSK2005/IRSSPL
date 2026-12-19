import { useId, type ReactNode } from "react";
import type { EnrollmentItem, LeagueTeamItem, TeamRosterItem } from "@irsspl/shared";
import "./student-assignments.css";

type AssignmentKind = "batches" | "teams";

type StudentAssignmentsProps = {
  activeCode: string;
  enrollments: EnrollmentItem[];
  teams: LeagueTeamItem[];
  teamRosters: Record<string, TeamRosterItem[]>;
  loading: boolean;
  batchUnavailable: boolean;
  teamUnavailable: boolean;
  onConfirmRoster: (rosterId: string) => void;
};

const labels = {
  batches: {
    title: "Assigned Batches",
    empty: "No batch assigned yet",
    detail: "Your training batch will appear here once it’s assigned.",
    noun: "batch",
  },
  teams: {
    title: "League Teams",
    empty: "No team assigned yet",
    detail: "Roster invitations and approved team spots will appear here.",
    noun: "team",
  },
} as const;

function readable(value: string) {
  return value.toLowerCase().replace(/[_-]+/g, " ").replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function AssignmentIcon({ kind, large = false }: { kind: AssignmentKind; large?: boolean }) {
  if (large) {
    return (
      <svg className="irsspl-assignments-art" viewBox="0 0 196 112" fill="none" aria-hidden="true">
        <path d="M5 87c22-28 48-43 83-43h99M6 99c26-28 50-41 84-41h98M19 104c24-22 43-29 72-29h80" stroke="var(--assign-track)" strokeWidth="1.25" />
        <path d="M17 37h23m-16 7h15m116 48h24m-19 7h10" stroke="var(--assign-deep)" strokeWidth="1.4" strokeLinecap="round" opacity=".5" />
        <circle cx="98" cy="57" r="46" fill="var(--assign-peach)" />
        {kind === "batches" ? (
          <>
            <rect x="63" y="28" width="66" height="62" rx="10" fill="#fff" stroke="var(--assign-slate)" strokeWidth="2.5" transform="rotate(-8 96 59)" />
            <path d="M62 45l66-9" stroke="var(--assign-orange)" strokeWidth="5" />
            <path d="m76 20 2 14m34-19 2 14" stroke="var(--assign-slate)" strokeWidth="3.5" strokeLinecap="round" />
            <path d="m78 58 11-2m9-1 12-2M80 69l11-2m9-1 9-1" stroke="var(--assign-slate)" strokeWidth="2" strokeLinecap="round" opacity=".6" />
            <circle cx="126" cy="77" r="15" fill="var(--assign-orange)" stroke="#fff" strokeWidth="3" />
            <path d="m120 77 4 4 7-8" stroke="var(--assign-ink)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <path d="M98 16c11 8 22 10 33 10v25c0 23-14 36-33 47-19-11-33-24-33-47V26c11 0 22-2 33-10Z" fill="var(--assign-night)" />
            <path d="M98 23c10 6 19 8 27 9v19c0 19-11 31-27 41-16-10-27-22-27-41V32c8-1 17-3 27-9Z" fill="var(--assign-slate)" stroke="#fff" strokeOpacity=".65" strokeWidth="1.2" />
            <path d="m98 37 4.1 9.2 10 1.1-7.4 6.8 2 9.8-8.7-5-8.7 5 2-9.8-7.4-6.8 10-1.1L98 37Z" fill="var(--assign-bright)" />
            <path d="M86 70h24" stroke="var(--assign-bright)" strokeWidth="1.7" strokeLinecap="round" />
          </>
        )}
      </svg>
    );
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "batches" ? (
        <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M7.5 3.5v4m9-4v4m-13 2.5h17m-13 4h3m3 0h3m-9 3h3" /></>
      ) : (
        <><path d="M8 4h8v6a4 4 0 0 1-8 0V4Zm4 10v4m-4 2h8m-8-9H6a2 2 0 0 1-2-2V7h4m8 4h2a2 2 0 0 0 2-2V7h-4" /></>
      )}
    </svg>
  );
}

function AssignmentCard({ kind, count, loading, unavailable, children }: {
  kind: AssignmentKind; count: number; loading: boolean; unavailable: boolean; children: ReactNode;
}) {
  const headingId = useId();
  const copy = labels[kind];
  return (
    <section
      className="irsspl-assignments-card"
      data-kind={kind}
      aria-labelledby={headingId}
      aria-busy={loading}
    >
      <header className="irsspl-assignments-card-header">
        <span className="irsspl-assignments-icon"><AssignmentIcon kind={kind} /></span>
        <h3 id={headingId}>{copy.title}</h3>
        <span className="irsspl-assignments-count">{loading && count === 0 ? "…" : unavailable && count === 0 ? "—" : count}</span>
      </header>
      {count > 0 ? children : (
        <div className="irsspl-assignments-empty">
          <AssignmentIcon kind={kind} large />
          <strong>{loading ? "Loading " + copy.noun + " information…" : unavailable ? "Couldn’t load " + copy.noun + " information" : copy.empty}</strong>
          <p>{loading ? "Checking for updates." : unavailable ? "Select Refresh to try again." : copy.detail}</p>
        </div>
      )}
      {unavailable && count > 0 && <p className="irsspl-assignments-warning" role="status">Some information couldn’t be updated. Select Refresh to try again.</p>}
    </section>
  );
}

export function StudentAssignments({ activeCode, enrollments, teams, teamRosters, loading, batchUnavailable, teamUnavailable, onConfirmRoster }: StudentAssignmentsProps) {
  const batches = enrollments.filter((enrollment) => enrollment.athlete_user_code === activeCode);
  const athleteTeams = teams.flatMap((team) => {
    const roster = (teamRosters[team.team_id] || []).filter((entry) => entry.athlete_user_code === activeCode);
    return roster.length ? [{ team, roster }] : [];
  });

  return (
    <div className="irsspl-assignments">
      <AssignmentCard kind="batches" count={batches.length} loading={loading} unavailable={batchUnavailable}>
        <ul className="irsspl-assignments-list">
          {batches.map((batch) => (
            <li key={batch.enrollment_id} className="irsspl-assignments-item">
              <div className="irsspl-assignments-item-top">
                <h4>{batch.batch_name || batch.batch_id}</h4>
                <span className="irsspl-assignments-status">{readable(batch.status)}</span>
              </div>
              <p>{batch.academy_name || "Academy"} <span aria-hidden="true">·</span> {readable(batch.enrollment_type)}</p>
            </li>
          ))}
        </ul>
      </AssignmentCard>
      <AssignmentCard kind="teams" count={athleteTeams.length} loading={loading} unavailable={teamUnavailable}>
        <ul className="irsspl-assignments-list">
          {athleteTeams.map(({ team, roster }) => (
            <li key={team.team_id} className="irsspl-assignments-item">
              <div className="irsspl-assignments-item-top">
                <h4>{team.name}</h4>
                <span className="irsspl-assignments-status">{readable(team.status)}</span>
              </div>
              <p>{[team.academy_name, team.category, team.season_name].filter(Boolean).join(" · ")}</p>
              <ul className="irsspl-assignments-roster">
                {roster.map((entry) => {
                  const status = entry.status === "PROPOSED" && !entry.guardian_confirmed
                    ? "Awaiting your confirmation"
                    : entry.status === "CONFIRMED" ? "Awaiting roster approval" : readable(entry.status);
                  return (
                    <li key={entry.roster_id}>
                      <div>
                        <strong>{status}</strong>
                        <span>Role: {readable(entry.roster_role)}</span>
                      </div>
                      {!entry.guardian_confirmed && (
                        <button className="irsspl-assignments-confirm" type="button" onClick={() => onConfirmRoster(entry.roster_id)}>
                          Confirm roster spot
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </AssignmentCard>
    </div>
  );
}

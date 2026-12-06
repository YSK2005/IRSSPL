"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchPublicVerification, type PublicVerifyResponse } from "@irsspl/shared";
import {
  PublicRouteShell,
  cardStyle,
  primaryBtnStyle,
} from "../../../../components/PublicRouteShell";

export default function PublicVerifyPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";
  const [data, setData] = useState<PublicVerifyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Missing verification token.");
      setLoading(false);
      return;
    }
    let active = true;
    fetchPublicVerification(token)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Verification lookup failed.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <PublicRouteShell
      eyebrow="FR-MEM-03 · Public Authenticity Check"
      title="Digital ID Verification"
      subtitle="Limited public verification output. Sensitive fields such as date of birth, blood group, and contact details are excluded."
    >
      <div style={cardStyle}>
        {loading ? (
          <p style={{ margin: 0, color: "#6B2D3D" }}>Checking server verification state...</p>
        ) : error ? (
          <div>
            <p style={{ color: "#7A1C24", fontWeight: 700, marginTop: 0 }}>{error}</p>
            <Link href="/membership" style={{ ...primaryBtnStyle, textDecoration: "none" }}>
              Back to Membership Verification
            </Link>
          </div>
        ) : data ? (
          <div>
            <div
              style={{
                display: "inline-block",
                padding: "6px 14px",
                borderRadius: 999,
                fontWeight: 700,
                fontSize: "0.86rem",
                background: data.valid ? "#E6F4EA" : "#FDECEC",
                color: data.valid ? "#1E6B3A" : "#7A1C24",
                marginBottom: 16,
              }}
            >
              {data.valid ? "VALID IRSSPL MEMBERSHIP" : `NOT ACTIVE (${data.membership_status})`}
            </div>

            <dl
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                gap: 14,
                background: "#FAF6F0",
                padding: 16,
                borderRadius: 12,
              }}
            >
              <div>
                <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Member Name</dt>
                <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{data.full_name}</dd>
              </div>
              <div>
                <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Permanent User ID</dt>
                <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{data.user_code}</dd>
              </div>
              <div>
                <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Member Type</dt>
                <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{data.member_type}</dd>
              </div>
              <div>
                <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Membership Status</dt>
                <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{data.membership_status}</dd>
              </div>
              {data.academy_name && (
                <div>
                  <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Academy</dt>
                  <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{data.academy_name}</dd>
                </div>
              )}
              {data.skate_type && (
                <div>
                  <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Discipline</dt>
                  <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{data.skate_type}</dd>
                </div>
              )}
              {data.valid_until && (
                <div>
                  <dt style={{ fontSize: "0.78rem", color: "#6B2D3D" }}>Valid Until</dt>
                  <dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{data.valid_until}</dd>
                </div>
              )}
            </dl>

            <p style={{ fontSize: "0.85rem", color: "#6B2D3D", marginTop: 14 }}>
              {data.stale_warning}
            </p>
          </div>
        ) : null}
      </div>
    </PublicRouteShell>
  );
}

import Link from "next/link";
import { ArrowUpRight, UsersRound, Medal, Timer } from "lucide-react";
import { PublicRouteShell } from "../../components/PublicRouteShell";

const choices = [
  { role: "Student", audience: "Ages 18+", href: "/register/student", icon: Medal,
    description: "Register for yourself to join an academy, track your training and enter competitions." },
  { role: "Parent or guardian", audience: "Skaters under 18", href: "/register/parent", icon: UsersRound,
    description: "Create your account first, then add your child and manage their skating activities." },
  { role: "Coach", audience: "Academy and league", href: "/register/coach", icon: Timer,
    description: "Apply for coaching credentials with your qualifications and certifications." },
];

export default function RegisterSelectionPage() {
  return <PublicRouteShell eyebrow="Registration" title="Choose your role" hideNav
    subtitle="Select the account that fits how you take part in the league.">
    <div className="role-choices">
      {choices.map(({role,audience,href,description,icon: Icon}) =>
        <Link key={href} href={href} className="role-choice">
          <Icon size={34} strokeWidth={1.7} aria-hidden="true"/>
          <span className="league-kicker">{audience}</span>
          <h2>{role}</h2>
          <p>{description}</p>
          <span className="role-next">Register as {role === "Parent or guardian" ? "a parent" : "a " + role.toLowerCase()} <ArrowUpRight size={19} /></span>
        </Link>)}
    </div>
    <div className="role-status">Already applied? <Link href="/register/status">Track your application</Link></div>
  </PublicRouteShell>;
}

"use client";

import dynamic from "next/dynamic";

const LandingPage = dynamic(() => import("../landing/App.jsx"), {
  ssr: false,
});

export default function PublicHomePage() {
  return <LandingPage />;
}

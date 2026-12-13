"use client";

import dynamic from "next/dynamic";
import { EspnLightLiveTicker } from "../components/EspnLightLiveTicker";

const LandingPage = dynamic(() => import("../landing/App.jsx"), {
  ssr: false,
});

export default function PublicHomePage() {
  return (
    <>
      <LandingPage />
      <EspnLightLiveTicker />
    </>
  );
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import Landing from "./Landing";

const HeroSkate3D = dynamic(() => import("./components/HeroSkate3D"), { ssr: false });
const CraftCube3D = dynamic(() => import("./components/CraftCube3D"), { ssr: false });

export default function App() {
  return <Landing Link={Link} HeroSkate3D={HeroSkate3D} CraftCube3D={CraftCube3D} />;
}

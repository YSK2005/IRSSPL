import Landing from "../apps/public/src/landing/Landing";
import HeroSkate3D from "../apps/public/src/landing/components/HeroSkate3D";
import CraftCube3D from "../apps/public/src/landing/components/CraftCube3D";

const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const publicUrl = import.meta.env.VITE_PUBLIC_URL || (local ? location.protocol + "//" + location.hostname + ":3000" : "");

function LeagueLink({ href, ...props }) {
  return <a {...props} href={href.startsWith("/") ? publicUrl + href : href} />;
}

export default function App() {
  return <Landing Link={LeagueLink} HeroSkate3D={HeroSkate3D} CraftCube3D={CraftCube3D} />;
}

// Five setups of one personal software factory, chosen by the URL hash: #pocket, #terminal, #studio, #crew, #digest.
import { useEffect, useState, type ComponentType } from "react";
import * as crew from "./crew";
import * as digest from "./digest";
import type { SetupMeta } from "./frame";
import { Gallery } from "./gallery";
import * as pocket from "./pocket";
import * as studio from "./studio";
import * as terminal from "./terminal";

const SETUPS: { meta: SetupMeta; View: ComponentType }[] = [pocket, terminal, studio, crew, digest];

const route = () => decodeURIComponent(window.location.hash.replace(/^#\/?/, ""));

export function App() {
  const [id, setId] = useState(route);
  useEffect(() => {
    const on = () => {
      setId(route());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const setup = SETUPS.find((s) => s.meta.id === id);
  useEffect(() => {
    document.title = setup ? `${setup.meta.title} · The Shed` : "The Shed · five ways to talk to your foreman";
  }, [setup]);
  if (!setup) return <Gallery setups={SETUPS.map((s) => s.meta)} />;
  return <setup.View key={setup.meta.id} />;
}

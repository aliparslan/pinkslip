import { createFileRoute } from "@tanstack/react-router";
import { Shortcuts } from "../features/keys/Shortcuts";

// A page of You (back goes there); every key on it is the site's, so it needs no session.
export const Route = createFileRoute("/shortcuts")({
  ssr: false,
  staticData: { page: { title: "Keyboard shortcuts", shell: "consumer", depth: 1, root: "you", access: "public" } },
  head: () => ({ meta: [{ title: "Keyboard shortcuts · Pinkslip" }] }),
  component: Shortcuts,
});

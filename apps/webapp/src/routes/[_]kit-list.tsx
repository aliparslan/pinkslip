import { createFileRoute, notFound } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Heading, Stack, Text, toast, ToggleGroup, UNDO_TOAST_DURATION } from "../ui";
import type { JobRowDensity } from "../ui";
import { listSections } from "../features/feed/sections";
import { JobList } from "../features/jobs/JobList";
import { demoJobs } from "../features/jobs/demo-jobs";
import type { JobRowJob } from "../features/jobs/JobRow";
import styles from "../styles/Kit.module.css";

// Development only: 300 fixture rows to exercise the virtualized list and the
// row actions without an API (e2e/jobs.pw.ts). The other looks draw the app
// kit's row (`src/ui`) as the Jobs list does, with its headings and the bot
// mark, at each density the owner is choosing between (e2e/lines.pw.ts).
export const Route = createFileRoute("/_kit-list")({
  ssr: false,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({ meta: [{ title: "Job list demo · Pinkslip" }] }),
  component: KitList,
});

function KitList() {
  const initial = useMemo(() => demoJobs(300), []);
  const [jobs, setJobs] = useState<JobRowJob[]>(initial);
  const [viewed, setViewed] = useState<ReadonlySet<string>>(() => new Set(["demo-3"]));
  const [look, setLook] = useState<"port" | JobRowDensity>("port");
  const lines = look !== "port";
  // As if the last look was five hours ago.
  const sections = useMemo(() => listSections(jobs, { since: Date.now() - 5 * 60 * 60 * 1000, more: false }), [jobs]);
  const mark = (id: string, value: boolean) => setViewed((current) => {
    const next = new Set(current);
    if (value) next.add(id);
    else next.delete(id);
    return next;
  });

  return <Stack gap="6">
    <Stack gap="2">
      <Heading level={1} variant="root">Job list</Heading>
      <Text as="p" role="desk" tone="ink-3">{jobs.length} fixture jobs, virtualized.</Text>
      <ToggleGroup label="Row" variant="segmented" value={look} onValueChange={setLook} options={[
        { value: "port", label: "Old" },
        { value: "app", label: "As the app" },
        { value: "line", label: "One line" },
      ]} />
    </Stack>
    <div className={lines ? styles.lines : styles.bleed}><JobList
      jobs={jobs}
      viewed={viewed}
      sections={lines ? sections : undefined}
      sendMark={lines}
      density={lines ? look : undefined}
      onOpen={(job) => mark(job.id, true)}
      actions={{
        onSave: (job) => {
          setJobs((current) => current.map((entry) => entry.id === job.id ? { ...entry, saved: true } : entry));
          toast.success("Job saved");
        },
        onToggleRead: (job, value) => mark(job.id, value),
        onHide: (job) => {
          const index = jobs.findIndex((entry) => entry.id === job.id);
          setJobs((current) => current.filter((entry) => entry.id !== job.id));
          toast.show({
            message: "Job hidden from your feed",
            duration: UNDO_TOAST_DURATION,
            action: { label: "Undo", run: () => setJobs((current) => [...current.slice(0, index), job, ...current.slice(index)]) },
          });
        },
        onBlock: (job) => toast.success(`Blocked ${job.title} (demo)`),
      }}
    /></div>
  </Stack>;
}

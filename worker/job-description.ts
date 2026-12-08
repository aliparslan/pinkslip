import { getAdapter } from "./ats";

/** What's needed to fetch a job's description from its source. */
export interface DescribableJob {
  id: string;
  external_id: string;
  url: string;
  description: string | null;
  ats_type: string;
  source_type: string | null;
  ats_slug: string;
}

/** The job's description: stored, or fetched from its source once and kept. */
export async function ensureJobDescription(db: D1Database, job: DescribableJob): Promise<string | null> {
  if (job.description) return job.description;
  const adapter = getAdapter((job.source_type ?? job.ats_type) as never);
  if (!adapter) return null;

  const content = await adapter.fetchJobContent(job.ats_slug, job.external_id, job.url);
  if (!content.description) return null;

  await db.prepare(
    `UPDATE jobs
     SET description = ?, salary = COALESCE(?, salary)
     WHERE id = ?`
  ).bind(content.description, content.salary, job.id).run();

  return content.description;
}

/** The description of an open job by its id, or null. */
export async function jobDescription(db: D1Database, jobId: string): Promise<string | null> {
  const job = await db.prepare(
    `SELECT j.id, j.external_id, j.url, j.description, c.ats_type, c.source_type, c.ats_slug
     FROM jobs j JOIN companies c ON c.id = j.company_id
     WHERE j.id = ? AND j.closed_at IS NULL`
  ).bind(jobId).first<DescribableJob>();
  return job ? ensureJobDescription(db, job) : null;
}

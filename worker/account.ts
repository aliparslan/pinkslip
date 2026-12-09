import type {
  PreferenceRow,
  ProfileRow,
  ResumeProfile,
  TailoringRow,
} from "./types";
import { createEmptyResumeProfile, normalizeResumeProfile } from "../shared/resume-profile";
import { deleteUserArtifactObjects } from "./tailor/artifact-storage";
import { mergeApplicationConflicts } from "./applications";
import { mergeGuestPlan } from "./plans";
import { deleteApplyFiles } from "./apply/send-files";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

type AccountRole = "user" | "admin";

export function mergedAccountRole(sourceRole: AccountRole, targetRole: AccountRole): AccountRole {
  return sourceRole === "admin" || targetRole === "admin" ? "admin" : "user";
}

export async function preserveMergedAccountRole(
  db: D1Database,
  sourceUserId: string,
  targetUserId: string
): Promise<void> {
  const [source, target] = await Promise.all([
    db.prepare("SELECT role FROM users WHERE id = ? LIMIT 1")
      .bind(sourceUserId)
      .first<{ role: AccountRole }>(),
    db.prepare("SELECT role FROM users WHERE id = ? LIMIT 1")
      .bind(targetUserId)
      .first<{ role: AccountRole }>(),
  ]);

  if (!source || !target) return;
  const role = mergedAccountRole(source.role, target.role);
  if (role === target.role) return;

  await db.prepare("UPDATE users SET role = ? WHERE id = ?")
    .bind(role, targetUserId)
    .run();
}

export async function saveMergeBackup(
  db: D1Database,
  args: {
    userId: string;
    sourceUserId: string;
    kind: string;
    payload: unknown;
    label: string;
  }
) {
  await db.prepare(
    `INSERT INTO account_merge_backups (id, user_id, source_user_id, kind, label, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(),
    args.userId,
    args.sourceUserId,
    args.kind,
    args.label,
    JSON.stringify(args.payload),
    new Date().toISOString()
  ).run();
}

export async function readUserPreferences(
  db: D1Database,
  userId: string
): Promise<Record<string, unknown>> {
  // NOTE: Preferences are strictly per-user. We deliberately do NOT fall back to
  // the legacy global `preferences` table here — doing so leaked the original
  // single-user owner's search profile to every fresh guest account.
  const result = await db.prepare(
    `SELECT key, value, updated_at
     FROM user_preferences
     WHERE user_id = ?`
  ).bind(userId).all<PreferenceRow>();
  const out: Record<string, unknown> = {};
  for (const row of result.results ?? []) {
    try {
      out[row.key] = JSON.parse(row.value);
    } catch {
      out[row.key] = row.value;
    }
  }
  return out;
}

export async function getUserProfile(
  db: D1Database,
  userId: string
): Promise<{ data: ResumeProfile; updated_at: string | null }> {
  const existing = await db.prepare(
    `SELECT user_id, data, created_at, updated_at
     FROM user_profiles
     WHERE user_id = ?`
  ).bind(userId).first<ProfileRow>();

  if (existing) {
    try {
      return {
        data: normalizeResumeProfile(JSON.parse(existing.data)),
        updated_at: existing.updated_at,
      };
    } catch {
      return { data: createEmptyResumeProfile(), updated_at: existing.updated_at };
    }
  }

  // No per-user profile yet → return an empty profile. We deliberately do NOT
  // fall back to the legacy global `profile` table; that leaked the original
  // owner's resume/contact details into every fresh guest account.
  return { data: createEmptyResumeProfile(), updated_at: null };
}

export async function saveUserProfile(
  db: D1Database,
  userId: string,
  profile: ResumeProfile
): Promise<{ data: ResumeProfile; updated_at: string }> {
  const now = new Date().toISOString();
  const normalized = normalizeResumeProfile(profile);
  const dataJson = JSON.stringify(normalized);
  await db.prepare(
    `INSERT INTO user_profiles (user_id, data, created_at, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).bind(userId, dataJson, now, now).run();
  return { data: normalized, updated_at: now };
}

export async function getLatestUserTailoring(
  db: D1Database,
  userId: string,
  jobId: string
): Promise<TailoringRow | null> {
  const row = await db.prepare(
    `SELECT *
     FROM tailorings
     WHERE user_id = ? AND job_id = ?
     ORDER BY datetime(created_at) DESC, created_at DESC
     LIMIT 1`
  ).bind(userId, jobId).first<TailoringRow>();
  // No legacy `user_id IS NULL` fallback: tailorings are private per user.
  return row ?? null;
}

async function copyMissingPreferences(db: D1Database, sourceUserId: string, targetUserId: string) {
  const source = await db.prepare(
    "SELECT key, value, updated_at FROM user_preferences WHERE user_id = ?"
  ).bind(sourceUserId).all<PreferenceRow>();
  const target = await db.prepare(
    "SELECT key, value, updated_at FROM user_preferences WHERE user_id = ?"
  ).bind(targetUserId).all<PreferenceRow>();
  const targetMap = new Map((target.results ?? []).map((row) => [row.key, row]));

  const stmts: D1PreparedStatement[] = [];
  for (const row of source.results ?? []) {
    const existing = targetMap.get(row.key);
    const shouldOverwrite = !existing || (row.updated_at ?? "") > (existing.updated_at ?? "");
    if (!shouldOverwrite) continue;
    stmts.push(
      db.prepare(
        `INSERT INTO user_preferences (user_id, key, value, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      ).bind(targetUserId, row.key, row.value, row.updated_at ?? new Date().toISOString())
    );
  }
  if (stmts.length > 0) await db.batch(stmts);
}

async function mergeSingletonProfile(db: D1Database, sourceUserId: string, targetUserId: string, label: string) {
  const source = await db.prepare(
    "SELECT user_id, data, created_at, updated_at FROM user_profiles WHERE user_id = ?"
  ).bind(sourceUserId).first<ProfileRow>();
  if (!source) return;

  const target = await db.prepare(
    "SELECT user_id, data, created_at, updated_at FROM user_profiles WHERE user_id = ?"
  ).bind(targetUserId).first<ProfileRow>();

  if (!target) {
    await db.prepare(
      `INSERT INTO user_profiles (user_id, data, created_at, updated_at)
       VALUES (?, ?, ?, ?)`
    ).bind(targetUserId, source.data, source.created_at, source.updated_at).run();
    return;
  }

  if (target.data !== source.data) {
    await saveMergeBackup(db, {
      userId: targetUserId,
      sourceUserId,
      kind: "profile",
      payload: {
        data: source.data,
        created_at: source.created_at,
        updated_at: source.updated_at,
      },
      label,
    });
  }
}

/** Stops one phone's alerts for this account, leaving the account's other phones. */
export async function forgetPushInstallation(
  db: D1Database,
  userId: string,
  installationId: string
): Promise<void> {
  await db.batch([
    db.prepare(
      "DELETE FROM push_subscriptions WHERE user_id = ? AND platform = 'ios' AND installation_id = ?"
    ).bind(userId, installationId),
  ]);
}

export async function mergePushSubscriptions(
  db: D1Database,
  sourceUserId: string,
  targetUserId: string
): Promise<void> {
  if (sourceUserId === targetUserId) return;

  // A guest and an account can hold different APNs tokens for the same app
  // installation. Resolve those collisions before moving ownership, keeping
  // the newer registration (the signing-in guest wins a timestamp tie).
  // D1 batches are transactions, so pruning and transfer commit together.
  await db.batch([
    db.prepare(
      `DELETE FROM push_subscriptions
       WHERE user_id = ? AND platform = 'ios' AND installation_id IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM push_subscriptions source
           WHERE source.user_id = ? AND source.platform = 'ios'
             AND source.installation_id = push_subscriptions.installation_id
             AND julianday(source.created_at) >= julianday(push_subscriptions.created_at)
         )`
    ).bind(targetUserId, sourceUserId),
    db.prepare(
      `DELETE FROM push_subscriptions
       WHERE user_id = ? AND platform = 'ios' AND installation_id IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM push_subscriptions target
           WHERE target.user_id = ? AND target.platform = 'ios'
             AND target.installation_id = push_subscriptions.installation_id
         )`
    ).bind(sourceUserId, targetUserId),
    db.prepare("UPDATE push_subscriptions SET user_id = ? WHERE user_id = ?")
      .bind(targetUserId, sourceUserId),
  ]);
}

export async function mergeGuestDataIntoAccount(
  db: D1Database,
  args: {
    sourceUserId: string;
    targetUserId: string;
    sourceLabel: string;
  }
) {
  const { sourceUserId, targetUserId, sourceLabel } = args;
  if (sourceUserId === targetUserId) return;

  // This merge is reached only after the user has proved control of a sign-in
  // identity. Preserve the strongest role before deleting the guest record so
  // an admin who first used the app anonymously cannot lose access at sign-in.
  await preserveMergedAccountRole(db, sourceUserId, targetUserId);

  await copyMissingPreferences(db, sourceUserId, targetUserId);
  await db.prepare(
    `INSERT INTO user_search_profiles (
       user_id, profile_json, notifications_enabled,
       onboarding_version, onboarding_completed_at, match_cursor_seen_at,
       created_at, updated_at
     )
     SELECT ?, profile_json, notifications_enabled,
            onboarding_version, onboarding_completed_at, NULL, created_at, updated_at
     FROM user_search_profiles
     WHERE user_id = ?
     ON CONFLICT(user_id) DO UPDATE SET
       profile_json = excluded.profile_json,
       notifications_enabled = excluded.notifications_enabled,
       onboarding_version = excluded.onboarding_version,
       onboarding_completed_at = excluded.onboarding_completed_at,
       match_cursor_seen_at = NULL,
       match_head_seen_at = NULL,
       updated_at = excluded.updated_at
     WHERE datetime(excluded.updated_at) > datetime(user_search_profiles.updated_at)`
  ).bind(targetUserId, sourceUserId).run().catch(() => undefined);
  await db.prepare("DELETE FROM user_job_matches WHERE user_id = ?")
    .bind(targetUserId)
    .run()
    .catch(() => undefined);
  await db.prepare(
    "UPDATE user_search_profiles SET match_cursor_seen_at = NULL, match_head_seen_at = NULL WHERE user_id = ?"
  ).bind(targetUserId).run().catch(() => undefined);

  await db.batch([
    db.prepare(
      `INSERT OR IGNORE INTO dismissed_jobs (user_id, job_id, dismissed_at)
       SELECT ?, job_id, dismissed_at
       FROM dismissed_jobs
       WHERE user_id = ?`
    ).bind(targetUserId, sourceUserId),
    db.prepare(
      `INSERT OR IGNORE INTO user_blocked_companies (user_id, company_id, blocked_at)
       SELECT ?, company_id, blocked_at
       FROM user_blocked_companies
       WHERE user_id = ?`
    ).bind(targetUserId, sourceUserId),
    db.prepare(
      `INSERT OR IGNORE INTO company_follows (user_id, company_id, created_at)
       SELECT ?, company_id, created_at
       FROM company_follows
       WHERE user_id = ?`
    ).bind(targetUserId, sourceUserId),
    db.prepare(
      `INSERT OR IGNORE INTO event_reminders (user_id, event_id, created_at)
       SELECT ?, event_id, created_at
       FROM event_reminders
       WHERE user_id = ?`
    ).bind(targetUserId, sourceUserId),
    db.prepare(
      `INSERT INTO viewed_jobs (user_id, job_id, viewed_at)
       SELECT ?, job_id, viewed_at
       FROM viewed_jobs
       WHERE user_id = ?
       ON CONFLICT(user_id, job_id) DO UPDATE SET
         viewed_at = CASE
           WHEN datetime(excluded.viewed_at) > datetime(viewed_jobs.viewed_at)
             THEN excluded.viewed_at
           ELSE viewed_jobs.viewed_at
         END`
    ).bind(targetUserId, sourceUserId),
  ]);

  await db.prepare(
    `INSERT INTO user_notification_settings (
       user_id, enabled, push_enabled, updated_at
     )
     SELECT ?, enabled, push_enabled, updated_at
     FROM user_notification_settings
     WHERE user_id = ?
     ON CONFLICT(user_id) DO UPDATE SET
       enabled = excluded.enabled,
       push_enabled = excluded.push_enabled,
       updated_at = excluded.updated_at
     WHERE datetime(excluded.updated_at) > datetime(user_notification_settings.updated_at)`
  ).bind(targetUserId, sourceUserId).run().catch(() => undefined);
  // Per-kind settings and the phone's time zone follow the same rule: the
  // newer choice wins. The notification log moves over, so the daily cap and
  // "never twice" still hold after signing in.
  await db.prepare(
    `INSERT INTO notification_settings (user_id, kind, enabled, mode, daily_time, updated_at)
     SELECT ?, kind, enabled, mode, daily_time, updated_at
     FROM notification_settings
     WHERE user_id = ?
     ON CONFLICT(user_id, kind) DO UPDATE SET
       enabled = excluded.enabled,
       mode = excluded.mode,
       daily_time = excluded.daily_time,
       updated_at = excluded.updated_at
     WHERE datetime(excluded.updated_at) > datetime(notification_settings.updated_at)`
  ).bind(targetUserId, sourceUserId).run().catch(() => undefined);
  await db.prepare(
    `UPDATE users SET time_zone = COALESCE((SELECT time_zone FROM users WHERE id = ?), time_zone)
     WHERE id = ?`
  ).bind(sourceUserId, targetUserId).run().catch(() => undefined);
  await db.prepare(
    `DELETE FROM notification_log
     WHERE user_id = ?
       AND dedupe_key IN (SELECT dedupe_key FROM notification_log WHERE user_id = ?)`
  ).bind(sourceUserId, targetUserId).run().catch(() => undefined);
  await db.prepare("UPDATE notification_log SET user_id = ? WHERE user_id = ?")
    .bind(targetUserId, sourceUserId).run().catch(() => undefined);
  // The guest's Activity stream comes along; a once-per-person entry the
  // account already has stays single.
  await db.prepare(
    `DELETE FROM activity
     WHERE user_id = ? AND dedupe_key IS NOT NULL
       AND dedupe_key IN (SELECT dedupe_key FROM activity WHERE user_id = ? AND dedupe_key IS NOT NULL)`
  ).bind(sourceUserId, targetUserId).run().catch(() => undefined);
  await db.prepare("UPDATE activity SET user_id = ? WHERE user_id = ?")
    .bind(targetUserId, sourceUserId).run().catch(() => undefined);
  await db.prepare(
    `UPDATE users SET today_seen_at = (
       SELECT MAX(value) FROM (
         SELECT today_seen_at AS value FROM users WHERE id IN (?, ?) AND today_seen_at IS NOT NULL
       )
     )
     WHERE id = ?`
  ).bind(sourceUserId, targetUserId, targetUserId).run().catch(() => undefined);

  await db.prepare(
    `DELETE FROM notification_candidates
     WHERE user_id = ?
       AND EXISTS (
         SELECT 1 FROM notification_candidates target
         WHERE target.user_id = ?
           AND target.job_id = notification_candidates.job_id
           AND target.channel = notification_candidates.channel
       )`
  ).bind(sourceUserId, targetUserId).run().catch(() => undefined);
  await db.prepare(
    "UPDATE notification_candidates SET user_id = ? WHERE user_id = ?"
  ).bind(targetUserId, sourceUserId).run().catch(() => undefined);

  await mergeApplicationConflicts(db, sourceUserId, targetUserId);

  await mergePushSubscriptions(db, sourceUserId, targetUserId);

  await db.batch([
    db.prepare("UPDATE applications SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE events SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE tailored_resume_artifacts SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE tailoring_artifact_selections SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE tailoring_quality_events SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE tailor_usage SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE tailorings SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE content_reports SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE feedback_submissions SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
    db.prepare("UPDATE product_events SET user_id = ? WHERE user_id = ?").bind(targetUserId, sourceUserId),
  ]);

  await mergeSingletonProfile(db, sourceUserId, targetUserId, sourceLabel);
  await mergeGuestPlan(db, sourceUserId, targetUserId);

  await db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").bind(sourceUserId).run();
  await db.prepare("DELETE FROM auth_identities WHERE user_id = ?").bind(sourceUserId).run();
  await db.prepare("DELETE FROM api_tokens WHERE user_id = ?").bind(sourceUserId).run();
  await db.prepare("DELETE FROM users WHERE id = ?").bind(sourceUserId).run();
}

export async function deleteUserAccountData(
  db: D1Database,
  userId: string,
  resumeBucket?: R2Bucket,
) {
  // R2 is not covered by D1 foreign-key cascades. Delete private objects first;
  // if storage is unavailable, leave the account and metadata intact so the
  // deletion can be retried without orphaning files.
  await deleteUserArtifactObjects({ db, bucket: resumeBucket, userId });
  // Auto-apply's resume copy and each send's pictures.
  if (resumeBucket) await deleteApplyFiles(resumeBucket, userId);
  await db.batch([
    db.prepare("DELETE FROM auth_sessions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM email_login_tokens WHERE lower(email) IN (SELECT lower(email) FROM auth_identities WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM auth_identities WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM api_tokens WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM tailorings WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_preferences WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_profiles WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM application_events WHERE application_id IN (SELECT id FROM applications WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM inbound_emails WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM email_inboxes WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM dismissed_jobs WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM viewed_jobs WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM applications WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM outreach_messages WHERE thread_id IN (SELECT id FROM outreach_threads WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM outreach_threads WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM application_answers WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_blocked_companies WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM company_follows WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM event_reminders WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_notification_settings WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM notification_candidates WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM content_reports WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM feedback_submissions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);

  await db.prepare("DELETE FROM tailor_usage WHERE user_id = ?").bind(userId).run().catch(() => undefined);
  await db.prepare("DELETE FROM user_plans WHERE user_id = ?").bind(userId).run().catch(() => undefined);
  await db.prepare("DELETE FROM usage_ledger WHERE user_id = ?").bind(userId).run().catch(() => undefined);
  await db.prepare("DELETE FROM apply_sends WHERE user_id = ?").bind(userId).run().catch(() => undefined);
  await db.prepare("DELETE FROM feature_grants WHERE user_id = ?").bind(userId).run().catch(() => undefined);
}

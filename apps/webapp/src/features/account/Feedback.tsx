import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { PaperPlaneTilt } from "@phosphor-icons/react";
import { useSubmitFeedback } from "@pinkslip/data";
import { toast } from "../../kit";
import { Button, Select, SettingsGroup, SettingsPage, SettingsRow, TextField } from "../../ui";
import styles from "./Feedback.module.css";

type FeedbackType = "feature_request" | "general_feedback";

const types = [
  { value: "feature_request", label: "Idea" },
  { value: "general_feedback", label: "Problem or other feedback" },
] as const;

/** "Help and feedback": an idea or a problem, sent to the admin inbox. A
 * successful send goes back to You; a failure keeps the draft. */
export function Feedback() {
  const navigate = useNavigate();
  const submit = useSubmitFeedback();
  const [type, setType] = useState<FeedbackType>("feature_request");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);

  return <SettingsPage title="Help and feedback">
    <form noValidate onSubmit={(event) => {
      event.preventDefault();
      if (title.trim().length < 2) {
        setError("Add a short subject.");
        return;
      }
      submit.mutate({ type, title: title.trim(), details: details.trim() }, {
        onSuccess: (result) => {
          toast.success(result.duplicate ? "That one's already in the queue. Thanks!" : "Feedback sent. Thank you!");
          void navigate({ to: "/you" });
        },
        onError: () => toast.error("Couldn't send your feedback. Try again."),
      });
    }}>
      <div className={styles.form}>
        <SettingsGroup>
          <SettingsRow label="Type">
            <Select label="Type" options={types} value={type} onChange={setType} />
          </SettingsRow>
          <SettingsRow label="Subject" layout="stack" error={error}>
            <TextField aria-label="Subject" look="compact" value={title} maxLength={160} invalid={Boolean(error)}
              placeholder={type === "feature_request" ? "What should Pinkslip do?" : "What happened?"}
              onChange={(value) => { setTitle(value); setError(null); }} />
          </SettingsRow>
          <SettingsRow label="Details" detail="Optional" layout="stack">
            <TextField aria-label="Details" look="compact" multiline value={details} maxLength={2000} onChange={setDetails} />
          </SettingsRow>
        </SettingsGroup>
        <div className={styles.actions}>
          <Button type="submit" variant="primary" size="small" icon={PaperPlaneTilt} disabled={submit.isPending}>Send feedback</Button>
        </div>
      </div>
    </form>
  </SettingsPage>;
}

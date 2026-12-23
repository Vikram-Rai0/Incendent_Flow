// app/incidents/new/page.tsx
// Form to create a new incident
// Route: /incidents/new

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { incidentsApi } from "@/lib/api";
import { PANEL, SEVERITY, SEVERITY_ORDER } from "@/components/ui/kit";

const SEVERITY_HELP: Record<string, string> = {
  SEV1: "Complete outage",
  SEV2: "Significant impact",
  SEV3: "Partial impact",
  SEV4: "Minimal impact",
};

export default function NewIncidentPage() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("SEV2");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const result = await incidentsApi.create(title, description, severity);
      // After creating, go straight to the incident room
      router.push(`/incidents/${result.incident.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create incident");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl lg:mx-0">
      <button
        type="button"
        onClick={() => router.back()}
        className="mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back
      </button>
      <h1 className="text-[1.5rem] font-semibold leading-tight text-foreground sm:text-[1.75rem]">Declare an incident</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        This opens a shared room. You become the first responder and can add teammates by email.
      </p>

      <form onSubmit={handleSubmit} className={`${PANEL} mt-6 space-y-5 p-5 sm:p-6`}>
        {error && (
          <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-foreground">
            Title
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. API latency spike on checkout service"
            required
            className="field"
          />
        </div>

        <div>
          <label htmlFor="description" className="mb-1.5 block text-sm font-medium text-foreground">
            What is happening?
          </label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Affected systems, customer impact, what you have seen so far"
            required
            rows={4}
            className="field resize-none"
          />
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-foreground">Severity</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {SEVERITY_ORDER.map((value) => {
              const s = SEVERITY[value];
              const selected = severity === value;
              return (
                <label
                  key={value}
                  className={`${s.spine} flex cursor-pointer items-center gap-3 rounded-md border p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring ${
                    selected ? "border-primary bg-primary/10" : "border-border bg-surface hover:bg-elevated"
                  }`}
                >
                  <input
                    type="radio"
                    name="severity"
                    value={value}
                    checked={selected}
                    onChange={(e) => setSeverity(e.target.value)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                      selected ? "border-primary" : "border-input"
                    }`}
                  >
                    {selected && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-foreground">
                      {s.label} <span className="font-normal text-muted-foreground">{s.name}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">{SEVERITY_HELP[value]}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => router.back()} className="btn btn-ghost w-full sm:w-auto">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn btn-primary w-full sm:w-auto">
            <Plus className="h-4 w-4" aria-hidden />
            {loading ? "Declaring incident..." : "Declare incident"}
          </button>
        </div>
      </form>
    </div>
  );
}

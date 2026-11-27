"use client";

import { useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import type { Funnel, FunnelDefinition, FunnelStep, FunnelStepType } from "@/lib/funnels-api";

const inputClass = "min-w-0 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground";
const emptyStep: FunnelStep = { type: "page_view", value: "" };

export default function FunnelEditor({
  initial,
  saving,
  onSubmit,
  onCancel,
}: {
  initial: Funnel | null;
  saving: boolean;
  onSubmit: (definition: FunnelDefinition) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [steps, setSteps] = useState<FunnelStep[]>(initial?.steps ?? [emptyStep, emptyStep]);

  function updateStep(index: number, step: FunnelStep) {
    setSteps((previous) => previous.map((value, position) => position === index ? step : value));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({
      name: name.trim(),
      steps: steps.map((step) => ({ ...step, value: step.value.trim() })),
    });
  }

  return (
    <Card as="section" aria-label={initial ? "Edit funnel" : "New funnel"}>
      <form onSubmit={submit} className="space-y-4">
        <label className="grid max-w-xl gap-1.5 text-sm font-medium">
          Funnel name
          <input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
        </label>
        <ol className="space-y-3">
          {steps.map((step, index) => {
            const title = `Step ${index + 1}`;
            const isPageView = step.type === "page_view";
            return (
              <li key={index} className="grid items-end gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_auto]">
                <label className="grid gap-1.5 text-sm font-medium">
                  {title}
                  <select
                    value={step.type}
                    onChange={(event) => updateStep(index, { type: event.target.value as FunnelStepType, value: "" })}
                    className={inputClass}
                  >
                    <option value="page_view">Page view</option>
                    <option value="custom_event">Custom event</option>
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  {isPageView ? "Exact page path" : "Event name"}
                  <input
                    value={step.value}
                    onChange={(event) => updateStep(index, { ...step, value: event.target.value })}
                    required maxLength={isPageView ? 1024 : 64}
                    aria-label={`${title} ${isPageView ? "page path" : "event name"}`}
                    placeholder={isPageView ? "/pricing" : "signup_completed"}
                    className={inputClass}
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  fullWidth={false}
                  disabled={steps.length <= 2 || saving}
                  aria-label={`Remove ${title.toLowerCase()}`}
                  onClick={() => setSteps((previous) => previous.filter((_, position) => position !== index))}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            fullWidth={false}
            disabled={steps.length >= 5 || saving}
            onClick={() => setSteps((previous) => [...previous, emptyStep])}
          >
            Add step
          </Button>
          <Button fullWidth={false} loading={saving}>Save funnel</Button>
          <Button type="button" variant="ghost" fullWidth={false} disabled={saving} onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

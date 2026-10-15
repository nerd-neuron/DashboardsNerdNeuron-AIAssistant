"use client";

import { ChatPersona } from "@momentumworld/ui-react";

import { useAssistant } from "../context";
import { PersonaMedia } from "./persona-media";
import { WorkLine } from "./work-line";

/**
 * The top of the assistant: its portrait with its name on a chip, and one quiet line under it.
 * No close, no new chat — the assistant is always here, and it has one conversation. The page may put one
 * control of its own beside the name (`config.nameAction`: the person's account). While she has work running in the
 * background, the line under her name says what and how long is left (`WorkLine`).
 */
export function AssistantHeader({ size = "default" }: { size?: "sm" | "default" | "lg" }) {
  const { config, busy, openTasks } = useAssistant();
  const action = typeof config.nameAction === "function" ? config.nameAction() : config.nameAction;
  const label = config.persona?.name ?? "Ada";
  const name = action ? (
    <span className="inline-flex items-center gap-1" data-slot="assistant-name">
      {label}
      <span className="pointer-events-auto inline-flex" data-slot="assistant-name-action">
        {action}
      </span>
    </span>
  ) : (
    label
  );
  return (
    <header className="relative flex shrink-0 flex-col items-center px-4 pt-4 pb-2" data-slot="assistant-header">
      <ChatPersona
        busy={busy}
        media={<PersonaMedia busy={busy} persona={config.persona} />}
        name={name}
        size={size}
        status={busy ? "Working on it…" : config.persona?.tagline}
      />
      <WorkLine onOpen={openTasks} />
    </header>
  );
}

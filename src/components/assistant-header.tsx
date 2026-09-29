"use client";

import { ChatPersona } from "@momentumworld/ui-react";

import { useAssistant } from "../context";
import { PersonaMedia } from "./persona-media";

/**
 * The top of the assistant: its portrait with its name on a chip, and one quiet line under it.
 * Nothing else — no close, no new chat, no menu. The assistant is always here, and it has one
 * conversation, so there is nothing to put in a toolbar.
 */
export function AssistantHeader({ size = "default" }: { size?: "sm" | "default" | "lg" }) {
  const { config, busy } = useAssistant();
  const name = config.persona?.name ?? "Ada";
  return (
    <header className="relative z-20 flex shrink-0 justify-center px-4 pt-4 pb-2" data-slot="assistant-header">
      <ChatPersona
        busy={busy}
        media={<PersonaMedia busy={busy} persona={config.persona} />}
        name={name}
        size={size}
        status={busy ? "Working on it…" : config.persona?.tagline}
      />
    </header>
  );
}

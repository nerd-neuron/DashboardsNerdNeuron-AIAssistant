"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { RegionCapture } from "./components/region-capture";
import { type AssistantController, useAssistantController } from "./state/use-assistant-controller";
import type { AssistantConfig } from "./types";

interface AssistantContextValue extends AssistantController {
  config: AssistantConfig;
  tasksOpen: boolean;
  openTasks: () => void;
  setTasksOpen: (open: boolean) => void;
}

const AssistantContext = createContext<AssistantContextValue | null>(null);

/**
 * The assistant for this page. Mount it once, around every part of the page that talks to
 * the assistant — its pane, the page's "Ask Ada" buttons, a mobile switch — so they share one
 * conversation, one composer draft and one Tasks list.
 */
export function AssistantProvider({ config, children }: { config: AssistantConfig; children: ReactNode }) {
  const controller = useAssistantController(config);
  const [tasksOpen, setTasksOpen] = useState(false);
  const value = useMemo<AssistantContextValue>(
    () => ({
      ...controller,
      config,
      tasksOpen,
      setTasksOpen,
      openTasks: () => {
        void controller.refreshTasks();
        setTasksOpen(true);
      },
    }),
    [controller, config, tasksOpen],
  );
  return (
    <AssistantContext.Provider value={value}>
      {children}
      {config.capture ? (
        <RegionCapture
          config={config.capture}
          onCapture={controller.addCapture}
          onThumbnail={(id, thumbnail) => controller.updateCapture(id, { thumbnail })}
        />
      ) : null}
    </AssistantContext.Provider>
  );
}

/**
 * The assistant, from anywhere inside `AssistantProvider`:
 *
 * - `compose(text)` puts words in the composer and focuses it — what a page's "Ask Ada" does;
 * - `send(text)` sends them at once;
 * - `openTasks()` opens the Tasks panel; `refreshTasks()` after the page changed focus.
 */
export function useAssistant(): AssistantContextValue {
  const value = useContext(AssistantContext);
  if (!value) throw new Error("useAssistant must be used inside <AssistantProvider>.");
  return value;
}

/** The same, or null outside a provider — for parts that render with or without one. */
export function useOptionalAssistant(): AssistantContextValue | null {
  return useContext(AssistantContext);
}

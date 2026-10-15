"use client";

import { Button, ChatInput, Tooltip, TooltipPopup, TooltipTrigger } from "@momentumworld/ui-react";
import { MicIcon, PaperclipIcon, SquareIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useAssistant } from "../context";
import { useDictation } from "../hooks/use-dictation";
import { CaptureChip } from "./capture-chip";
import { TasksPill } from "./tasks-pill";

/**
 * Where the person talks. Attach, an auto-growing text box, dictation where the browser has
 * it, and send — plus the Tasks pill above it. There is no "new chat" and there never will
 * be: every word goes to the one conversation, which keeps the whole context.
 */
export function Composer({ centered = false, tasks = true }: { centered?: boolean; tasks?: boolean }) {
  const assistant = useAssistant();
  const { config, draft, setDraft, busy, focusSignal, captures } = assistant;
  const [files, setFiles] = useState<File[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const before = useRef("");
  const dictation = useDictation((heard) => setDraft(`${before.current}${before.current ? " " : ""}${heard}`));

  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus();
  }, [focusSignal]);

  const submit = (text: string) => {
    if (busy) return;
    const outgoing = files;
    const pointedAt = captures;
    setDraft("");
    setFiles([]);
    assistant.clearCaptures();
    void assistant.send(text, { files: outgoing, ...(pointedAt.length ? { captures: pointedAt } : {}) });
  };

  const name = config.persona?.name ?? "Ada";
  const attachments = config.attachments !== false;
  const canDictate = config.dictation !== false && dictation.supported;

  return (
    <div
      className={centered ? "relative mx-auto w-full max-w-[42rem] px-4 pb-4 sm:px-6" : "relative px-3 pb-3"}
      data-busy={busy ? "" : undefined}
      data-slot="assistant-composer"
    >
      {tasks ? (
        <div className="mb-2 flex justify-center">
          <TasksPill />
        </div>
      ) : null}
      <ChatInput
        className="bg-transparent p-0"
        endAdornment={
          canDictate ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={dictation.listening ? "Stop dictation" : "Dictate"}
                    aria-pressed={dictation.listening}
                    onClick={() => {
                      if (dictation.listening) {
                        dictation.stop();
                      } else {
                        before.current = draft;
                        dictation.start();
                      }
                    }}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                {dictation.listening ? <SquareIcon /> : <MicIcon />}
              </TooltipTrigger>
              <TooltipPopup>{dictation.listening ? "Stop" : "Dictate"}</TooltipPopup>
            </Tooltip>
          ) : null
        }
        header={
          files.length || captures.length ? (
            <div className="flex flex-wrap gap-1.5" data-slot="assistant-composer-attachments">
              {captures.map((capture) => (
                <CaptureChip capture={capture} key={capture.id} onRemove={() => assistant.removeCapture(capture.id)} />
              ))}
              {files.map((file) => (
                <span
                  className="inline-flex max-w-56 items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-xs"
                  key={`${file.name}-${file.size}`}
                >
                  <span className="truncate">{file.name}</span>
                  <button
                    aria-label={`Remove ${file.name}`}
                    className="cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
                    onClick={() => setFiles(files.filter((item) => item !== file))}
                    type="button"
                  >
                    <XIcon aria-hidden className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null
        }
        inputRef={inputRef}
        onSubmit={submit}
        onValueChange={setDraft}
        placeholder={captures.length ? `Ask ${name} about what you selected…` : `Message ${name}…`}
        startAdornment={
          attachments ? (
            <>
              <input
                aria-hidden
                className="hidden"
                multiple
                onChange={(event) => {
                  setFiles([...files, ...Array.from(event.target.files ?? [])]);
                  event.target.value = "";
                }}
                ref={fileRef}
                tabIndex={-1}
                type="file"
              />
              <Button
                aria-label="Attach a file"
                onClick={() => fileRef.current?.click()}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <PaperclipIcon />
              </Button>
            </>
          ) : null
        }
        value={draft}
      />
    </div>
  );
}

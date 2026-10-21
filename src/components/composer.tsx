"use client";

import { Button, ChatInput, Tooltip, TooltipPopup, TooltipTrigger } from "@momentumworld/ui-react";
import { MicIcon, PaperclipIcon, SquareIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useAssistant } from "../context";
import { useDictation } from "../hooks/use-dictation";
import { useLiveDictation } from "../hooks/use-live-dictation";
import { useLingering } from "../hooks/use-lingering";
import { setFlight } from "../flight";
import { Collapse } from "./collapse";
import { LiveCaption } from "./live-caption";
import { VoiceBar } from "./voice-bar";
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
  // What the person has said so far in this dictation, apart from what was already in the box: the caption draws it
  // word by word over the text box.
  const [heard, setHeard] = useState("");
  // Set when the message is sent mid-dictation: the words still in flight from the recognizer must not land in the
  // box after it was cleared.
  const muted = useRef(false);
  const put = (said: string) => {
    if (muted.current) return;
    setHeard(said);
    setDraft(`${before.current}${before.current && said ? " " : ""}${said}`);
  };
  const browser = useDictation(put);
  // Live dictation (the words typed as they are spoken, until the person stops) where the backend offers it;
  // the browser's own recognition is the fallback when it does not.
  const live = useLiveDictation(assistant.api, put);
  const [liveFailed, setLiveFailed] = useState(false);
  const useLive = live.supported && !liveFailed;
  const dictation = useLive
    ? { supported: true, listening: live.state !== "idle", stop: live.stop, start: () => void live.start() }
    : browser;
  const voiceOn = useLive && live.state !== "idle";
  // The bar and the caption outlive the state by one exit animation, so stopping eases out instead of vanishing.
  const voiceShown = useLingering(voiceOn, 300);
  useEffect(() => {
    if (live.error && live.error !== "Allow the microphone to dictate.") {
      setLiveFailed(true);
      if (browser.supported) browser.start();
    }
  }, [live.error, browser]);

  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus();
  }, [focusSignal]);

  const submit = (text: string) => {
    if (busy) return;
    // Where the words are now, for the list to fly the new bubble in from (see flight.ts).
    const field = inputRef.current;
    if (field) {
      const box = field.getBoundingClientRect();
      const rows = field.closest("[data-slot='assistant-pane']")?.querySelectorAll<HTMLElement>("[data-row-key]");
      const anchor = rows && rows.length ? rows[rows.length - 1] : null;
      setFlight({
        text: text.trim(),
        from: { left: box.left, right: box.right, bottom: box.bottom, width: box.width, height: box.height },
        anchor,
        anchorBottom: anchor ? anchor.getBoundingClientRect().bottom : 0,
      });
    }
    if (live.state !== "idle" || browser.listening) {
      muted.current = true;
      setHeard("");
      before.current = "";
      (useLive ? live.stop : browser.stop)();
    }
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
      data-voice={voiceOn ? "on" : voiceShown ? "leaving" : undefined}
    >
      {tasks ? (
        <div className="mb-2 flex justify-center">
          <TasksPill />
        </div>
      ) : null}
      {useLive ? (
        <Collapse open={voiceOn}>
          <VoiceBar levelRef={live.levelRef} seconds={live.seconds} state={live.state} />
        </Collapse>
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
                    className="ada-mic"
                    data-listening={dictation.listening ? "" : undefined}
                    disabled={useLive && live.state === "finishing"}
                    onClick={() => {
                      if (dictation.listening) {
                        dictation.stop();
                      } else {
                        muted.current = false;
                        before.current = draft;
                        setHeard("");
                        dictation.start();
                      }
                    }}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                {/* One button, one place: the mic and the stop square cross-fade where they stand. */}
                <span className="relative size-4">
                  <MicIcon aria-hidden className="ada-swap absolute inset-0 size-4" data-on={dictation.listening ? undefined : ""} />
                  <SquareIcon
                    aria-hidden
                    className="ada-swap absolute inset-0 size-4 fill-current text-red-500"
                    data-on={dictation.listening ? "" : undefined}
                  />
                </span>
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
      {voiceShown ? <LiveCaption heard={heard} lead={before.current} leaving={!voiceOn} textarea={inputRef} /> : null}
      {live.error && live.error === "Allow the microphone to dictate." ? (
        <p className="mt-1.5 px-1 text-destructive text-xs" role="alert">
          {live.error}
        </p>
      ) : null}
    </div>
  );
}

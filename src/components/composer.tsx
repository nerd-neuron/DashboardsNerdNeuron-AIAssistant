"use client";

import { Button, ChatInput, cn } from "@nerdneuron/ui-react";
import { PaperclipIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useAssistant } from "../context";
import { useLingering } from "../hooks/use-lingering";
import { useVoiceInput } from "../hooks/use-voice-input";
import { setFlight } from "../flight";
import { LiveCaption } from "./live-caption";
import { VoiceBar } from "./voice-bar";
import { VoiceButton } from "./voice-button";
import { CaptureChip } from "./capture-chip";
import { TasksPill } from "./tasks-pill";

/** Round, quiet tool buttons beside the field — the kit's ChatComposer look. */
const TOOL_BUTTON = "rounded-full text-muted-foreground before:rounded-full hover:bg-panel hover:text-foreground";

/** How long the voice bar and caption stay drawn after dictation stops: one soft fade (see motion.tsx). */
export const VOICE_EXIT_MS = 220;

/**
 * Where the person talks. Attach, an auto-growing text box, dictation where the browser has
 * it, and send — plus the Tasks pill above it. There is no "new chat" and there never will
 * be: every word goes to the one conversation, which keeps the whole context.
 */
export function Composer({
  centered = false,
  tasks = true,
  sendBlockedReason = null,
}: {
  centered?: boolean;
  tasks?: boolean;
  /**
   * While set, the person may type but nothing is sent: Send (or Enter) leaves the draft where it is and shows this
   * reason in a small note above the Send button, until the host clears it — then the same Send goes through.
   */
  sendBlockedReason?: string | null;
}) {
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
  // The draft as of the latest render, and as the dictation itself last wrote it: a result that lands after Stop
  // (the recognizer's final text) must not overwrite what the person has typed since — it is appended instead.
  const draftNow = useRef(draft);
  draftNow.current = draft;
  const written = useRef<string | null>(null);
  const said = useRef("");
  const put = (heardNow: string) => {
    if (muted.current) return;
    const previous = said.current;
    said.current = heardNow;
    setHeard(heardNow);
    const joined = `${before.current}${before.current && heardNow ? " " : ""}${heardNow}`;
    let next = joined;
    if (written.current !== null && draftNow.current !== written.current) {
      const added = heardNow.startsWith(previous) ? heardNow.slice(previous.length) : ` ${heardNow}`;
      next = `${draftNow.current}${added}`;
    }
    written.current = next;
    draftNow.current = next;
    setDraft(next);
  };
  // Live dictation (the words typed as they are spoken, until the person stops) where the backend offers it; the
  // browser's own recognition is the fallback when it does not. The same dictation every field in a card uses.
  const dictation = useVoiceInput(put);
  const useLive = dictation.live;
  const voiceOn = useLive && dictation.state !== "idle";
  // The bar and the caption outlive the state by one exit animation, so stopping eases out instead of vanishing.
  const voiceShown = useLingering(voiceOn, VOICE_EXIT_MS);

  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus();
  }, [focusSignal]);

  // The note saying why Send did nothing: shown on a blocked press, gone the moment the block is lifted.
  const [blockedNote, setBlockedNote] = useState(false);
  useEffect(() => {
    if (!sendBlockedReason) setBlockedNote(false);
  }, [sendBlockedReason]);

  const submit = (text: string) => {
    if (sendBlockedReason) {
      setBlockedNote(true);
      return;
    }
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
    if (dictation.listening) {
      muted.current = true;
      setHeard("");
      before.current = "";
      dictation.stop();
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
      data-send-blocked={sendBlockedReason ? "" : undefined}
      data-slot="assistant-composer"
      data-voice={voiceOn ? "on" : voiceShown ? "leaving" : undefined}
    >
      {tasks ? (
        <div className="mb-2 flex justify-center">
          <TasksPill />
        </div>
      ) : null}
      {/* The bar floats just above the text box instead of pushing it: opening and closing it moves nothing, so the
          text the person already has never shifts when dictation starts or stops. A zero-height anchor in the flow. */}
      <div className="relative h-0" data-slot="assistant-voice-anchor">
        {useLive && voiceShown ? (
          <div
            className="absolute inset-x-0 bottom-0 mb-1.5 rounded-xl bg-background"
            data-ada-voice-bar={voiceOn ? "open" : "closed"}
          >
            <VoiceBar levelRef={dictation.levelRef} seconds={dictation.seconds} state={dictation.state} />
          </div>
        ) : null}
      </div>
      {/* Above the Send button, without moving the text box: a zero-height anchor, like the voice bar's. */}
      <div className="relative h-0" data-slot="assistant-send-blocked-anchor">
        {sendBlockedReason && blockedNote ? (
          <p
            className="absolute right-0 bottom-0 mb-1.5 max-w-[16rem] rounded-lg border border-border bg-popover px-2.5 py-1 text-right text-muted-foreground text-xs shadow-sm"
            data-ada-enter="quiet"
            data-slot="assistant-send-blocked"
            role="status"
          >
            {sendBlockedReason}
          </p>
        ) : null}
      </div>
      <ChatInput
        className={cn("bg-transparent p-0", sendBlockedReason && "[&_button[type=submit]]:opacity-50")}
        endAdornment={
          canDictate ? (
            <VoiceButton
              className={TOOL_BUTTON}
              listening={dictation.listening}
              onClick={() => {
                if (dictation.listening) {
                  dictation.stop();
                } else {
                  muted.current = false;
                  before.current = draft;
                  said.current = "";
                  written.current = draft;
                  setHeard("");
                  dictation.start();
                }
              }}
            />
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
                  className="inline-flex max-w-56 items-center gap-1.5 rounded-full bg-panel py-1 pr-1.5 pl-2.5 text-[12.5px]"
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
                className={TOOL_BUTTON}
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
      {!dictation.listening && dictation.problem ? (
        <p className="mt-1.5 px-1 text-destructive text-xs" data-slot="assistant-voice-problem" role="alert">
          {dictation.problem}
        </p>
      ) : null}
    </div>
  );
}

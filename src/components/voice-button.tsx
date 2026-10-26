"use client";

import { Button, Tooltip, TooltipPopup, TooltipTrigger } from "@momentumworld/ui-react";
import { MicIcon, SquareIcon } from "lucide-react";

/**
 * The microphone, everywhere the person can type — the composer and every field in a card. One button, one place: the
 * mic and the stop square cross-fade where they stand, so stopping never moves anything.
 */
export function VoiceButton({
  listening,
  onClick,
  disabled,
  label = "Dictate",
  className,
}: {
  listening: boolean;
  onClick: () => void;
  disabled?: boolean;
  /** The press's name while it is off ("Dictate", "Dictate your answer"); on, it is always "Stop dictation". */
  label?: string;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={listening ? "Stop dictation" : label}
            aria-pressed={listening}
            className={className ? `ada-mic ${className}` : "ada-mic"}
            data-listening={listening ? "" : undefined}
            data-slot="assistant-mic"
            disabled={disabled}
            // A press on the mic keeps the field's caret where it is: that is where the words go.
            onMouseDown={(event) => event.preventDefault()}
            onClick={onClick}
            size="icon-sm"
            type="button"
            variant="ghost"
          />
        }
      >
        {/* The kit's Button gives every descendant svg `-mx-0.5` (to pull an inline icon toward its label), which on
            these absolutely placed icons slid them 2px left of centre — `mx-0!` takes it back. */}
        <span className="relative block size-4 shrink-0" data-slot="assistant-mic-glyphs">
          <MicIcon aria-hidden className="ada-swap absolute inset-0 mx-0! size-4" data-on={listening ? undefined : ""} />
          <SquareIcon
            aria-hidden
            className="ada-swap absolute inset-0 mx-0! size-4 fill-current text-red-500"
            data-on={listening ? "" : undefined}
          />
        </span>
      </TooltipTrigger>
      <TooltipPopup>{listening ? "Stop" : "Dictate"}</TooltipPopup>
    </Tooltip>
  );
}

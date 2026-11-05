# @nerdneuron/assistant-react

The Country Club **assistant**: one continuous conversation per person, always open beside
the page. It knows the person's plan, keeps their tasks and Ada's, asks with options instead
of open questions, waits for a yes before anything leaves, and moves between events only
when the person agrees.

It is the front end of an Agent Mode agent in **assistant mode** (`Agent.mode = "assistant"`
in the backend). The backend owns the rules; this library draws them.

## Assistant, not agent

`@nerdneuron/agent-react` is the chat widget other dashboards use: many conversations, a
list, sharing, mentions. This library is the other design, on the same backend core (the wiki,
the plan, the tools):

- **One conversation, never a new one.** No list, no "new chat", no sharing, no mentions.
  Everything said goes to the same thread, which keeps the whole context (the backend folds
  old history into a rolling summary).
- **Never closed.** The pane has no close, hide or minimise control. The host places it; on a
  phone the host switches between the page and the assistant with `AssistantMobileSwitch`.
- **Person first, events inside.** The page says which event is on screen
  (`page_context.focus`); the assistant works on that one, and asks with a card before it
  moves to another.

## Install

```bash
pnpm add @nerdneuron/assistant-react @nerdneuron/ui-react
```

The classes ship inside the built JavaScript, so point Tailwind at it next to the kit's:

```css
@import "tailwindcss";
@import "@nerdneuron/ui-react/styles.css";
@source "../node_modules/@nerdneuron/ui-react/dist";
@source "../node_modules/@nerdneuron/assistant-react/dist";
```

Any file that imports the library needs `"use client"`.

## Use

```tsx
"use client";

import { AssistantPane, AssistantProvider, useAssistant } from "@nerdneuron/assistant-react";

const config = {
  clientId: process.env.NEXT_PUBLIC_AGENT_CLIENT_ID_ADA!,
  apiBaseUrl: "https://api.country.club",
  getAccessToken: () => readToken(),
  // Read on every message: where the person is. `focus` is the event on screen.
  getPageContext: () => ({ page: "Brief", focus: { type: "event", id: eventId, title } }),
  getFocusEventId: () => eventId,
  instructions: "How this page works…", // the page's guide, below the platform's rules
  persona: { name: "Ada", tagline: "Your event assistant", videoUrl: "/ada.mp4", posterUrl: "/ada.jpg" },
  opening: () => ({ message: "Hi, I'm Ada…", replies: [{ label: "Yes, that's me", message: "Yes, that's me." }] }),
  onFocusSwitch: async ({ id }) => router.push(`/events/${id}`), // resolve once the page is there
  onNavigate: (href) => router.push(href), // a link card or a navigate reply opening a page of this app
  onDataChanged: () => refetch(), // a write ran, or the plan or tasks changed
  describeTool: (name) => labels[name],
};

export function Shell({ children }) {
  return (
    <AssistantProvider config={config}>
      <main>{children}</main>
      <aside className="w-96">
        <AssistantPane />
      </aside>
    </AssistantProvider>
  );
}

// Anywhere inside the provider — a page's "Ask Ada" button:
function AskAda({ text }: { text: string }) {
  const { compose } = useAssistant();
  return <button onClick={() => compose(text)}>Ask Ada</button>;
}
```

`variant="stage"` draws the same pane full screen, the conversation centred and the portrait
larger: how a first visit opens. It is the same element, so moving from the stage to the dock
reloads nothing.

`replace` draws something of the host's in place of the conversation and the composer, under the
same portrait — a scripted opening that asks its first questions itself, at the speed of reading,
rather than waiting on the model. When it has written what was said into the conversation, call
`reload()` (from `useAssistant()`): a whole read is drawn as history, with no entrance and no
scroll through it.

## What it draws

| From the backend | Drawn as |
|---|---|
| assistant text | a bubble, markdown |
| tool calls | one pill on the time line ("3 tools"); pressed, the list above the message, repeats grouped (`describeTool` names them) |
| `questions` (`ask_user_question`, or on an assistant line) | options: single choice, multi-select, `+ Add` for the person's own words, Continue; two or more questions side by side; an option with a description is a row with a radio or check mark, the recommended one marked. `input: "text_area"` + `text_area: { examples[2–6], min_rows: 2, max_rows: 3, rotate_ms: 2500, max_chars: 600, submit_label, skip_label \| null, required }` is a multi-line field (2 rows, grows to 3, then scrolls) with the examples rotating inside it as an animated placeholder — the current one blurs and settles down, the next comes from above; Enter is a new line, Cmd/Ctrl+Enter sends; the answer is `{ selected: [], other: <text> }` (a skip is `{ selected: [skip_label] }`). Without the `text_area` payload, or in a library that predates the kind, it is the plain typed question. `input: "linkedin"` is a field with a fixed `linkedin.com/in/` in front: whatever is typed or pasted (a full link, a country subdomain, `?trk=…`, `@jane`) is kept as the handle (`linkedinHandle`), a company page is refused with a hint, and the answer is `{ selected: [], other: <handle> }`. `skip_label` on a question (a card of one) is a quiet button beside Continue that answers `{ selected: [skip_label] }` |
| `progress` (on each step of a scripted setup: `step`, `steps`, `title`, `labels`, `question`, `questions`, `percent`) | a slim header ABOVE the message's words — "Step 3 of 7 · Products", "Question 2 of 4" (none when the section has one), and one segment per section (done in ink, current in the brand's gold, the rest a line), or one bar filled to `percent` when `steps` is 0 — and a one-line copy pinned at the top of the conversation while her newest message carries one and its own header is out of view. Never handed to `renderBlock` |
| `profile` (`show_profile`) | "What we know": the person, their organization, where they were before |
| `facts` (`show_facts`) | labelled rows — a prediction, a brief, criteria — with chips and logos, the last row set apart |
| `offer` (`show_offer`) | an invitation: who hosts, the dinner on a band, what it includes, what it costs |
| `earnings` (`show_earnings`) | an amount, the same across choices (the chosen one marked), how it adds up; a plan has no amount, so its label heads the comparison, and `points` say what it rests on |
| `people` (`show_people`) | a few people as name, title and company, with counts |
| `hero` | the opening of a flow: the person's portrait beside a kicker, a headline and what it promises; the portrait above the words when the card is narrow |
| `sms` | a text message as their phone shows it: who it is from, the number, when, the thread |
| `link` | a tap through to a page: an icon, a title, one line, "Open →"; an app path through `onNavigate`, another site in a new tab; never a message |
| `upload` (`request_upload`) | a drop zone: what is enough, what is better, the assurances; the file goes as the person's message |
| `replies` on any card, or `offer_replies` | one primary reply and a few secondary ones where the person's message would appear; a tap sends it, `compose` opens the composer with it, `open` and `navigate` go to a page and spend nothing |
| pending approvals (write tools) | an approval card above the composer: Approve / Not now |
| `focus_switch` (`propose_event_switch`, `open_thread`) | "You're on A — this is about B." Open B / Stay on A |
| `result_notice` (a background task finished) | "Ready: … · <thread>" Look now / Later — never changes the subject |
| `table` | a short table (10 rows, then "+N more") |
| `document` | a file card with its download |
| `tasks` (`update_tasks`) | the turn's checklist |
| `tasks_changed`, `plan_changed` | a refresh of the Tasks pill and `onDataChanged` |
| a line from the schedule | a quiet note: "Ada picked up: …" |
| an event on the person's computer — `role: "user"`, `sender: { source: "system", reason: "event", tone: "done" \| "attention" }`, the label as `content` | a badge in the middle, neither Ada's side nor theirs: a check in green for `done` ("Password set", "LinkedIn connected"), an alert in amber for `attention` ("LinkedIn needs you"), its time beside it, `role="status"` named by its label. Never the person speaking: it spends no card's replies, answers no question, is never "No answer yet". Her answer after it is an ordinary line, timed from the event |

**How it moves** (`src/motion.tsx`, one stylesheet the pane renders itself — nothing needed from
the host's CSS, and all of it off under `prefers-reduced-motion`):

- **One bubble per message.** The person's message is drawn the moment they press Send and the
  server's copy — from the stream or the socket, whichever is first — takes its place under the
  same key (matched by `idempotency_key`, or by its text from a server that does not echo it), so
  nothing is drawn twice or redrawn.
- **New messages ease in**, the person's from the right and the assistant's from the left; history
  and "Earlier messages" never animate.
- **The answer on its way is one bubble that changes as she does**: thinking (an orb and a shimmer,
  with the seconds once there are two), using a tool (the tool said in words), then her words, a
  word at a time at a steady pace.
- **Under every bubble, its time** ("09:05"), "Sending…" until the server has it, and under an
  answer how long it took ("09:05 · 8.4 s") — never under half a second, which is a line written
  with its question rather than an answer. What she used is one pill on that line — "3 tools", a
  spinner while any runs — and pressing it lists them above the message, three identical searches
  as one row ("×3"). The question card and the switch card are not counted: the card is the act.
  A tool's result with nothing to draw takes no room in the list.
- **The portrait and the composer float over the conversation.** The thread fills the whole pane
  and scrolls under both, fading out to nothing as it passes under them (a mask on the scroller,
  whole again a little past the chrome) over a wash of the page colour — never a blur, which turned
  a dark bubble or the hero's dark band into a grey smear under the header — so a line fades away
  instead of meeting a hard edge. The pane measures both and sets `--ada-head` / `--ada-foot`, which the
  conversation pads itself by, so its first and newest lines always rest clear — and stays at its
  end when the pane itself gets shorter (a host's top bar arriving, a phone's keyboard opening). Needs
  `@nerdneuron/ui-react` 0.19.1+, whose composer starts at one line even when it mounts in a
  pane that is still opening.
- **The view stays glued to the bottom** while the person is there (opening there instantly, no
  chasing scroll), stays put once they scroll up, and offers **Latest** when something new arrives.
- The composer is never greyed out while she answers; Send waits for her turn to end.
- **A message the person has not noticed** (`newMessageCue`, named by the host): a "New message" pill
  while it is out of view, and once it is drawn a gold light runs twice around its frame — its last
  card, else its bubble — then rests as a soft glow that fades within a few seconds
  (`useMessageAttention`; transform and opacity only; a still ring under reduced motion). A message
  the host holds back (`holdMessage`) is lit when it is shown. Any touch of the pane clears both.
- **Every new message of hers** (`attentionOnNewMessages`, docked only): the same cue on each message
  she writes while the conversation is open — words or a card, pushed over the socket, a streamed
  answer, a held message once shown — one at a time, a newer one taking the light (from the host's
  cue too). Never history, the person's own words or a line from the system. Harness:
  `ENTRY=arrival-entry.tsx node e2e/build.mjs && node e2e/arrival-shots.mjs`.

The **Tasks pill** above the composer opens `AssistantTasksPanel`: "For you" (the person can tick
their own) and "Ada is doing" (running, scheduled, waiting, done), with filter tiles. A
**background task** (`mode: "background"`) shows its estimate counting down and its progress line
there and, while it runs, as the **work line** under the assistant's name (`WorkLine`); the lists
are re-read every half minute while one runs. A finished one is "Result ready" with **Look now**,
which marks it seen (`POST assistant/tasks/<id>/look/`), opens its thread (`onFocusSwitch`) and
sends the follow-up message.

**Voice.** Every place the person writes has the same microphone (`VoiceButton`, one dictation:
`useVoiceInput`): the composer, the text-area question, a typed word answer (`input: "text"` — a
city, a name), and the `+ Add` field of an option card. In a card the words go **into the field** at
the caret (`useFieldDictation`), never sent; the person edits and presses Continue. Phone, email,
code, zip, number, link and signature fields have no microphone. Live voice where the backend mints a
session (`POST agent-mode/transcribe/session/`), the browser's own recognition when it cannot; one
microphone open at a time across the pane. It listens until stopped — silence never ends it; a
track taken by another app (a Meet call) is asked for again and a dropped socket reopened, keeping
every word; it stops by itself only after `MAX_DICTATION_SECONDS` (5 minutes) or when that recovery
fails, and then says why under the field. `config.dictation: false` turns all of it off.

## Theming (one assistant, several brands)

Every colour that carries a brand reads a CSS variable the library owns, and each falls back to the kit token it
used before — so a host that sets nothing looks exactly as it always did.

| Variable | Used for | Default |
|---|---|---|
| `--assistant-accent` | badges, task progress, the new-message dot, a picked column, the SMS phone frame | `--primary` |
| `--assistant-accent-foreground` | text on the accent | `--primary-foreground` |
| `--assistant-bubble-user` / `-foreground` | the person's own bubble | the accent |
| `--assistant-link` | links in answers | the accent |
| `--assistant-attention` | the light around an unnoticed message; the signing line's light | `--brand` |
| `--assistant-highlight` | a picked column's label | `--brand` |
| `--assistant-focus` | the composer's and text cards' focus ring | `--ring` |
| `--assistant-thinking` | the bright band of the "thinking…" shimmer | `--foreground` |

Set them on `:root` (light and dark values under your own selectors) — the Tasks panel opens outside the pane, so
`:root` is the place for a whole-page brand. `@nerdneuron/assistant-react/theme` is React-free and safe in server
code: `assistantThemeCss(selector, theme)` writes the rule, `assistantThemeVariables(theme)` gives the map. For one
pane alone, pass `<AssistantPane theme={…} />`. Not themable on purpose: the thinking orb (greyscale ink on a canvas),
the recording red and the copied tick's green (signals, not brand); neutral surfaces follow the kit's tokens.

## Endpoints

All under `/agent-mode/`, with `?client_id=` and `Authorization: Bearer <token>`:

- `GET assistant/conversation/` — the one conversation (created on first use), paged.
- `POST assistant/resume/` — the status line after an absence (does nothing otherwise).
- `POST chat/stream/` — send (SSE), `POST approvals/<id>/resolve/stream/` — decide (SSE),
  `POST conversations/<id>/resume/stream/` — finish a turn a reload cut off (SSE).
- `GET assistant/tasks/?event=`, `POST assistant/tasks/<id>/complete/`, `GET assistant/plan/?event=`.
- `ws/agent-mode/conversations/<id>/` — turns the schedule ran arrive live.

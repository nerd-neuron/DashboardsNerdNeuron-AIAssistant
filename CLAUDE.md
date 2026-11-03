# @nerdneuron/assistant-react — working rules

The assistant the AI dashboard is built around. Read `README.md` first: this file is only the
rules that keep it what it is.

## What never changes

- **One conversation.** Never add a conversation list, a "new chat" button, sharing,
  public/private, participants or mentions. The backend refuses them for an assistant (409);
  a control that can only fail is a control that lies.
- **Never closed.** No close, hide, collapse or minimise control on the pane, on any screen
  size. The host decides where it sits; on phones the host switches with `AssistantMobileSwitch`.
- **The kit first.** Every piece is `@nerdneuron/ui-react` (the `Chat` primitives, the chat
  stage family, `Sheet`, `Table`, `Badge`, `Markdown`…). If the kit lacks something, add it to
  the kit — as `ChatInput`'s adornments were — rather than drawing a look-alike here.
- **Nothing leaves without a yes.** Approvals are drawn and decided here; never auto-approve.
- **Event focus is the backend's rule.** The switch card only asks; it moves the page through
  the host's `onFocusSwitch`, then sends the person's request again from the new event.

## Code

- One component or hook per file; blocks under `src/components/blocks/`. The wire client is
  `src/api/`, state is `src/state/` (a pure reducer, tested), components never `fetch`.
- `"use client"` on every file that imports the kit or React state.
- Tests: `pnpm test` (vitest + Testing Library, jsdom). Add one for every block and every
  reducer change. `pnpm typecheck && pnpm test && pnpm build` before a release.

## Releasing

Published as **`@nerdneuron/assistant-react`** from the `nerdneuron` npm org. This repository
is the nerd-neuron copy of `Momentumos/DashboardsCountryClub-AIAssistant`, which still publishes the
same package as `@momentumworld/assistant-react`. Releases from here go only to `@nerdneuron`.

Bump `version` in `package.json`, commit it, push to main: **Publish to npm**
(`.github/workflows/publish.yml`) runs on that push. It publishes through npm Trusted Publishing,
with no token anywhere: the package's trusted publisher on npmjs.com names org `nerd-neuron`, repo
`DashboardsNerdNeuron-AIAssistant`, workflow `publish.yml`, no environment. A push that leaves the
version alone — or names one already on npm — publishes nothing and stays green.

If that run ends in `ENEEDAUTH`, the trusted publisher is missing or wrong. Fall back to the manual
flow, the same as agent-react (its `CLAUDE.md`, "Publishing"): bump `version`, `pnpm build`,
`pnpm pack --out ./package.tgz`, then with an EMPTY userconfig (the Mac's `~/.npmrc` holds a dead
token) `npm login --auth-type=web` and `npm publish ./package.tgz --access public --auth-type=web`,
both under `script -q /dev/null`, in the background, handing the approval URLs to the owner.
Never create an npm token. Delete `package.tgz` after (it is gitignored).

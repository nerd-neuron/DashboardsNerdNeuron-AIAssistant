// @momentumworld/assistant-react — the Country Club assistant.
// One continuous conversation per person, always open beside the page.

export { AssistantApi, AssistantApiError } from "./api/client";
export { createSseParser } from "./api/sse";
export { ApprovalCard } from "./components/blocks/approval-card";
export { CardReplies } from "./components/blocks/card-replies";
export { AmountStrip, CardShell, CheckList, Chips, PersonLine } from "./components/blocks/card-shell";
export { EarningsCard } from "./components/blocks/earnings-card";
export { FactsCard } from "./components/blocks/facts-card";
export { FocusSwitchCard } from "./components/blocks/focus-switch-card";
export { OfferCard } from "./components/blocks/offer-card";
export { PeopleCard } from "./components/blocks/people-card";
export { ProfileCard } from "./components/blocks/profile-card";
export { UploadCard } from "./components/blocks/upload-card";
export { ResultNoticeCard } from "./components/blocks/result-notice-card";
export { WorkLine, remainingLabel, secondsLeft, useNow } from "./components/work-line";
export { answerText, QuestionCard } from "./components/blocks/question-card";
export { ChecklistResult, DocumentResult, TableResult } from "./components/blocks/result-blocks";
export { AssistantHeader } from "./components/assistant-header";
export { AssistantPane, type AssistantPaneProps } from "./components/assistant-pane";
export { Composer } from "./components/composer";
export { CaptureChip } from "./components/capture-chip";
export { RegionCapture } from "./components/region-capture";
export { captureLabel, readRegion, shareInside, textInside } from "./capture/read-region";
export { thumbnailOf } from "./capture/thumbnail";
export { MessageList } from "./components/message-list";
export { humanToolName, MessageView } from "./components/message-view";
export { AssistantMobileSwitch, type AssistantMobileSwitchProps } from "./components/mobile-switch";
export { AssistantOpeningView } from "./components/opening";
export { PersonaMedia } from "./components/persona-media";
export { AssistantTasksPanel } from "./components/tasks-panel";
export { TasksPill } from "./components/tasks-pill";
export { AssistantProvider, useAssistant, useOptionalAssistant } from "./context";
export { useDictation } from "./hooks/use-dictation";
export { isSystemLine, merge, messagesReducer, openQuestionMessage, unansweredIndex } from "./state/messages";
export { type AssistantController, useAssistantController } from "./state/use-assistant-controller";
export type * from "./types";

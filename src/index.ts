// @momentumworld/assistant-react — the Country Club assistant.
// One continuous conversation per person, always open beside the page.

export { AssistantApi, AssistantApiError } from "./api/client";
export { createSseParser } from "./api/sse";
export { ApprovalCard } from "./components/blocks/approval-card";
export { FocusSwitchCard } from "./components/blocks/focus-switch-card";
export { ResultNoticeCard } from "./components/blocks/result-notice-card";
export { WorkLine, remainingLabel, secondsLeft, useNow } from "./components/work-line";
export { answerText, QuestionCard } from "./components/blocks/question-card";
export { ChecklistResult, DocumentResult, TableResult } from "./components/blocks/result-blocks";
export { AssistantHeader } from "./components/assistant-header";
export { AssistantPane, type AssistantPaneProps } from "./components/assistant-pane";
export { Composer } from "./components/composer";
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

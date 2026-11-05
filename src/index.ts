// @nerdneuron/assistant-react — the Country Club assistant.
// One continuous conversation per person, always open beside the page.

export { AssistantApi, AssistantApiError } from "./api/client";
export { createSseParser } from "./api/sse";
export { ApprovalCard } from "./components/blocks/approval-card";
export { CardReplies } from "./components/blocks/card-replies";
export { AmountStrip, CardShell, CheckList, Chips, PersonLine } from "./components/blocks/card-shell";
export { EarningsCard } from "./components/blocks/earnings-card";
export { FactsCard } from "./components/blocks/facts-card";
export { FocusSwitchCard } from "./components/blocks/focus-switch-card";
export { HeroCard } from "./components/blocks/hero-card";
export { CuratorIntroCard, type CuratorIntroCardProps } from "./components/blocks/curator-intro-card";
export { LinkCard } from "./components/blocks/link-card";
export { WorkingCard } from "./components/blocks/working-card";
export { OfferCard } from "./components/blocks/offer-card";
export { PeopleCard } from "./components/blocks/people-card";
export { ProfileCard } from "./components/blocks/profile-card";
export { SmsCard } from "./components/blocks/sms-card";
export { UploadCard } from "./components/blocks/upload-card";
export { ResultNoticeCard } from "./components/blocks/result-notice-card";
export { WorkLine, remainingLabel, secondsLeft, useNow } from "./components/work-line";
export { TextAreaCard, type TextAreaCardProps } from "./components/blocks/text-area-card";
export { textAreaReady, textAreaSettings, type TextAreaSettings } from "./text-area";
export { answerText, QuestionCard } from "./components/blocks/question-card";
export { ProgressHeader, type ProgressHeaderProps } from "./components/blocks/progress-header";
export { currentProgress, progressBlockOf, progressState, progressWords, type ProgressState } from "./progress";
export {
  isLinkedinCompany,
  LINKEDIN_HANDLE_MAX,
  LINKEDIN_HANDLE_MIN,
  type LinkedinHandle,
  linkedinHandle,
  linkedinHandleReady,
} from "./linkedin";
export { ChecklistResult, DocumentResult, TableResult } from "./components/blocks/result-blocks";
export { AssistantHeader } from "./components/assistant-header";
export { AssistantPane, type AssistantPaneProps } from "./components/assistant-pane";
export {
  ASSISTANT_THEME_VARIABLES,
  type AssistantTheme,
  type AssistantThemeVariable,
  assistantThemeCss,
  assistantThemeVariables,
  THEME_CSS,
} from "./theme";
export { Composer } from "./components/composer";
export { CaptureChip } from "./components/capture-chip";
export { RegionCapture } from "./components/region-capture";
export { captureLabel, readRegion, shareInside, textInside } from "./capture/read-region";
export { thumbnailOf } from "./capture/thumbnail";
export { MessageList } from "./components/message-list";
export { type NewMessageCue } from "./components/new-message-cue";
export { humanToolName, MessageView } from "./components/message-view";
export { AssistantMobileSwitch, type AssistantMobileSwitchProps } from "./components/mobile-switch";
export { AssistantOpeningView } from "./components/opening";
export { PersonaMedia } from "./components/persona-media";
export { SystemEventBadge } from "./components/system-event";
export { AssistantTasksPanel } from "./components/tasks-panel";
export { TasksPill } from "./components/tasks-pill";
export { AssistantProvider, useAssistant, useOptionalAssistant } from "./context";
export { useDictation } from "./hooks/use-dictation";
export { type FieldDictation, useFieldDictation } from "./hooks/use-field-dictation";
export { type VoiceInput, useVoiceInput } from "./hooks/use-voice-input";
export { VoiceButton } from "./components/voice-button";
export { MAX_DICTATION_SECONDS, spliceHeard } from "./voice";
export { isSystemEvent, isSystemLine, merge, messagesReducer, openQuestionMessage, unansweredIndex } from "./state/messages";
export { type AssistantController, useAssistantController } from "./state/use-assistant-controller";
export type * from "./types";

"use client";

import { Item, ItemActions, ItemContent, ItemMedia } from "@momentumworld/ui-react";
import {
  ArrowRightIcon,
  CalendarIcon,
  LinkedinIcon,
  LinkIcon,
  type LucideIcon,
  MessagesSquareIcon,
  MonitorIcon,
  UsersIcon,
} from "lucide-react";

import { useAppNavigate } from "../../hooks/use-app-navigate";
import type { LinkBlock } from "../../types";
import { ACCENT_BG, HIGHLIGHT_TEXT } from "./accent-classes";
import { appPath, safeUrl } from "./card-shell";

const ICONS: Record<string, LucideIcon> = {
  computer: MonitorIcon,
  club: UsersIcon,
  calendar: CalendarIcon,
  messages: MessagesSquareIcon,
  linkedin: LinkedinIcon,
  link: LinkIcon,
};

export interface LinkCardProps {
  block: LinkBlock;
}

/**
 * A tap through to a page — "ai.country.club · Open": an icon, what it is, one line on it, and the action. A page of
 * this app opens through the host's router beside the conversation; another site opens in a new tab. It never says
 * anything for the person and spends none of the replies around it. With nowhere it may go, it is drawn as a plain
 * row with no action, rather than a button that does nothing.
 */
export function LinkCard({ block }: LinkCardProps) {
  const navigate = useAppNavigate();
  const path = appPath(block.href);
  const url = path ? null : safeUrl(block.url);
  const Icon = ICONS[block.icon ?? ""] ?? LinkIcon;
  const open = () => {
    if (path) navigate(path);
    else if (url) window.open(url, "_blank", "noopener,noreferrer");
  };
  const target = path || url;
  return (
    <div className="w-full" data-ada-card="" data-slot="assistant-link">
      <Item
        className={`w-full flex-nowrap rounded-2xl text-left ${target ? "cursor-pointer hover:bg-accent/50" : ""}`}
        render={target ? <button onClick={open} type="button" /> : undefined}
        size="sm"
        variant="outline"
      >
        <ItemMedia className={`size-11 rounded-xl ${ACCENT_BG} ${HIGHLIGHT_TEXT} [&_svg]:size-5`}>
          <Icon aria-hidden />
        </ItemMedia>
        <ItemContent className="min-w-0 gap-0.5">
          <p className="truncate font-semibold text-foreground text-sm">{block.title}</p>
          {block.text ? <p className="truncate text-muted-foreground text-xs">{block.text}</p> : null}
        </ItemContent>
        {target ? (
          <ItemActions className="shrink-0 gap-1 font-medium text-foreground text-sm">
            {block.label ?? "Open"}
            <ArrowRightIcon aria-hidden className="size-4" />
          </ItemActions>
        ) : null}
      </Item>
    </div>
  );
}

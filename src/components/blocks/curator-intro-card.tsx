"use client";

import { Badge } from "@momentumworld/ui-react";
import { ArrowRight, Check, MessageSquare, PenLine, Users } from "lucide-react";
import type { CardReply, CuratorIntroBlock } from "../../types";
import { ACCENT_BG, ON_ACCENT } from "./accent-classes";
import { CardReplies } from "./card-replies";
import { CardShell } from "./card-shell";

export interface CuratorIntroCardProps {
  block: CuratorIntroBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

export function CuratorIntroCard({ block, onReply, settled, disabled }: CuratorIntroCardProps) {
  const number = { network: 1, brand: 2, earn: 3 }[block.step];
  return (
    <CardShell slot="assistant-curator-intro">
      <div className="@container rounded-2xl border border-border bg-card p-4 text-foreground">
        <header className="mb-4 flex items-center gap-3">
          <Badge className="size-8 shrink-0 justify-center" shape="pill" variant={block.step === "earn" ? "warning" : "default"}>{number}</Badge>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{block.kicker}</p>
            <h3 className="font-serif text-xl leading-snug">{block.title}</h3>
          </div>
        </header>
        {block.days?.length ? <div className="mb-3 grid grid-cols-2 gap-1.5 @sm:grid-cols-5">{block.days.map(day => (
          <div className="min-w-0 rounded-lg border border-border bg-muted/30 p-2 text-center" key={day.day}>
            <p className="text-[9px] uppercase text-muted-foreground">{day.day}</p>
            <PenLine aria-hidden className="mx-auto my-2 size-4" />
            <p className="break-words text-[10px] font-medium">{day.title}</p>
          </div>
        ))}</div> : null}
        {block.tiles.length ? <div className={`grid grid-cols-1 gap-2 ${block.step === "network" ? "@lg:grid-cols-3" : "@lg:grid-cols-2"}`}>
          {block.tiles.map((tile, i) => {
            const Icon = [Users, PenLine, MessageSquare][i % 3];
            return <div className="rounded-xl border border-border bg-muted/30 p-3" key={tile.title}>
              <Icon aria-hidden className="mb-3 size-4 text-muted-foreground" />
              <p className="text-xs font-semibold">{tile.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tile.text}</p>
            </div>;
          })}
        </div> : null}
        {block.example ? <blockquote className="mt-3 rounded-lg border-l-4 border-primary bg-muted/30 p-3">
          <p className="text-[10px] text-muted-foreground">{block.example.label}</p>
          <p className="mt-2 text-xs leading-relaxed">{block.example.text}</p>
        </blockquote> : null}
        {block.chain?.length ? <div className="grid grid-cols-1 items-center gap-2 @lg:grid-cols-3">{block.chain.map((label, i) => (
          <div className="relative rounded-xl border border-border bg-muted/30 px-3 py-5 text-center text-xs last:bg-warning/20" key={label}>
            {label}{i < (block.chain?.length ?? 0) - 1 ? <ArrowRight aria-hidden className="absolute -right-3 top-1/2 z-10 hidden size-4 @lg:block" /> : null}
          </div>
        ))}</div> : null}
        {block.range?.length ? <div className="mt-3 border-t-4 border-warning pt-2"><div className="flex justify-between gap-4">{block.range.map(point => (
          <div className="last:text-right" key={point.value}><p className="font-serif text-xl">{point.value}</p><p className="text-[10px] text-muted-foreground">{point.caption}</p></div>
        ))}</div></div> : null}
        {block.note ? <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{block.note}</p> : null}
        {block.footer ? <p className={`mt-3 flex items-start gap-2 text-xs font-semibold ${block.step === "brand" ? `rounded-xl ${ACCENT_BG} p-4 ${ON_ACCENT}` : ""}`}><Check aria-hidden className="size-4 shrink-0" />{block.footer}</p> : null}
      </div>
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}

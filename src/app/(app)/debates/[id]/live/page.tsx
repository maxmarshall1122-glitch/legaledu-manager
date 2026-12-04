import { AutoRefresh, DebateColumns, FullscreenButton, SpeakerTimer, VoteBar } from "@/components/debates";
import { Badge, LinkButton } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { DEBATE_TONE, getDebateBoard } from "@/lib/services/debates";
import { makeT } from "@/i18n";
import { orNotFound, titled } from "@/lib/page-meta";

export const generateMetadata = titled("debates.live");

/** Projector view for the classroom: the motion, a speaker timer, both sides' arguments and the vote. */
export default async function DebateLivePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const { id } = await params;
  const board = await orNotFound(getDebateBoard(ctx, id, null));
  const d = board.debate;
  return (
    <div id="debate-live" className="space-y-5 bg-background p-1 [&:fullscreen]:overflow-y-auto [&:fullscreen]:p-8">
      <AutoRefresh seconds={5} />
      <div className="flex flex-wrap items-center gap-2">
        <LinkButton href={`/debates/${d.id}`} variant="ghost" size="sm">
          ← {d.code}
        </LinkButton>
        <Badge tone={DEBATE_TONE[d.status]}>{t(`debates.status.${d.status}`)}</Badge>
        <span className="ml-auto">
          <FullscreenButton targetId="debate-live" />
        </span>
      </div>
      <h1 className="font-display text-3xl font-bold leading-tight text-foreground sm:text-5xl" lang={d.language}>
        {d.motion}
      </h1>
      <SpeakerTimer seconds={d.speaking_seconds} debate={d} />
      {(d.status === "voting" || d.status === "closed") && <VoteBar board={board} large />}
      <DebateColumns board={board} mode="live" />
    </div>
  );
}

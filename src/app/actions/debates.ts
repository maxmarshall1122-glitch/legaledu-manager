"use server";

import { act } from "./_act";
import {
  assignSides,
  castVote,
  createDebate,
  deleteDebate,
  joinDebate,
  moderateArgument,
  postArgument,
  setDebateStatus,
  updateDebate,
  type DebateInput,
} from "@/lib/services/debates";
import { invalid } from "@/lib/errors";
import { DEBATE_SIDES, DEBATE_STATUSES, type DebateSide, type DebateStatus } from "@/lib/types";

const R = (id?: string) => ["/debates", "/my/debates", ...(id ? [`/debates/${id}`, `/debates/${id}/live`, `/my/debates/${id}`] : [])];

function side(v: string): DebateSide {
  if (!(DEBATE_SIDES as readonly string[]).includes(v)) throw invalid("validation.invalidSelection");
  return v as DebateSide;
}

export async function createDebateAction(values: DebateInput & { open_now?: boolean }) {
  return act(async (ctx) => (await createDebate(ctx, values)).id, { revalidate: R(), message: "debates.created" });
}

export async function updateDebateAction(id: string, values: DebateInput) {
  return act(async (ctx) => (await updateDebate(ctx, id, values)).id, { revalidate: R(id), message: "common.saved" });
}

export async function setDebateStatusAction(id: string, status: string) {
  return act(
    async (ctx) => {
      if (!(DEBATE_STATUSES as readonly string[]).includes(status)) throw invalid("validation.invalidSelection");
      await setDebateStatus(ctx, id, status as DebateStatus);
    },
    { revalidate: R(id), message: "common.saved" },
  );
}

export async function deleteDebateAction(id: string) {
  return act((ctx) => deleteDebate(ctx, id), { revalidate: R(), message: "common.deleted" });
}

export async function assignSidesAction(id: string, mode: "fill" | "all") {
  return act((ctx) => assignSides(ctx, id, mode === "all" ? "all" : "fill"), { revalidate: R(id), message: "debates.sidesAssigned" });
}

export async function moderateArgumentAction(debateId: string, argumentId: string, patch: { highlighted?: boolean; hidden?: boolean }) {
  return act((ctx) => moderateArgument(ctx, argumentId, patch), { revalidate: R(debateId) });
}

export async function joinDebateAction(id: string, s: string) {
  return act(async (ctx) => (await joinDebate(ctx, id, side(s))).side, { revalidate: R(id), message: "debates.joined" });
}

export async function postArgumentAction(id: string, input: { body: string; reply_to?: string | null }) {
  return act(async (ctx) => (await postArgument(ctx, id, input)).id, { revalidate: R(id), message: "debates.posted" });
}

export async function castVoteAction(id: string, s: string) {
  return act(async (ctx) => (await castVote(ctx, id, side(s))).side, { revalidate: R(id), message: "debates.voted" });
}

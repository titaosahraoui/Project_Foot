import type { Request, Response } from "express";
import { setMatchReplySchema } from "@footconnect/shared";
import * as service from "./replies.service";

export async function getTeamRepliesHandler(req: Request, res: Response): Promise<void> {
  res.json(await service.getTeamReplies(req.userId!, req.params.id!, req.params.teamId!));
}

export async function setReplyHandler(req: Request, res: Response): Promise<void> {
  const { id, teamId, userId } = req.params;
  const { answer } = setMatchReplySchema.parse(req.body);
  res.json(await service.setReply(req.userId!, id!, teamId!, userId!, answer));
}

import { Router } from "express";
import { asyncHandler } from "../../../middleware/async-handler";
import * as c from "./pitch-owners.controller";

export const pitchOwnersRouter: Router = Router();

pitchOwnersRouter.post("/", asyncHandler(c.createPitchOwnerHandler));

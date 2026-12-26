import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { getOpenCitiesHandler } from "./cities.controller";

export const citiesRouter: Router = Router();

citiesRouter.get("/", requireAuth, getOpenCitiesHandler);

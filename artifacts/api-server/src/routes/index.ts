import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import generateRouter from "./generate.js";
import compileRouter from "./compile.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(generateRouter);
router.use(compileRouter);

export default router;

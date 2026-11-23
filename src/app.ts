import cookieParser from "cookie-parser";
import cors from "cors";
import express, {
  type Application,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import helmet from "helmet";
import httpStatus from "http-status";
import config from "./config";
import { globalErrorHandler } from "./middlewares/globalErrorHandler";
import { notFound } from "./middlewares/notFound";
import { limiters } from "./middlewares/rateLimit";
import router from "./routes";
import { sendResponse } from "./utils/sendResponse";

const app: Application = express();

// Vercel sits behind one proxy; this makes req.ip the real client IP.
app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin: config.client_url,
    credentials: true,
  }),
);
app.use(express.json());
// SSLCommerz posts its callbacks as form data.
app.use(
  express.urlencoded({
    extended: true,
  }),
);
app.use(cookieParser());

app.get("/", (_req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Kothay Khelbo API is running",
    data: null,
  });
});

// Every API call counts against the global limit, except the payment gateway's
// callbacks and the cron sweep (both are server-to-server and must never fail
// because of a limit; they're protected by validation and a secret instead).
const UNLIMITED = /^\/(payments\/(success|fail|cancel|ipn)|jobs\/)/;
app.use("/api/v1", (req: Request, res: Response, next: NextFunction) =>
  UNLIMITED.test(req.path) ? next() : limiters.global(req, res, next),
);
app.use("/api/v1", router);

app.use(notFound);
app.use(globalErrorHandler);

export default app;

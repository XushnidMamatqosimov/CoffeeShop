import "./load-env";
import { STATUS_CODES } from "node:http";
import { resolve } from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import morgan from "morgan";
import router from "./router";
import adminRouter from "./router-admin";

const app = express();
const environment: string = app.get("env");
const clientUrl = process.env.CLIENT_URL ??
  (environment === "development" ? "http://localhost:3000" : undefined);
const clientOrigin = clientUrl === undefined ? null : URL.parse(clientUrl);
const bodyLimit = "1mb";

if (clientUrl !== undefined && (
  !clientOrigin ||
  !["http:", "https:"].includes(clientOrigin.protocol) ||
  clientOrigin.href !== `${clientOrigin.origin}/`
)) {
  throw new Error("CLIENT_URL must be a single HTTP or HTTPS origin.");
}

app.disable("x-powered-by");
app.set("view engine", "ejs");
app.set("views", resolve(__dirname, "../src/views"));

morgan.token<Request, Response>("route", (req) => {
  const routePath: unknown = req.route?.path;
  return typeof routePath === "string" ? routePath : "-";
});

const requestFormat = ":method :route :status :response-time ms";
app.use(morgan(environment === "production" ? `:date[iso] ${requestFormat}` : requestFormat));
app.use(cors({
  origin: clientOrigin ? [clientOrigin.origin] : false,
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
}));
app.use(express.json({ limit: bodyLimit }));
app.use(express.urlencoded({ extended: false, limit: bodyLimit }));
app.use(cookieParser());
app.use(express.static(resolve(__dirname, "../src/public"), { index: false, dotfiles: "ignore" }));

app.use("/admin", adminRouter);
app.use("/", router);

app.use((_req, res) => {
  res.status(404).json({ error: "Not Found" });
});

function getErrorStatus(error: unknown): number {
  if (typeof error !== "object" || error === null) {
    return 500;
  }

  const status = "status" in error ? error.status : undefined;
  const statusCode = "statusCode" in error ? error.statusCode : undefined;

  for (const code of [status, statusCode]) {
    if (typeof code === "number" && Number.isInteger(code) && code >= 400 && code < 600) {
      return code;
    }
  }

  return 500;
}

const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status = getErrorStatus(error);
  const message = status >= 500 ? "Internal Server Error" : (STATUS_CODES[status] ?? "Request Error");
  res.status(status).json({ error: message });
};

app.use(handleError);

export default app;

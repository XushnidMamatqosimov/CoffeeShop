import cors from "cors";
import express, { urlencoded } from "express";
import { url } from "inspector";
import path from "path";
import router from "./router";
import routerAdmin from "./router-admin";
import morgan from "morgan";
import { MORGAN_FORMAT } from "./libs/config";

import session from "express-session";
import ConnectMongoDBSession from "connect-mongodb-session";
import { T } from "./libs/types/common";
import cookieParser from "cookie-parser";

const mongoDbStore = ConnectMongoDBSession(session);
const store = new mongoDbStore({
    uri: String(process.env.MONGO_URL),
    collection: "sessions",
});



//  1-Entrence
const app = express();
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static("./uploads"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5001,http://localhost:5002,http://127.0.0.1:5001,http://127.0.0.1:5002"))
    .split(",").map(origin => origin.trim()).filter(Boolean));
if (!allowedOrigins.size) throw new Error("ALLOWED_ORIGINS must be configured");
app.use(
    cors({
            credentials: true,
            origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
        }));
app.use(cookieParser());
app.use((req, res, next) => {
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    const authenticatedDetail = req.method === "GET" && /^\/product\/[a-f\d]{24}\/?$/i.test(req.path) && !!req.cookies.accessToken;
    if (!isMutation && !authenticatedDetail) return next();
    const origin = req.get("Origin");
    let refererOrigin: string | undefined;
    try { const referer = req.get("Referer"); if (referer) refererOrigin = new URL(referer).origin; } catch { return res.sendStatus(403); }
    const requestOrigin = origin || refererOrigin;
    if (requestOrigin && !allowedOrigins.has(requestOrigin)) return res.sendStatus(403);
    if (!requestOrigin) return res.sendStatus(403);
    return next();
});
app.use(morgan(MORGAN_FORMAT));

//  2-Sessions
app.use(
    session({
        secret: String(process.env.SESSION_SECRET),
        cookie: {
            maxAge: 1000 * 3600 * 12, // 12h
        },
        store: store,
        resave: true,
        saveUninitialized: true,
    })
);
app.use(function (req, res, next) {
    const sessionInstance = req.session as T;
    res.locals.member = sessionInstance.member;
    next();
});

//  3-Views

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

//  4-Route
app.use("/admin", routerAdmin);  // BSSR => EJS 
app.use("/", router);            // SPA  => React



export default app;

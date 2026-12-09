import { createServer } from "node:http";
import app from "./app";

const defaultPort = "5001";
const shutdownTimeout = 10_000;

function startServer(): void {
  const configuredPort = process.env.PORT ?? defaultPort;
  const port = Number(configuredPort);

  if (!/^\d+$/.test(configuredPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("CoffeeShop could not start. PORT must be an integer between 1 and 65535.");
    process.exitCode = 1;
    return;
  }

  const server = createServer(app);
  let shuttingDown = false;

  function shutdown(signal: NodeJS.Signals): void {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.log(`CoffeeShop received ${signal}. Shutting down.`);

    const timeout = setTimeout(() => {
      console.error("CoffeeShop shutdown timed out. Closing remaining HTTP connections.");
      process.exitCode = 1;
      server.closeAllConnections();
    }, shutdownTimeout);
    timeout.unref();

    server.close((error) => {
      clearTimeout(timeout);
      if (error) {
        console.error("CoffeeShop could not close the HTTP server cleanly.");
        process.exitCode = 1;
        return;
      }
      console.log("CoffeeShop HTTP server stopped.");
    });
  }

  server.once("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EADDRINUSE") {
      console.error(`CoffeeShop could not start. Port ${port} is already in use.`);
    } else if (error.code === "EACCES" || error.code === "EPERM") {
      console.error(`CoffeeShop could not start. Permission denied on port ${port}.`);
    } else {
      console.error(`CoffeeShop could not listen on port ${port}.`);
    }
    process.exitCode = 1;
  });

  server.once("listening", () => {
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    console.log(`CoffeeShop server is running successfully on port ${port}`);
  });

  server.listen(port);
}

startServer();

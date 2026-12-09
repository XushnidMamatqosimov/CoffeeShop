import { resolve } from "node:path";
import dotenv from "dotenv";

const { error } = dotenv.config({
  path: resolve(__dirname, "../.env"),
  quiet: true,
  debug: false,
  override: false,
});

if (error && (!("code" in error) || error.code !== "ENOENT")) {
  throw new Error("CoffeeShop could not load the .env file.");
}

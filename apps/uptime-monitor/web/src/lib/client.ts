import { APIError } from "@encore.dev/frontend";
import { Client, type monitor, type notify, type site } from "../../encore_gen/gateway/api";

// Encore gives the frontend the "api" gateway's URL as VITE_ENCORE_GATEWAY_URL_API,
// both under `encore run` and when it builds the frontend for an environment.
const baseURL = import.meta.env.VITE_ENCORE_GATEWAY_URL_API ?? "http://api.localhost:4000";

export const client = new Client({ baseURL });

export { APIError, type monitor, type notify, type site };

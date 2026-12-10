import axios from "axios";

/** Shared API client — sends session cookies for dashboard auth. */
export const api = axios.create({
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

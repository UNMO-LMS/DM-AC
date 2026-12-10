const base = require("./playwright.config.cjs");
/** Auth setup only — no storageState on disk yet. */
module.exports = {
  ...base,
  use: {
    ...base.use,
    storageState: undefined,
  },
};
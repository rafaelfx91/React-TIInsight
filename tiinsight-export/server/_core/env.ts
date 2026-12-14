// Platform values are read at use time. See the Webdev service/authentication skills.
export const ENV = {
  get appId() { return process.env.TIINSIGHT_APP_ID ?? ""; },
  get cookieSecret() { return process.env.TIINSIGHT_SESSION_SECRET ?? ""; },
  get databaseUrl() { return process.env.DATABASE_URL ?? ""; },
  get oAuthServerUrl() { return process.env.TIINSIGHT_OAUTH_API_URL ?? ""; },
  // Preserve the legacy hint when supplied; otherwise roles remain application data.
  get ownerOpenId() { return process.env.OWNER_OPEN_ID ?? ""; },
  get isProduction() { return process.env.NODE_ENV === "production"; },
  get forgeApiUrl() { return process.env.TIINSIGHT_API_URL ?? ""; },
  get forgeApiKey() { return process.env.TIINSIGHT_API_KEY ?? ""; },
};

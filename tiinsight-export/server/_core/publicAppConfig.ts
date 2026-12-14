// Only these public values may reach the browser. Never serialize process.env.
export function publicAppConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    projectId: env.TIINSIGHT_APP_ID ?? "",
    oauthPortalUrl: env.TIINSIGHT_OAUTH_PORTAL_URL ?? "",
    apiUrl: env.TIINSIGHT_API_URL ?? "",
    apiBrowserKey: env.TIINSIGHT_API_BROWSER_KEY ?? "",
  };
}

export function publicAppScript(env: NodeJS.ProcessEnv = process.env): string {
  const json = JSON.stringify(publicAppConfig(env)).replaceAll("<", "\\u003c");
  return `window.__TIINSIGHT_CONFIG__=${json};`;
}

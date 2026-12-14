export {};
declare global {
  interface Window {
    __TIINSIGHT_CONFIG__?: {
      projectId: string; oauthPortalUrl: string; apiUrl: string; apiBrowserKey: string;
    };
  }
}

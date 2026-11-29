import serverless from "serverless-http";

process.env.DISABLE_AUTO_START = "true";

let cachedHandler: any = null;

export const handler = async (event: any, context: any) => {
  if (event && typeof event.path === "string" && event.path.startsWith("/.netlify/functions/api")) {
    const tail = event.path.slice("/.netlify/functions/api".length);
    event.path = `/api${tail.startsWith("/") ? tail : `/${tail}`}`;
  }
  if (!cachedHandler) {
    const { createApiApp } = await import("../../server");
    const { app } = createApiApp();
    cachedHandler = serverless(app);
  }
  return cachedHandler(event, context);
};

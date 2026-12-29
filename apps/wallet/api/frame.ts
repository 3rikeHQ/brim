/*
 * The wallet as a modal inside an app. A browser only shows it in a frame on the sites named
 * here, so the header is written per request: the app says which project and site it is, and
 * the Brim API says whether that site is one of the project's.
 */
const API = process.env.BRIM_API_URL ?? "https://api.getbrim.xyz";

const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Brim wallet</title>
    <link rel="stylesheet" href="/style.css" />
  </head>
  <body>
    <main></main>
    <script type="module" src="/wallet.js"></script>
  </body>
</html>`;

/** An exact web origin, and nothing that could add to the header. */
function originOf(text: string): string | null {
  try {
    const url = new URL(text);
    const local = url.protocol === "http:" && url.hostname === "localhost";
    return url.origin === text && (url.protocol === "https:" || local) ? text : null;
  } catch {
    return null;
  }
}

async function accepts(project: string, site: string) {
  const response = await fetch(`${API}/v1/sdk/projects/${project}/config`, {
    headers: { origin: site },
    signal: AbortSignal.timeout(5000),
  });
  return response.ok;
}

/**
 * The API lets every site use a project that lists none. That is not enough to frame the
 * wallet, so a site nobody listed is asked about too, and must be refused.
 */
async function listed(project: string, site: string) {
  if (!/^brim_proj_[\w-]{1,64}$/.test(project)) return false;
  const stranger = `https://${crypto.randomUUID()}.invalid`;
  const [theirs, anyone] = await Promise.all([accepts(project, site), accepts(project, stranger)]);
  return theirs && !anyone;
}

export async function frame(request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const site = originOf(query.get("site") ?? "");
  const allowed = site ? await listed(query.get("project") ?? "", site).catch(() => false) : false;
  // A refused site may still frame the page that says so: it can do nothing but that.
  const ancestors = allowed ? site : "*";
  return new Response(allowed ? PAGE : PAGE.replace("<body>", "<body data-unlisted>"), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src https://horizon-testnet.stellar.org; base-uri 'none'; form-action 'none'; frame-ancestors ${ancestors}`,
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
    },
  });
}

export const GET = frame;

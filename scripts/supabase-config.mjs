export function supabaseConfig() {
  const url = process.env.VELOSTATION_SUPABASE_URL?.trim();
  const key = process.env.VELOSTATION_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url && !key) return null;
  if (!url || !key?.startsWith('sb_publishable_')) {
    throw Error('Set VELOSTATION_SUPABASE_URL and a publishable VELOSTATION_SUPABASE_PUBLISHABLE_KEY.');
  }
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.pathname !== '/' ||
      endpoint.search || endpoint.hash) throw Error('VELOSTATION_SUPABASE_URL must be an HTTPS project origin.');
  return { url: endpoint.origin, key };
}

export function withSupabase(html, config) {
  if (!config) return html;
  const json = JSON.stringify(config).replaceAll('<', '\\u003c');
  return html.replace('</head>', `  <script type="application/json" id="velostation-supabase">${json}</script>\n  </head>`);
}

export const sdk = new URL('../node_modules/@supabase/supabase-js/dist/umd/supabase.js', import.meta.url);

// BuildersPro Property Scout — opens a real-estate share link (redf.in, Realtor.com app, Zillow, Trulia, Homes.com, Compass)
// and returns where it really goes plus what the listing page itself says, so the app can fill in the property.
// v2 (v6.9.56, Dec 3 2026): Stan — "All info taken from web link shall be summarized and placed in the proper category.
//   Asking price history. Size, room count, any outstanding qualities mentioned in comments."
//   → reads the same page it already opened (no extra requests, no private APIs): schema.org JSON-LD, the page's own
//   embedded data, and plain text — price, price history, beds / baths, sq ft, lot, year built, type, taxes, HOA,
//   heat, basement, the agent's remarks. If a site serves a block page instead of the listing, nothing is returned.
// Only real-estate hosts are allowed, so this cannot be used to fetch anything else.
const OK = [/(^|\.)redf\.in$/, /(^|\.)redfin\.com$/, /(^|\.)zillow\.com$/, /(^|\.)zillow\.app\.link$/, /(^|\.)realtor\.com$/, /(^|\.)rdc\.link$/, /^realtor\.app\.link$/, /^(realtor|rdc|zillow|redfin|homes|trulia|compass)[a-z0-9-]*\.(app\.link|page\.link)$/, /(^|\.)trulia\.com$/, /(^|\.)homes\.com$/, /(^|\.)compass\.com$/, /(^|\.)movoto\.com$/, /(^|\.)har\.com$/];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
function allowed(u: string) { try { const h = new URL(u).hostname.toLowerCase(); return OK.some((r) => r.test(h)); } catch { return false; } }
function meta(html: string, prop: string) {
  const re = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]*content=["\']([^"\']*)', 'i');
  const re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + prop + '["\']', 'i');
  const m = html.match(re) || html.match(re2); return m ? m[1] : '';
}
function dec(s: string) { return String(s || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\\u002F/gi, '/').replace(/\\u0026/gi, '&').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim(); }
function numOf(v: unknown) { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
async function hop(u: string) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 8000);
  try { return await fetch(u, { redirect: 'manual', headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' }, signal: c.signal }); } finally { clearTimeout(t); }
}

/* ── what the page says ── */
function walk(o: any, f: (x: any) => void, d = 0) { if (!o || typeof o !== 'object' || d > 12) return; f(o); for (const k in o) walk(o[k], f, d + 1); }
function ldjson(html: string) {
  const out: any[] = []; const re = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(html))) { try { out.push(JSON.parse(m[1].trim())); } catch { /* */ } }
  return out;
}
function details(html: string, host: string) {
  const d: any = {}; if (!html) return d;
  const set = (k: string, v: any) => { if (v === undefined || v === null || v === '' || (typeof v === 'number' && !v)) return; if (d[k] === undefined || d[k] === '' || d[k] === 0) d[k] = v; };
  /* 1. schema.org JSON-LD (Redfin, Realtor.com, Homes.com, Compass publish it) */
  for (const j of ldjson(html)) walk(j, (o) => {
    const t = String(o['@type'] || '');
    if (o.numberOfBedrooms || o.numberOfRooms) set('beds', numOf(o.numberOfBedrooms || o.numberOfRooms));
    if (o.numberOfBathroomsTotal || o.numberOfFullBathrooms) set('baths', numOf(o.numberOfBathroomsTotal || o.numberOfFullBathrooms));
    if (o.numberOfPartialBathrooms) set('halfBaths', numOf(o.numberOfPartialBathrooms));
    if (o.floorSize) set('sqft', numOf(o.floorSize.value ?? o.floorSize));
    if (o.yearBuilt) set('year', numOf(o.yearBuilt));
    if (/Residence|House|Apartment|SingleFamily|Product|RealEstateListing|Place/i.test(t) && typeof o.description === 'string' && o.description.length > 60) set('remarks', dec(o.description));
    if (o.offers && (o.offers.price || o.offers.lowPrice)) set('price', numOf(o.offers.price || o.offers.lowPrice));
    if (o.address && typeof o.address === 'object' && o.address.streetAddress) { set('address', dec(o.address.streetAddress)); set('city', dec(o.address.addressLocality)); set('state', dec(o.address.addressRegion)); set('zip', dec(o.address.postalCode)); }
    if (/Residence|House|Apartment|SingleFamily/i.test(t)) set('type', t.replace(/([a-z])([A-Z])/g, '$1 $2'));
  });
  /* 2. the page's own embedded data (escaped JSON inside scripts) */
  const u = html.replace(/\\\\"/g, '"').replace(/\\"/g, '"');
  const g = (re: RegExp) => { const m = u.match(re); return m ? m[1] : ''; };
  set('price', numOf(g(/"(?:listingPrice|listPrice|list_price)"\s*:\s*\{?\s*"?(?:amount|value)?"?\s*:?\s*"?([\d.]+)/)));
  set('beds', numOf(g(/"(?:beds|bedrooms|numBeds)"\s*:\s*"?(\d+)/)));
  set('baths', numOf(g(/"(?:baths|bathrooms|numBaths|baths_consolidated)"\s*:\s*"?([\d.]+)/)));
  set('halfBaths', numOf(g(/"(?:numPartialBaths|baths_half|bathroomsHalf)"\s*:\s*"?(\d+)/)));
  set('sqft', numOf(g(/"(?:livingArea|sqFt|sqft|finishedSqFt)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?(\d{3,6})/)));
  set('lotSqft', numOf(g(/"(?:lotSize|lotSqFt|lot_sqft|lotAreaValue)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?([\d.]+)/)));
  set('year', numOf(g(/"(?:yearBuilt|year_built)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?(1[6-9]\d\d|20\d\d)/)));
  set('stories', numOf(g(/"(?:stories|numStories)"\s*:\s*"?(\d+)/)));
  set('mls', g(/"(?:mlsId|listingId|mls_id|mlsNumber)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?([A-Z]{0,6}\d{5,})/));
  set('dom', numOf(g(/"(?:daysOnMarket|timeOnRedfin|days_on_market|dom)"\s*:\s*"?(\d+)/)));
  set('hoa', numOf(g(/"(?:hoaDues|monthlyHoaFee|hoa_fee|monthlyHoa)"\s*:\s*"?([\d.]+)/)));
  set('taxesYear', numOf(g(/"(?:taxesDue|taxAnnualAmount|annualTax|taxes)"\s*:\s*"?([\d.]+)/)));
  set('type', dec(g(/"(?:propertyType|homeType|propertyTypeName)"\s*:\s*"([A-Za-z ,\-_]{3,40})"/)).replace(/_/g, ' '));
  set('remarks', dec(g(/"(?:marketingRemark|publicRemarks|description|remarks)"\s*:\s*\{?\s*"?(?:text)?"?\s*:?\s*"((?:[^"\\]|\\.){80,4000})"/)));
  /* price history: Redfin propertyHistory events, Zillow priceHistory, Realtor.com property_history */
  const hist: any[] = []; const seen: Record<string, 1> = {};
  const add = (date: string, ev: string, price: number) => { ev = dec(ev); if (!date || !ev) return; const k = date + ev + price; if (seen[k]) return; seen[k] = 1; hist.push({ date, event: ev, price: price || 0 }); };
  let m; const rx1 = /"eventDescription"\s*:\s*"([^"]{2,60})"[^{}]{0,400}?"price"\s*:\s*(\d+)[^{}]{0,400}?"eventDate"\s*:\s*(\d{12,13})/g;
  while ((m = rx1.exec(u))) add(new Date(+m[3]).toISOString().slice(0, 10), m[1], +m[2]);
  const rx1b = /"price"\s*:\s*(\d+)[^{}]{0,400}?"eventDescription"\s*:\s*"([^"]{2,60})"[^{}]{0,400}?"eventDate"\s*:\s*(\d{12,13})/g;
  while ((m = rx1b.exec(u))) add(new Date(+m[3]).toISOString().slice(0, 10), m[2], +m[1]);
  const rx2 = /"date"\s*:\s*"(\d{4}-\d\d-\d\d)"[^{}]{0,300}?"event"\s*:\s*"([^"]{2,60})"[^{}]{0,300}?"price"\s*:\s*(\d+)/g;
  while ((m = rx2.exec(u))) add(m[1], m[2], +m[3]);
  const rx3 = /"date"\s*:\s*"(\d{4}-\d\d-\d\d)[^"]*"[^{}]{0,300}?"event_name"\s*:\s*"([^"]{2,60})"[^{}]{0,300}?"price"\s*:\s*(\d+)/g;
  while ((m = rx3.exec(u))) add(m[1], m[2], +m[3]);
  if (hist.length) d.history = hist.sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 25);
  /* 3. plain text on the page (fallback) */
  const text = dec(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).slice(0, 200000);
  const tx = (re: RegExp) => { const mm = text.match(re); return mm ? mm[1] : ''; };
  set('year', numOf(tx(/(?:Year Built|Built in)\s*:?\s*(1[6-9]\d\d|20\d\d)/i)));
  set('lotSqft', numOf(tx(/Lot Size\s*:?\s*([\d,]+)\s*(?:sq|square)/i)));
  set('lotAcres', numOf(tx(/Lot Size\s*:?\s*([\d.]+)\s*acres?/i)));
  set('heat', dec(tx(/Heating(?: Type| Fuel)?\s*:?\s*([A-Za-z ,\/\-]{3,50}?)(?=\s(?:Cooling|Heating|Water|Sewer|Basement|Parking|Zoning|Lot|Year|Tax|Roof|Exterior|Flooring|Appliances|Laundry|Interior|Utilities|Construction|HOA|Stories|$))/i)));
  set('cooling', dec(tx(/Cooling(?: Type)?\s*:?\s*([A-Za-z ,\/\-]{3,40}?)(?=\s(?:Cooling|Heating|Water|Sewer|Basement|Parking|Zoning|Lot|Year|Tax|Roof|Exterior|Flooring|Appliances|Laundry|Interior|Utilities|Construction|HOA|Stories|$))/i)));
  set('basement', dec(tx(/Basement(?: Type)?\s*:?\s*(Partially Finished|Partial(?:ly)? Finished|Full(?:y)? Finished|Unfinished|Finished|Partial|Full|None)/i)));
  set('zoning', dec(tx(/Zoning\s*:?\s*([A-Z0-9\-]{2,10})/)));
  set('units', numOf(tx(/(?:Number of Units|# of Units|Units)\s*(?:Total)?\s*:?\s*(\d{1,2})\b/i)));
  set('taxesYear', numOf(tx(/(?:Tax Annual Amount|Annual Tax|Taxes)\s*:?\s*\$\s?([\d,]{3,})/i)));
  set('hoa', numOf(tx(/HOA(?: Dues| Fee)?\s*:?\s*\$\s?([\d,]+)\s*\/?\s*(?:mo|month)/i)));
  if (!d.remarks) { const r = tx(/(?:About this home|Property Description|Description|Overview)\s+(.{120,3000}?)(?=\s(?:Show more|Read more|Show less|Listed by|Property details|Home facts)\b)/i); if (r) d.remarks = r; }
  return d;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
  let url = '';
  try { url = req.method === 'GET' ? (new URL(req.url).searchParams.get('url') || '') : ((await req.json()).url || ''); } catch { /* */ }
  url = String(url).trim(); if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  if (!allowed(url)) return out({ error: 'Only real-estate listing links are allowed' }, 400);
  let cur = url, html = '', status = 0;
  try {
    for (let i = 0; i < 8; i++) {
      const r = await hop(cur); status = r.status;
      const loc = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && loc) { const next = new URL(loc, cur).toString(); if (!allowed(next)) { cur = next; break; } cur = next; continue; }
      if (r.ok) { html = (await r.text()).slice(0, 3000000); }
      const m = html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]*url=([^"'>]+)/i) || html.match(/window\.location(?:\.href)?\s*=\s*["']([^"']+)/i);
      if (m && i < 7) { const next = new URL(dec(m[1]), cur).toString(); if (next !== cur && allowed(next)) { cur = next; html = ''; continue; } }
      break;
    }
  } catch (e) { return out({ final: cur, error: String(e).slice(0, 200) }); }
  const title = dec((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '');
  let host = ''; try { host = new URL(cur).hostname.replace(/^www\./, ''); } catch { /* */ }
  let det: any = {}; try { det = details(html, host); } catch (e) { det = { error: String(e).slice(0, 120) }; }
  return out({ final: cur, status, host, size: html.length, title, ogTitle: dec(meta(html, 'og:title')), description: dec(meta(html, 'og:description') || meta(html, 'description')), image: meta(html, 'og:image'),
    price: (dec(meta(html, 'og:description') + ' ' + title).match(/\$[\d,]{4,}/) || [''])[0], details: det });
});

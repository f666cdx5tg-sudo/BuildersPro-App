// @ts-nocheck
// BuildersPro Property Scout — opens a real-estate share link (redf.in, Realtor.com app, Zillow, Trulia, Homes.com, Compass)
// and returns where it really goes plus what the listing page itself says, so the app can fill in the property.
// v2 (v6.9.56, Dec 3 2026): Stan — "All info taken from web link shall be summarized and placed in the proper category.
//   Asking price history. Size, room count, any outstanding qualities mentioned in comments."
//   → reads the same page it already opened (no extra requests, no private APIs): schema.org JSON-LD, the page's own
//   embedded data, and plain text — price, price history, beds / baths, sq ft, lot, year built, type, taxes, HOA,
//   heat, basement, the agent's remarks. If a site serves a block page instead of the listing, nothing is returned.
// v3 (v6.9.88, Dec 23 2026): Stan — "add photos realtors websites in property scout" / "add the photos that are apart of the listing".
//   → also returns the listing's own photo gallery (up to 40 links, same picker the X app uses on the page it opens), and
//   ?img=<photo link> passes one listing photo through (photo sites only) so the app can keep a copy on the device for
//   no-signal use. Nothing is stored here.
// v4 (v6.9.89, Dec 23 2026): Stan — "do all of the repairs". Reads only this house's part of the page: nearby homes' sold
//   prices, days, units and cooling no longer land on it; Redfin's own sale history is used; days on market in days.
// Only real-estate hosts are allowed, so this cannot be used to fetch anything else.
const OK = [/(^|\.)redf\.in$/, /(^|\.)redfin\.com$/, /(^|\.)zillow\.com$/, /(^|\.)zillow\.app\.link$/, /(^|\.)realtor\.com$/, /(^|\.)rdc\.link$/, /^realtor\.app\.link$/, /^(realtor|rdc|zillow|redfin|homes|trulia|compass)[a-z0-9-]*\.(app\.link|page\.link)$/, /(^|\.)trulia\.com$/, /(^|\.)homes\.com$/, /(^|\.)compass\.com$/, /(^|\.)movoto\.com$/, /(^|\.)har\.com$/];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PHOTO_OK = [/(^|\.)zillowstatic\.com$/, /(^|\.)cdn-redfin\.com$/, /(^|\.)rdcpix\.com$/, /(^|\.)homes\.com$/, /(^|\.)compass\.com$/, /(^|\.)trulia\.com$/, /(^|\.)truliacdn\.com$/, /(^|\.)movoto\.com$/, /(^|\.)har\.com$/];
function photoAllowed(u: string) { try { const x = new URL(u); return x.protocol === 'https:' && PHOTO_OK.some((r) => r.test(x.hostname.toLowerCase())); } catch { return false; } }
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
  /* OWN-HOUSE:BEGIN — the same lines are in tools/listing-link.ts (test_v6989 checks they match)
     v6.9.89: Stan — "do all of the repairs". A listing page also shows nearby homes for sale and nearby sales.
     The reader took their sold prices, units, cooling and days for this house's own. These keep to this house. */
  var OTHER_HOMES = /^(?:more homes you might like|(?:nearby|similar|comparable) (?:open houses|comparable homes|similar homes|recently sold|homes)|(?:new |more )?listings (?:for sale )?(?:in|near)\b|new listings\b|early access listings|recently sold(?: homes)?\b|homes (?:for you|similar to|near)|home values near)/i;
  var THIS_HOME = /^(?:about this home|overview|what['’]s special|(?:property|home) (?:details|facts|description)|facts (?:&|and) features|sale (?:(?:and|&) tax )?history|(?:price|property|tax) history|price (?:and|&) tax history|public (?:tax history|record)|payment calculator|monthly payment|open houses$|no upcoming open houses|redfin estimate for|street view|for sale$|pending$|off market|active$|request showing|view comparables on map|interested in buying|around this home|see all homes|climate risks|schools$)/i;
  function ownText(t){
    var skip = false;
    return String(t || '').split(/\r?\n/).filter(function(x){ var l = x.trim(); if (!l) return !skip;
      if (l.length < 90) { if (OTHER_HOMES.test(l)) skip = true; else if (skip && THIS_HOME.test(l)) skip = false; }
      return !skip; }).join('\n');
  }
  /* the {…} or […] that follows a key in the page's data, as an object */
  function jsonAfter(u, key, from){
    var i = u.indexOf('"' + key + '":', from || 0); if (i < 0) return null; i += key.length + 3; while (/\s/.test(u.charAt(i))) i++;
    var a = u.charAt(i); if (a !== '{' && a !== '[') return null;
    var dep = 0, str = false, end = Math.min(u.length, i + 400000);
    for (var j = i; j < end; j++) { var c = u.charAt(j);
      if (str) { if (c === '\\') j++; else if (c === '"') str = false; continue; }
      if (c === '"') str = true; else if (c === '{' || c === '[') dep++; else if (c === '}' || c === ']') { if (!--dep) { try { return JSON.parse(u.slice(i, j + 1)); } catch(e){ return null; } } } }
    return null;
  }
  function dayOf(ms, tz){ var d = new Date(+ms); if (isNaN(d)) return ''; try { return d.toLocaleDateString('en-CA', { timeZone: tz || 'America/New_York' }); } catch(e){ return d.toISOString().slice(0, 10); } }
  /* Redfin says "time on Redfin" in milliseconds; nothing sits 27 years, so a big number is milliseconds */
  function domDays(v){ v = +v || 0; return v > 10000 ? Math.floor(v / 86400000) : Math.floor(v); }
  /* Redfin: this house's own block, its own sale history and its own features — never a nearby home's */
  function redfinOwn(u){
    var A = jsonAfter(u, 'addressSectionInfo'); if (!A) return null;
    var o = {}, val = function(x){ return x && typeof x === 'object' ? x.value : x; }, pi = A.priceInfo || {}, st = String((A.status || {}).displayValue || '');
    o.status = /pending|contingent|contract/i.test(st) ? 'Pending' : /active|coming/i.test(st) ? 'For sale' : /sold|closed/i.test(st + ' ' + (st ? '' : pi.label || '')) ? 'Off market' : st || 'Off market';
    if (o.status !== 'Off market' && +pi.amount) o.price = +pi.amount;
    o.sqft = +val(A.sqFt) || 0; o.beds = +val(A.beds) || 0; o.baths = +val(A.baths) || 0; o.fullBaths = +A.numFullBaths || 0; o.halfBaths = +A.numPartialBaths || (o.baths % 1 ? 1 : 0); o.year = +val(A.yearBuilt) || 0; o.lotSqft = +val(A.lotSize) || 0;
    o.dom = domDays(val(A.timeOnRedfin));
    var h = u.indexOf('"propertyHistoryInfo":'), ph = h < 0 ? null : jsonAfter(u, 'propertyHistoryInfo', h);
    if (ph && Array.isArray(ph.events)) o.history = ph.events.filter(function(e){ return e && e.eventDate && e.eventDescription; }).map(function(e){ return { date: dayOf(e.eventDate, ph.displayTimeZone), event: /^price changed$/i.test(e.eventDescription) && +e.price > 0 && +e.price < 8000 ? 'Rent changed' : String(e.eventDescription), price: +e.price || 0 }; }).filter(function(x, i){ return i < 25 || /^sold/i.test(x.event); });   /* newest 25, and every sale */
    var am = function(k){ var m = u.match(new RegExp('"referenceName":"' + k + '"[^{}]{0,120}?"amenityValues":\\[([^\\]]*)\\]')); return m ? m[1].replace(/\\+u002F/gi, '/').replace(/^"|"$/g, '').split(/"\s*,\s*"/).filter(function(x){ return x && !/^other$/i.test(x); }).join(', ') : ''; };
    var pk = am('PARKING_TYPES'); if (pk) o.parking = pk;
    var hs = am('HEATING'), hf = am('HEATING_FUEL'), ht = hs && hf && hs.toLowerCase().indexOf(hf.toLowerCase()) < 0 ? hs + ', ' + hf : hs || hf, cl = am('COOLING'); if (ht) o.heat = ht; if (cl) o.cooling = cl;
    var by = ['ONE', 'TWO', 'THREE', 'FOUR'].reduce(function(n, k){ return n + (+am(k + '_BEDROOM_UNITS') || 0); }, 0), un = Math.max(+am('NUMBER_OF_UNITS_TOTAL') || 0, by); if (un) o.units = un;
    return o;
  }
  /* a parking value has to read like one ("On street", "2 car garage"), not a scrap of a sentence */
  function parkingOf(t){
    var L = String(t || '').split(/\r?\n/).map(function(x){ return x.trim(); }).filter(Boolean), m;
    for (var i = 0; i < L.length; i++) {
      if (/^parking$/i.test(L[i]) && L[i + 1] && L[i + 1].length < 60 && /^[A-Za-z0-9]/.test(L[i + 1]) && /park|garage|street|driveway|carport|space|\blot\b|none|^\d+$/i.test(L[i + 1])) return L[i + 1];
      if ((m = L[i].match(/(?:^|[\s•.;,])Parking(?: features| type)?\s*:\s*([A-Za-z0-9][A-Za-z0-9 ,\/\-]{1,39}?)(?=\s(?:Heating|Cooling|Water|Sewer|Basement|Zoning|Lot|Year|Tax|[A-Z][a-z]+:)|[.;•]|$)/i))) return m[1].trim();
    }
    return '';
  }
  /* OWN-HOUSE:END */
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
  const own: any = redfinOwn(u); if (own) { if (own.status === 'Off market') delete d.price; ['beds', 'baths', 'halfBaths', 'fullBaths', 'sqft', 'year'].forEach(function(x){ delete d[x]; }); for (const k in own) if (own[k]) d[k] = own[k]; d.own = 1; }
  const g = (re: RegExp) => { const m = u.match(re); return m ? m[1] : ''; };
  if (!own) set('price', numOf(g(/"(?:listingPrice|listPrice|list_price)"\s*:\s*\{?\s*"?(?:amount|value)?"?\s*:?\s*"?([\d.]+)/)));
  if (!own) set('beds', numOf(g(/"(?:beds|bedrooms|numBeds)"\s*:\s*"?(\d+)/)));
  if (!own) set('baths', numOf(g(/"(?:baths|bathrooms|numBaths|baths_consolidated)"\s*:\s*"?([\d.]+)/)));
  if (!own) set('halfBaths', numOf(g(/"(?:numPartialBaths|baths_half|bathroomsHalf)"\s*:\s*"?(\d+)/)));
  if (!own) set('sqft', numOf(g(/"(?:livingArea|sqFt|sqft|finishedSqFt)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?(\d{3,6})/)));
  if (!own) set('lotSqft', numOf(g(/"(?:lotSize|lotSqFt|lot_sqft|lotAreaValue)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?([\d.]+)/)));
  if (!own) set('year', numOf(g(/"(?:yearBuilt|year_built)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?(1[6-9]\d\d|20\d\d)/)));
  set('stories', numOf(g(/"(?:stories|numStories)"\s*:\s*"?(\d+)/)));
  set('mls', g(/"(?:mlsId|mls_id|mlsNumber)"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?([A-Z]{0,6}\d{5,})/));
  if (!own) { set('mls', g(/"listingId"\s*:\s*\{?\s*"?(?:value)?"?\s*:?\s*"?([A-Z]{0,6}\d{5,})/)); set('dom', domDays(g(/"(?:daysOnMarket|timeOnRedfin|days_on_market|dom)"\s*:\s*"?(\d+)/))); }
  set('hoa', numOf(g(/"(?:hoaDues|monthlyHoaFee|hoa_fee|monthlyHoa)"\s*:\s*"?([\d.]+)/)));
  set('taxesYear', numOf(g(/"(?:taxesDue|taxAnnualAmount|annualTax|taxes)"\s*:\s*"?([\d.]+)/)));
  set('type', dec(g(/"(?:propertyType|homeType|propertyTypeName)"\s*:\s*"([A-Za-z ,\-_]{3,40})"/)).replace(/_/g, ' '));
  set('remarks', dec(g(/"(?:marketingRemark|publicRemarks|description|remarks)"\s*:\s*\{?\s*"?(?:text)?"?\s*:?\s*"((?:[^"\\]|\\.){80,4000})"/)));
  /* price history: Redfin propertyHistory events, Zillow priceHistory, Realtor.com property_history */
  const hist: any[] = []; const seen: Record<string, 1> = {};
  const add = (date: string, ev: string, price: number) => { ev = dec(ev); if (!date || !ev) return; const k = date + ev + price; if (seen[k]) return; seen[k] = 1; hist.push({ date, event: ev, price: price || 0 }); };
  let m; if (!own) {   /* Redfin's own table is the whole history */
  const rx1 = /"eventDescription"\s*:\s*"([^"]{2,60})"[^{}]{0,400}?"price"\s*:\s*(\d+)[^{}]{0,400}?"eventDate"\s*:\s*(\d{12,13})/g;
  while ((m = rx1.exec(u))) add(new Date(+m[3]).toISOString().slice(0, 10), m[1], +m[2]);
  const rx1b = /"price"\s*:\s*(\d+)[^{}]{0,400}?"eventDescription"\s*:\s*"([^"]{2,60})"[^{}]{0,400}?"eventDate"\s*:\s*(\d{12,13})/g;
  while ((m = rx1b.exec(u))) add(new Date(+m[3]).toISOString().slice(0, 10), m[2], +m[1]);
  const rx2 = /"date"\s*:\s*"(\d{4}-\d\d-\d\d)"[^{}]{0,300}?"event"\s*:\s*"([^"]{2,60})"[^{}]{0,300}?"price"\s*:\s*(\d+)/g;
  while ((m = rx2.exec(u))) add(m[1], m[2], +m[3]);
  const rx3 = /"date"\s*:\s*"(\d{4}-\d\d-\d\d)[^"]*"[^{}]{0,300}?"event_name"\s*:\s*"([^"]{2,60})"[^{}]{0,300}?"price"\s*:\s*(\d+)/g;
  while ((m = rx3.exec(u))) add(m[1], m[2], +m[3]);
  }
  if (hist.length) d.history = hist.sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 25);
  /* 3. plain text on the page (fallback) */
  const text = dec(ownText(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/[\r\n]+/g, ' ').replace(/<\/?(?:div|p|li|ul|h[1-6]|section|tr|td|br|button|a)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))).slice(0, 200000);
  const tx = (re: RegExp) => { const mm = text.match(re); return mm ? mm[1] : ''; };
  set('year', numOf(tx(/(?:Year Built|Built in)\s*:?\s*(1[6-9]\d\d|20\d\d)/i)));
  set('lotSqft', numOf(tx(/Lot Size\s*:?\s*([\d,]+)\s*(?:sq|square)/i)));
  set('lotAcres', numOf(tx(/Lot Size\s*:?\s*([\d.]+)\s*acres?/i)));
  if (!own) set('heat', dec(tx(/Heating(?: Type| Fuel)?\s*:?\s*([A-Za-z ,\/\-]{3,50}?)(?=\s(?:Cooling|Heating|Water|Sewer|Basement|Parking|Zoning|Lot|Year|Tax|Roof|Exterior|Flooring|Appliances|Laundry|Interior|Utilities|Construction|HOA|Stories|$))/i)));
  if (!own) set('cooling', dec(tx(/Cooling(?: Type)?\s*:?\s*([A-Za-z ,\/\-]{3,40}?)(?=\s(?:Cooling|Heating|Water|Sewer|Basement|Parking|Zoning|Lot|Year|Tax|Roof|Exterior|Flooring|Appliances|Laundry|Interior|Utilities|Construction|HOA|Stories|$))/i)));
  set('basement', dec(tx(/Basement(?: Type)?\s*:?\s*(Partially Finished|Partial(?:ly)? Finished|Full(?:y)? Finished|Unfinished|Finished|Partial|Full|None)/i)));
  set('zoning', dec(tx(/Zoning\s*:?\s*([A-Z0-9\-]{2,10})/)));
  set('units', numOf(tx(/(?:Number of Units|# of Units|Units)\s*(?:Total)?\s*:?\s*(\d{1,2})\b/i)));
  set('taxesYear', numOf(tx(/(?:Tax Annual Amount|Annual Tax|Taxes)\s*:?\s*\$\s?([\d,]{3,})/i)));
  set('hoa', numOf(tx(/HOA(?: Dues| Fee)?\s*:?\s*\$\s?([\d,]+)\s*\/?\s*(?:mo|month)/i)));
  if (!d.remarks) { const r = tx(/(?:About this home|Property Description|Description|Overview)\s+(.{120,3000}?)(?=\s(?:Show more|Read more|Show less|Listed by|Property details|Home facts)\b)/i); if (r) d.remarks = r; }
  return d;
}

/* ── the listing's own photos (same picker as the app's listingPhotos in tools/v6949_scout.js) ── */
function listingPhotos(html: string, url: string): string[] {
  if (!html) return [];
  const u = String(html).replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/\\\\"/g, '"').replace(/\\"/g, '"').replace(/&amp;/g, '&');
  const BAD = /maps\.googleapis|staticmap|streetview|\/logo|logo[._-]|icon|avatar|headshot|agent[_-]?photo|sprite|\.svg|\.gif|placeholder|no[_-]?photo/i;
  const ok = (x: string) => /^https:\/\/[^\s"'<>]+$/.test(x) && !BAD.test(x) && (/\.(jpe?g|webp|png)(\?|$)/i.test(x) || /zillowstatic|rdcpix|cdn-redfin/i.test(x));
  const fam = (x: string) => { let m;
    if ((m = x.match(/zillowstatic\.com\/fp\/([a-f0-9]{16,})/i))) return { k: 'z' + m[1], f: 'z', s: +((x.match(/(?:cc_ft_|within_)(\d+)/) || [])[1] || 0) };
    if ((m = x.match(/cdn-redfin\.com\/photo\/\d+\/([a-z]+)\/\d+\/([A-Za-z0-9]+)_(\d+)/i))) return { k: 'r' + m[2] + '_' + m[3], f: 'r' + m[2], s: /bigphoto/i.test(m[1]) ? 3 : /mbpaddedwide|islphoto/i.test(m[1]) ? 2 : 1 };
    if ((m = x.match(/rdcpix\.com\/([a-f0-9]{8,})l-m(\d+)/i))) return { k: 'c' + m[1] + m[2], f: 'c' + m[1], s: /od|w1024|w1280|w2048/i.test(x) ? 2 : 1 };
    return { k: x.split('?')[0], f: '', s: 0 }; };
  let og = ''; const mm = u.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]*content=["']([^"']+)/i) || u.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)/i);
  if (mm) og = mm[1];
  let cand: string[] = [];
  const re = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(String(html)))) { let j; try { j = JSON.parse(m[1].trim()); } catch { continue; }
    (function w(o: any, d: number) { if (!o || typeof o !== 'object' || d > 10) return;
      if (/Residence|House|Apartment|SingleFamily|Product|RealEstateListing|Accommodation|Place/i.test(String(o['@type'] || ''))) [o.image, o.photo, o.photos].forEach((v) => { (Array.isArray(v) ? v : [v]).forEach((x) => { const s = typeof x === 'string' ? x : x && (x.contentUrl || x.url); if (typeof s === 'string') cand.push(s); }); });
      for (const k in o) w(o[k], d + 1); })(j, 0); }
  const zs = /"(?:responsivePhotos|originalPhotos|photos|mediaPhotos)"\s*:\s*\[/g; let zm; let zset: string[] | null = null;
  if (/zillow/i.test(url) || /zillowstatic/.test(u)) while ((zm = zs.exec(u))) {
    let i = zm.index + zm[0].length, dep = 1; const end = Math.min(u.length, i + 600000);
    for (; i < end && dep; i++) { const ch = u.charCodeAt(i); if (ch === 91) dep++; else if (ch === 93) dep--; }
    const seg = u.slice(zm.index, i), zr = /https:\/\/photos\.zillowstatic\.com\/fp\/[a-f0-9]{16,}-[a-z_0-9]+\.(?:jpe?g|webp)/gi; let zx; const got: string[] = [];
    while ((zx = zr.exec(seg))) got.push(zx[0]);
    if (got.length && (!zset || got.length > zset.length)) zset = got;
  }
  if (zset) cand = cand.concat(zset);
  if (/redfin|rdcpix|realtor|rdc\./i.test(url + og)) { const ar = /https:\/\/[a-z0-9.-]*(?:cdn-redfin\.com\/photo|rdcpix\.com)\/[^\s"'<>\\]+/gi; let ax; while ((ax = ar.exec(u))) cand.push(ax[0]); }
  const ogF = og ? fam(og).f : '', keep: Record<string, any> = {}, order: string[] = [];
  [og].concat(cand).forEach((x0) => {
    const x = String(x0 || '').trim().replace(/^\/\//, 'https://').replace(/^http:/, 'https:'); if (!ok(x)) return;
    const F = fam(x);
    if (F.f && ogF && F.f.charAt(0) === ogF.charAt(0) && F.f !== ogF && F.f.charAt(0) !== 'z') return;
    if (F.f === 'z' && zset && zset.length && x !== og && zset.indexOf(x) < 0 && !zset.some((y) => fam(y).k === F.k)) return;
    if (F.s > 1536) return;
    if (!keep[F.k]) { keep[F.k] = x; order.push(F.k); keep[F.k + '#'] = F.s; }
    else if (F.s > keep[F.k + '#'] && F.s <= 1536) { keep[F.k] = x; keep[F.k + '#'] = F.s; }
  });
  return order.map((k) => keep[k]).slice(0, 40);
}

/* ── one listing photo passed through, so the app can keep a copy for no signal (photo sites only, nothing kept here) ── */
async function photo(u: string) {
  if (!photoAllowed(u)) return new Response('Only listing photos', { status: 400, headers: CORS });
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(u, { redirect: 'manual', headers: { 'User-Agent': UA, 'Accept': 'image/avif,image/webp,image/jpeg,image/*' }, signal: c.signal });
    const ct = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\//i.test(ct)) return new Response('Not a photo', { status: 502, headers: CORS });
    const len = +(r.headers.get('content-length') || 0); if (len > 12000000) return new Response('Too big', { status: 413, headers: CORS });
    const b = await r.arrayBuffer(); if (b.byteLength > 12000000) return new Response('Too big', { status: 413, headers: CORS });
    return new Response(b, { status: 200, headers: { ...CORS, 'Content-Type': ct, 'Cache-Control': 'public, max-age=86400' } });
  } catch { return new Response('Photo site did not answer', { status: 504, headers: CORS }); } finally { clearTimeout(t); }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
  if (req.method === 'GET') { const im = new URL(req.url).searchParams.get('img'); if (im) return photo(im); }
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
    price: (dec(meta(html, 'og:description') + ' ' + title).match(/\$[\d,]{4,}/) || [''])[0], details: det, photos: (() => { try { return listingPhotos(html, cur); } catch { return []; } })() });
});

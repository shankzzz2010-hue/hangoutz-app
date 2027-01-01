"""The address a venue gives on its own website (ADR-095): postal codes and the words just before them.

Reads the page we hold for a place, then at most two of its own contact or location pages. Follows
robots.txt, says who it is, and never reads social networks, booking sites, Shaw or Golden Village."""
import concurrent.futures as cf, html, json, re, time, urllib.error, urllib.parse as up, urllib.request, urllib.robotparser

WHO = 'HangoutzBot/1.0 (+https://hangoutz.pages.dev/about)'
SKIP = re.compile(r'(facebook|instagram|linktr|tiktok|twitter|youtube|google|goo\.gl|bit\.ly|tripadvisor|foursquare|'
                  r'eventbrite|klook|chope|quandoo|sevenrooms|grab|foodpanda|deliveroo|shaw\.sg|shaw\.com|gv\.com|whatsapp|wa\.me|(^|\.)t\.me)')
MORE = re.compile(r'location|outlet|contact|branch|find-?us|visit|store|getting-here|about', re.I)
CODE = re.compile(r'(?:Singapore|S(?:\'?pore)?)[\s,:\-]*[\(\[]?\s*S?\s*(\d{6})(?!\d)|"postalCode"\s*:\s*"(?:S|Singapore)?\s*(\d{6})"', re.I)


def get(url, robots):
    p = up.urlsplit(url)
    if p.netloc not in robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(f'{p.scheme}://{p.netloc}/robots.txt', headers={'User-Agent': WHO})
            with urllib.request.urlopen(req, timeout=8) as r:
                rp.parse(r.read(200_000).decode('utf-8', 'ignore').splitlines())
        except urllib.error.HTTPError as e:
            rp.disallow_all = e.code in (401, 403)
            rp.allow_all = not rp.disallow_all
        except Exception:
            rp.disallow_all = True
        robots[p.netloc] = rp
    if not robots[p.netloc].can_fetch(WHO, url):
        return ''
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': WHO, 'Accept': 'text/html'}), timeout=10) as r:
        if 'html' not in (r.headers.get('content-type') or ''):
            return ''
        return r.read(1_500_000).decode(r.headers.get_content_charset() or 'utf-8', 'ignore')


def codes(page):
    ld = ' '.join(re.findall(r'<script[^>]*ld\+json[^>]*>(.*?)</script>', page, re.S | re.I))
    text = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style|noscript)\b.*?</\1>', ' ', page, flags=re.S | re.I)))
    out = {}
    for t in (re.sub(r'\s+', ' ', text), re.sub(r'\s+', ' ', ld)):
        for m in CODE.finditer(t):
            out.setdefault(m[1] or m[2], t[max(0, m.start() - 110):m.start()].strip())
    return out


SHUT = re.compile(r"(permanently closed|closed (?:down )?(?:permanently|for good)|(?:has|have) (?:now )?(?:closed|ceased)|ceased operations?|"
                  r"last day of (?:operations?|business|service)|closing (?:our|its) doors|no longer (?:in operation|operating))", re.I)


def goodbye(page):
    text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style|noscript)\b.*?</\1>', ' ', page, flags=re.S | re.I))))
    m = SHUT.search(text)
    return text[max(0, m.start() - 90):m.end() + 90].strip() if m else ''


def one(url):
    robots, found, end, shut = {}, {}, time.time() + 60, ''
    try:
        page = get(url, robots)
        found = codes(page)
        shut = goodbye(page)
        # A few codes on the front page may be only the footer: a chain keeps its outlets on a page of their own.
        if len(found) < 40:
            home = up.urlsplit(url).netloc
            links = dict.fromkeys(up.urljoin(url, html.unescape(h)).split('#')[0] for h in re.findall(r'<a[^>]+href=["\']([^"\']+)', page))
            for u in [u for u in links if u.startswith('http') and up.urlsplit(u).netloc == home and MORE.search(up.urlsplit(u).path)][:4]:
                if time.time() > end:
                    break
                time.sleep(1)
                found.update(codes(get(u, robots)))
    except Exception as e:
        return {'error': type(e).__name__}
    return {'codes': dict(list(found.items())[:500]), **({'shut': shut} if shut else {})}


def hours(page):
    """The hours a page states for search engines (schema.org), each with the name and postal code beside them."""
    out = []

    def walk(x):
        if isinstance(x, list):
            for y in x[:600]:
                walk(y)
        elif isinstance(x, dict):
            spec, text = x.get('openingHoursSpecification'), x.get('openingHours')
            if spec or text:
                at = x.get('address')
                at = at if isinstance(at, dict) else {'streetAddress': at if isinstance(at, str) else ''}
                out.append({'name': str(x.get('name') or '')[:120], 'type': str(x.get('@type') or '')[:60],
                            'post': str(at.get('postalCode') or '')[:12], 'street': str(at.get('streetAddress') or '')[:160],
                            'spec': spec, 'text': text})
            for v in x.values():
                walk(v)

    for raw in re.findall(r'<script[^>]*ld\+json[^>]*>(.*?)</script>', page, re.S | re.I):
        try:
            walk(json.loads(html.unescape(raw.strip()) if '&quot;' in raw else raw.strip(), strict=False))
        except (ValueError, RecursionError):
            pass
    return out[:300]


def one_hours(url):
    robots, end = {}, time.time() + 40
    try:
        page = get(url, robots)
        found = hours(page)
        if not found:
            home = up.urlsplit(url).netloc
            links = dict.fromkeys(up.urljoin(url, html.unescape(h)).split('#')[0] for h in re.findall(r'<a[^>]+href=["\']([^"\']+)', page))
            for u in [u for u in links if u.startswith('http') and up.urlsplit(u).netloc == home and MORE.search(up.urlsplit(u).path)][:2]:
                if time.time() > end or found:
                    break
                time.sleep(1)
                found = hours(get(u, robots))
    except Exception as e:
        return {'error': type(e).__name__}
    return {'hours': found} if found else {}


def read(places, one=one):
    urls = sorted({p['website'] for p in places if (p['website'] or '').startswith('http') and not SKIP.search(up.urlsplit(p['website']).netloc.lower())})
    # One site is one queue, so nobody is asked twice at the same moment.
    sites = {}
    for u in urls:
        sites.setdefault(up.urlsplit(u).netloc.lower(), []).append(u)
    out = {}

    def site(us):
        for u in us[:40]:
            out[u] = one(u)
            time.sleep(1)

    with cf.ThreadPoolExecutor(48) as ex:
        for i, _ in enumerate(ex.map(site, sites.values())):
            if i % 500 == 0:
                print(i, 'of', len(sites), 'sites', flush=True)
    print(len(urls), 'pages', sum(bool(v.get('codes') or v.get('hours')) for v in out.values()), 'with an answer',
          sum('error' in v for v in out.values()), 'did not answer')
    return out

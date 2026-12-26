#!/usr/bin/env python3
"""Turns the geocoded second list (2026-12-17) into data/curated/places-2.tsv for
scripts/build-curated-places.mts, and lists what could not be pinned in places-2-not-found.tsv.

    python3 -I scripts/classify-places-2.py <geocoded.json> <live-place-names.json>

geocoded.json comes from running data/curated/places-2-input.txt through the app's own location
search (OneMap). Descriptions are short neutral facts: what kind of place it is and which list it
came from, nothing else. Age rules are only stated where they are certain (casinos: 21 and over by
law; cinemas: IMDA ratings), and otherwise phrased as "check before you book". Casinos are
adults_only, which hides them from people under 18 in the app.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
geo = json.load(open(sys.argv[1]))
live = {re.sub(r'[^a-z0-9]', '', n.lower()) for n in json.load(open(sys.argv[2]))}

# Rows that turned out to repeat something already in the app or in this list.
SKIP = {
    'Changi Chapel and Museum', 'Mount Faber and Southern Ridges', 'Jubilee Park @ Fort Canning Park',
    'Changi Beach', 'Bulim Park net playground', 'Woodlands Waterfront Park jetty', 'Japanese Garden',
    # A pop-up (temporary), and too vague to pin
    'Sci-Fi Pop-up Library', 'Dawson',
    # Believed closed; and an island you need a permit to land on, so not "free to visit"
    'Orto', 'Raffles Lighthouse',
}
# OneMap returned a different building with a similar name: checked by eye, left out rather than pinned wrongly.
WRONG = {
    'Farrer Park', 'Geylang Serai', "Methodist Girls' School", 'Raffles Place', 'Tan Tock Seng Hospital',
    'Admiralty Park', 'Choa Chu Kang Park', 'Katong Park', 'Marsiling Park', 'Pasir Ris Park', 'Punggol Park',
    'Sembawang Park', 'Yishun Park', 'Henry Park', 'Jurong Stadium', 'Library@Botanic Gardens',
}
ADDRESS = {'Jalan Besar Stadium': '100 Tyrwhitt Road'}

SOURCES = {
    'HC': 'NEA via data.gov.sg', 'PK': 'NParks via data.gov.sg', 'NP': 'NParks via data.gov.sg',
    'TG': 'NParks via data.gov.sg', 'HS': 'NHB Historic Sites via data.gov.sg',
    'FR': 'TheSmartLocal (free things to do)', 'LB': 'National Library Board',
    'SP': 'SportSG via data.gov.sg', 'ST': 'TheSmartLocal (study spots)',
    'LN': 'TheSmartLocal (late-night spots)', 'YS': 'TheSmartLocal (budget third spaces)',
    'PS': 'TheSmartLocal (24 public spaces, June 2026)', 'RD': 'r/askSingapore suggestions',
    'TA': 'Tripadvisor (Fun Activities & Games list)',
}

def has(name, *words):
    n = name.lower()
    return any(w in n for w in words)

KIDS = ('playground', 'kids', 'kidz', 'children', 'pororo', 'tayo', 'polliwogs', 'kiztopia', 'playkeroo',
        'fidgets', 'amazonia', 'joy of toys', 'nestopia', 'buds by', 'explorerkid', 'wan to play', 'okdodoo',
        'diggersite', 'dinoventure', "little bear", 'play! by', 'littlez', 'pixie loft', 'little climbing',
        'discovery slides', 't-play', 't play', 'go bambini', 'nekoland', 'amazing castle', 'curiosity cove',
        'waka waka', 'kidztopia', 'spout 360')
RISKY = ('kart', 'kf1', 'hyperdrive', 'drift', 'luge', 'gx5', 'trapeze', 'axe ', 'axe factor', 'paintball',
         'skirmish', 'laser', 'tag team', 'bubble', 'ammotastic', 'racers')
ESCAPE = ('escape', 'mystery', 'sherlock', 'puzzle', 'hidden gamification', 'lockdown', 'trapped', 'xcape',
          'roomraider', 'x-scap8', 'lost sg', 'great detective', 'fragment room', 'white rabbit',
          'tiny rabbit', 'challenge cube', 'freeing')
VR = ('vr', 'virtual', 'hologate', 'sandbox', 'zero latency', 'overworld', 'headrock', 'v-room')
SPORTY = ('climb', 'boulder', 'trampoline', 'bounce', 'airzone', 'superpark', 'skate', 'padel', 'golf', 'cricket',
          'polo', 'recreation club', 'rink', 'ice world', 'yard acrobatics', 'gymkraft', 'proactiv', 'clip ',
          'houbii', 'kinetics', 'trifecta', 'sportainment')
CRAFT = ('pottery', 'potter', 'art ', 'studio', 'craft', 'tuft', 'scent', 'leather', 'terrarium', 'beads',
         'kintsugi', 'paint', 'makeso', 'loom', 'build-a-brick', 'concrete', 'printmaking', 'makerspace',
         'graffiti', 'workshop', 'sip', 'canvas', 'jamming', 'boulevart', 'motion art', 'photopia', 'palfie',
         'photowalks', 'art nooq', 'artz', 'artify', 'lazo', 'pei lin', 'dream art', 'inspired arts',
         'maison 21g', 'room to imagine', 'artist tique')
CINEMA = ('theatre', 'gold class', 'projector', 'sinema', 'cinematics', 'xd theatre')
GAMES = ('bowl', 'billiard', 'cue ', 'cue guru', 'poolball', 'darts', 'timezone', 'cow play', 'me games',
         'entertainment deck', 'ton amusement', 'carnival', 'fight comic', '4play', 'lava', 'triggered',
         'funempire', 'clique', 'mahjong', 'blitzminis', 'rogue trader', 'hammerhouse', 'me cafe',
         'mind cafe', '2 degree', 'skylightz', 'otah', 'side quest', 'experience point')

def classify(kind, name):
    """category, price_band, indoor, adults_only, tags, description"""
    if kind == 'HC':
        return 'hawker', 1, 0, 0, 'hawker,under_10', 'Hawker centre listed by the National Environment Agency.'
    if kind == 'PK':
        what = 'Nature reserve' if has(name, 'reserve') else 'Park'
        return 'outdoor', 0, 0, 0, 'free', f'{what} managed by NParks.'
    if kind == 'NP':
        return ('outdoor', 0, 0, 0, 'free', 'Nature playground by NParks, made for children to explore and '
                'play outdoors. Young children should have an adult with them.')
    if kind == 'TG':
        return 'outdoor', 0, 0, 0, 'free', 'Therapeutic garden by NParks, designed as a calm place to rest.'
    if kind == 'HS':
        return ('other', 0, 0, 0, 'free', 'Historic site marked by the National Heritage Board. Some are '
                'working schools, hospitals or private buildings, so you may only be able to see them from outside.')
    if kind == 'LB':
        return 'other', 0, 1, 0, 'free,rainy_day', 'Public library run by the National Library Board.'
    if kind == 'SP':
        if name == 'Padang':
            return 'outdoor', 0, 0, 0, 'free', 'Historic open field in the Civic District, used for sport and national events.'
        if has(name, 'swimming', 'aquatic'):
            return ('sport', 1, 0, 0, 'under_10', 'Public swimming complex listed by Sport Singapore. Young '
                    'children must be with an adult; check the pool rules before you go.')
        return 'sport', 1, 0, 0, 'under_10', 'Sports facility listed by Sport Singapore. Book through ActiveSG.'
    if kind == 'ST':
        return 'other', 0, 1, 0, 'free,rainy_day', 'Free place to study or sit, listed by TheSmartLocal.'
    if kind == 'LN':
        return 'cafe', 1, 1, 0, 'supper', 'Late-night spot for studying or supper, listed by TheSmartLocal.'
    if kind == 'YS':
        if has(name, 'library'):
            return 'other', 0, 1, 0, 'free,hidden_gem', 'Small community library, free to browse, listed by TheSmartLocal.'
        if has(name, 'third place'):
            return 'other', 2, 1, 0, 'rainy_day', 'Games hangout, listed by TheSmartLocal among budget third spaces.'
        return 'other', 0, 1, 0, 'free,hidden_gem', 'Free third space to drop into, listed by TheSmartLocal.'
    if kind == 'PS':
        return 'other', 0, 0, 0, 'free', 'Free public space to sit and hang out, listed by TheSmartLocal (June 2026).'
    if kind == 'FR':
        if has(name, 'mustafa'):
            return 'shopping', 1, 1, 0, 'supper', 'Large department store in Little India, listed by TheSmartLocal.'
        if has(name, 'gallery', 'museum', 'lighthouse', 'murals', 'kampong'):
            return 'museum' if has(name, 'gallery') else 'other', 0, 0, 0, 'free', 'Free to visit, listed by TheSmartLocal.'
        return 'outdoor', 0, 0, 0, 'free', 'Free to visit, listed by TheSmartLocal.'
    if kind == 'RD':
        if has(name, 'museum'):
            return 'museum', 3, 1, 0, 'rainy_day', 'Natural history museum at NUS. Suggested on r/askSingapore as a calm place to spend an afternoon.'
        if has(name, 'jewel'):
            return 'shopping', 0, 1, 0, 'rainy_day', 'Indoor garden and waterfall at Changi Airport. Suggested on r/askSingapore.'
        return 'outdoor', 0, 0, 0, 'free', 'Suggested on r/askSingapore as a quiet place to unwind.'
    # Tripadvisor activity venues
    if has(name, 'casino'):
        return ('other', 3, 1, 1, '', 'Casino. By law, entry is only for people aged 21 and over, and '
                'Singapore citizens and permanent residents pay an entry levy.')
    if has(name, 'comedy'):
        return ('other', 3, 1, 0, '', 'Comedy club. Some shows are rated for adults only, so check the '
                'show’s age rating before you book.')
    if has(name, *CINEMA):
        return 'other', 2, 1, 0, 'rainy_day', 'Cinema. Films carry IMDA age ratings, so check the rating before you book.'
    if has(name, 'playground', "children's garden"):
        return ('outdoor', 0, 0, 0, 'free', 'Free outdoor playground made for children; young children should '
                'have an adult with them.')
    if has(name, *KIDS):
        return ('other', 2, 1, 0, 'rainy_day', 'Play space made for young children, who usually need an adult '
                'with them.')
    if has(name, *RISKY):
        return ('sport', 3, 0, 0, '', 'Active, higher-risk activity. Minimum age, height or weight rules '
                'usually apply, so check before you book.')
    if has(name, *ESCAPE):
        return ('other', 3, 1, 0, 'rainy_day', 'Escape room or puzzle game. Younger players may need an adult '
                'with them; check the age rules before you book.')
    if re.search(r'\bvr\b', name.lower()) or has(name, *VR[1:]):
        return ('other', 3, 1, 0, 'rainy_day', 'Virtual reality games. Headsets come with minimum age '
                'guidelines, so check before you book.')
    if has(name, *SPORTY):
        if has(name, 'cricket club', 'recreation club', 'polo'):
            return 'sport', 4, 0, 0, '', 'Members’ club; most facilities are for members and their guests.'
        return 'sport', 2, 1, 0, '', 'Sports and activity venue. Some activities have minimum ages, so check before you book.'
    if has(name, 'cat '):
        return 'cafe', 2, 1, 0, 'rainy_day', 'Cat café. Some cat cafés set a minimum age for children, so check before you go.'
    if has(name, *CRAFT):
        return 'workshop', 3, 1, 0, 'rainy_day', 'Hands-on art or craft studio; book a session. Some sessions have minimum ages.'
    if has(name, 'flight', 'wings', 'a320', 'changi experience', 'slide @ t3'):
        return 'other', 3, 1, 0, 'rainy_day', 'Flight or aviation experience. Some have minimum ages or heights.'
    if has(name, *GAMES):
        return 'other', 2, 1, 0, 'rainy_day', 'Games venue for bowling, billiards, darts, arcade or board games.'
    return 'other', 2, 0, 0, '', 'Activity listed in Tripadvisor’s Fun Activities & Games for Singapore.'

norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
out, missing, seen = [], [], set()
for g in geo:
    name, kind, hit = g['name'], g['kind'], g['hit']
    if name in SKIP or norm(name) in live or norm(name) in seen:
        continue
    seen.add(norm(name))
    if hit and name in WRONG:
        missing.append((name, 'OneMap only found a different place with a similar name'))
        continue
    if not hit:
        missing.append((name, 'not found in OneMap' if kind != 'TA' else 'no address: OneMap only knows buildings, not the shops inside'))
        continue
    cat, band, indoor, adults, tags, desc = classify(kind, name)
    # A street address from the list is kept as written (OneMap's version can carry another tenant's name);
    # otherwise OneMap's address, or the place's own name for parks and historic-site markers.
    if name in ADDRESS:
        address = ADDRESS[name]
    elif g['how'] == 'address':
        address = g['addr']
    elif hit['address'] and hit['address'] != 'NIL' and not hit['address'].startswith('H.S. Of'):
        # OneMap writes "<block> <road> <building> Singapore <postal>": keep the street and postal code only.
        sp = lambda t: re.sub(r'\s+', ' ', t).strip()
        address = sp(sp(hit['address']).replace(sp(hit['name']), ' '))
        if address == f"Singapore {hit.get('postalCode')}" or not address:
            address = hit['name']
    else:
        address = g['addr'] or name
    out.append([name, cat, desc, address, hit.get('postalCode') or '', str(hit['lat']), str(hit['lng']),
                str(band), str(indoor), str(adults), tags, SOURCES[kind]])

head = ['name', 'category', 'description', 'address', 'postal', 'lat', 'lng', 'price_band', 'indoor',
        'adults_only', 'tags', 'source']
with open(ROOT / 'data/curated/places-2.tsv', 'w') as f:
    f.write('\t'.join(head) + '\n')
    for r in out:
        f.write('\t'.join(c.replace('\t', ' ') for c in r) + '\n')
with open(ROOT / 'data/curated/places-2-not-found.tsv', 'w') as f:
    f.write('name\treason\n')
    for n, why in missing:
        f.write(f'{n}\t{why}\n')
print(f'{len(out)} places, {len(missing)} not found')

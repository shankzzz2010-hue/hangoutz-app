import { sgStartOfDay } from './time';
import { atSgTime, parseTime } from './timeline';

/**
 * Reads a one-line plan like "Anyone free for supper at Lau Pa Sat this Friday?" into an
 * activity, a place from the catalogue and a Singapore time. It only ever proposes: the composer
 * shows what it understood and nothing is created until the person confirms (ADR-051).
 * Deliberately simple rules, no model and nothing sent anywhere.
 */
export type ParsedPlan = {
  /** "Supper", "Bowling"... or null when no known activity was found. */
  activity: string | null;
  /** A catalogue place named in the text (longest match wins). */
  place: { id: string; name: string } | null;
  /** ISO instant in Singapore time, or null when no day or time was given. */
  startsAt: string | null;
  /** True when a day was given without a time and one was assumed from the activity. */
  timeGuessed: boolean;
  /** A title for the plan, up to 60 characters. */
  title: string;
  /** Spontaneous if it is today or within a few hours. */
  spontaneous: boolean;
};

// Activity words and the time of day they usually mean (minutes after midnight).
const ACTIVITIES: [RegExp, string, number][] = [
  [/\bsupper\b/, 'Supper', 22 * 60],
  [/\bdinner\b/, 'Dinner', 19 * 60],
  [/\blunch\b/, 'Lunch', 12 * 60 + 30],
  [/\bbrunch\b/, 'Brunch', 11 * 60],
  [/\bbreakfast\b/, 'Breakfast', 9 * 60],
  [/\b(coffee|kopi|cafe)\b/, 'Coffee', 15 * 60],
  [/\b(bubble tea|boba)\b/, 'Bubble tea', 16 * 60],
  [/\bbowling\b/, 'Bowling', 19 * 60],
  [/\b(climbing|bouldering)\b/, 'Climbing', 19 * 60],
  [/\b(movie|movies|film|cinema)\b/, 'Movie', 20 * 60],
  [/\b(cycling|cycle|bike ride|biking)\b/, 'Cycling', 8 * 60],
  [/\b(karaoke|ktv)\b/, 'Karaoke', 20 * 60],
  [/\bboard ?games?\b/, 'Board games', 15 * 60],
  [/\bbadminton\b/, 'Badminton', 19 * 60],
  [/\b(basketball|bball)\b/, 'Basketball', 17 * 60],
  [/\b(football|soccer|futsal)\b/, 'Football', 18 * 60],
  [/\b(swim|swimming)\b/, 'Swimming', 9 * 60],
  [/\b(hike|hiking|trail)\b/, 'Hike', 8 * 60],
  [/\b(run|running|jog)\b/, 'Run', 7 * 60],
  [/\bgym\b/, 'Gym', 18 * 60],
  [/\bpicnic\b/, 'Picnic', 16 * 60],
  [/\b(study|studying|revision|mug)\b/, 'Study session', 14 * 60],
  [/\b(museum|exhibition|gallery)\b/, 'Museum trip', 14 * 60],
  [/\bshopping\b/, 'Shopping', 14 * 60],
  [/\b(drinks|bar)\b/, 'Drinks', 21 * 60],
  [/\b(pottery|workshop|craft)\b/, 'Workshop', 14 * 60],
  [/\b(arcade|games)\b/, 'Arcade', 16 * 60],
  [/\b(beach)\b/, 'Beach', 16 * 60],
  [/\b(hawker|makan|eat|food)\b/, 'Makan', 19 * 60],
];

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const SHORT = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY = 86_400_000;

function sgWeekday(instant: Date): number {
  return new Date(instant.getTime() + 8 * 3_600_000).getUTCDay();
}

export function parsePlan(
  text: string,
  places: readonly { id: string; name: string }[],
  now: number,
): ParsedPlan {
  const raw = text.trim();
  const t = ` ${raw.toLowerCase().replace(/[?!.,]/g, ' ')} `.replace(/\s+/g, ' ');

  // Place: the longest catalogue name that appears whole in the text.
  let place: ParsedPlan['place'] = null;
  for (const p of places) {
    const n = p.name.toLowerCase().replace(/^sample · /, '');
    if (n.length < 4) continue;
    if (t.includes(` ${n} `) || t.includes(` ${n}`)) {
      if (!place || n.length > place.name.length) place = { id: p.id, name: p.name };
    }
  }

  // Activity.
  let activity: string | null = null;
  let usualMinutes: number | null = null;
  for (const [re, label, minutes] of ACTIVITIES) {
    if (re.test(t)) {
      activity = label;
      usualMinutes = minutes;
      break;
    }
  }

  // Day.
  const today = sgStartOfDay(new Date(now));
  let day: Date | null = null;
  if (/\b(tonight|today|later|now|this evening|this afternoon)\b/.test(t)) day = today;
  else if (/\b(tomorrow|tmr|tmrw)\b/.test(t)) day = new Date(today.getTime() + DAY);
  else if (/\bthis weekend\b|\bweekend\b/.test(t)) {
    const wd = sgWeekday(today);
    const toSat = (6 - wd + 7) % 7;
    day = new Date(today.getTime() + (wd === 0 ? 0 : toSat) * DAY);
  } else {
    for (let i = 0; i < 7; i++) {
      const re = new RegExp(`\\b(next )?(${WEEKDAYS[i]}|${SHORT[i]})\\b`);
      const m = re.exec(t);
      if (!m) continue;
      const wd = sgWeekday(today);
      let ahead = (i - wd + 7) % 7;
      if (m[1]) ahead += 7;
      day = new Date(today.getTime() + ahead * DAY);
      break;
    }
  }

  // Time: "7pm", "7:30pm", "19:00", "at 8".
  let minutes: number | null = null;
  const tm = /\b(\d{1,2}(?::\d{2})?\s?(?:am|pm))\b|\b(\d{1,2}:\d{2})\b|\bat (\d{1,2})\b/.exec(t);
  if (tm) {
    if (tm[1] || tm[2]) minutes = parseTime((tm[1] ?? tm[2])!);
    else if (tm[3]) {
      // "at 8": 1 to 6 is afternoon or evening; 7 to 11 follows the activity (dinner at 8 is
      // 8pm, a run at 8 is 8am); 12 to 23 is read as written.
      const h = Number(tm[3]);
      const evening = (usualMinutes ?? 19 * 60) >= 17 * 60;
      if (h >= 1 && h <= 6) minutes = (h + 12) * 60;
      else if (h >= 7 && h <= 11) minutes = (evening ? h + 12 : h) * 60;
      else if (h <= 23) minutes = h * 60;
    }
  }
  if (/\btonight\b|\bthis evening\b/.test(t) && minutes === null) {
    minutes = usualMinutes && usualMinutes >= 17 * 60 ? usualMinutes : 20 * 60;
  }
  if (/\bthis afternoon\b/.test(t) && minutes === null) minutes = 15 * 60;
  if (minutes !== null && day === null) day = today;

  let startsAt: string | null = null;
  let timeGuessed = false;
  if (day) {
    let m = minutes;
    if (m === null) {
      m = usualMinutes ?? 19 * 60;
      timeGuessed = true;
    }
    let at = atSgTime(day, m);
    // "at 8" said at 9pm today means tomorrow; a passed time today moves a day on.
    if (at.getTime() < now - 30 * 60_000) at = new Date(at.getTime() + DAY);
    startsAt = at.toISOString();
  }

  const placeName = place?.name.replace(/^SAMPLE · /, '') ?? null;
  const title = (
    activity && placeName
      ? `${activity} at ${placeName}`
      : (activity ?? (placeName ? `Hang out at ${placeName}` : cleanTitle(raw)))
  ).slice(0, 60);

  const spontaneous =
    !!startsAt &&
    Date.parse(startsAt) - now < 8 * 3_600_000 &&
    Date.parse(startsAt) >= now - 3_600_000;

  return { activity, place, startsAt, timeGuessed, title, spontaneous };
}

/** "anyone free for bowling?" -> "Bowling"; falls back to the text itself, tidied. */
function cleanTitle(raw: string): string {
  const s = raw
    .replace(/^(anyone|who'?s|whos|any1)\s+(free|keen|down|up)\s+(for|to)\s+/i, '')
    .replace(/^(let'?s|lets)\s+/i, '')
    .replace(/[?!]+$/, '')
    .trim();
  return s ? s[0]!.toUpperCase() + s.slice(1) : '';
}

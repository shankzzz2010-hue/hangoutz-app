import { APP_NAME } from '@/lib/config';

import type { LegalSection } from './LegalScreen';

/*
 * DRAFTS, TO BE REVIEWED. Written to match what the code actually does (spec section 14,
 * Singapore PDPA). If the product changes what it collects, update these in the same commit.
 *
 * Structure checked against General Legal's privacy-policy, terms-of-use and cookie-notice
 * templates (CC0; copies and the mapping in docs/legal/). The wording is our own, for Singapore.
 * Text in [square brackets] is for the founder to fill in before launch (docs/legal/README.md).
 */

export const LEGAL_UPDATED = '25 Dec 2026';

export const PRIVACY: LegalSection[] = [
  {
    heading: 'Who we are',
    body: [
      `${APP_NAME} helps people in Singapore find events, volunteering, projects and places, and go with friends. It is run by [LEGAL NAME OF THE PERSON OR ORGANISATION RUNNING THE APP] ("we"). We follow Singapore's Personal Data Protection Act 2012 (PDPA).`,
      'Our Data Protection Officer is [NAME], reachable at [CONTACT EMAIL]. Write to them with any question, request or complaint about your personal data.',
    ],
  },
  {
    heading: 'What we collect',
    body: [
      'Account: your email address (to send sign-in codes), username, display name and the year you were born. We use the year only to tell whether you are under 18; nobody else ever sees it. You can change or delete it. If you told us you were under 18, we keep the year that protection ends, so that changing or deleting your birth year cannot switch it off early.',
      'If you choose to say: your gender and which part of Singapore you live in (a town, never an address). Nobody else sees them. The town is used for "Near you". Your gender is never used to rank or limit suggestions. Change or delete them any time in "Your details". Giving a town here does not switch on meeting halfway with friends: that is a separate choice.',
      'Places, events and kinds of place you mark "Not for me". Only you can see the list. We use it to leave them out and to suggest less of the same. If it changes a plan you make with friends, nobody is told whose choice it was. You can undo any of them.',
      'What you do in the app: your interests, the listings you save, are interested in or track (and your private notes on them), places you heart or mark as visited, your friends and blocks, groups, plans and votes, listings and projects you send in, project applications you send or receive, project updates you post, organisations you register or belong to, and reports you send (only our team sees reports, never with your name).',
      'If you answer "Was it crowded?" after a visit: your answer, the place, the day, and whether it was a weekend. Only you can see your answer. Other people see a count, and only once at least three people say the same. It is in your data export and is deleted with your account.',
      'If you rate a place you have been to: your stars, your comment, and who you chose to show them to. For a place that only Google Maps lists, we keep Google’s id for it and your own words, nothing of Google’s. We also keep whose comments you hid and which you reported.',
      'Drafts: places and events you put together for a plan. Only you can see them.',
      'Which days you open the app while signed in: the date only, no time, screen or device. We use it to count how many people come back. It is deleted with your account, or after 400 days.',
      'How often each listing page is opened and its registration link tapped, as daily totals per listing with no person attached, whether or not you are signed in.',
      'If you vote on a plan from a web link without an account, we store the name you type and a one-way hash of a random token kept in your browser.',
      'We do not collect your contacts, background location, advertising IDs or payment details. "Near me" uses your location only while the app is open, only after you allow it, and it never leaves your device.',
    ],
  },
  {
    heading: 'Why we use it',
    body: [
      'Only to run the app for you: signing you in, showing listings that match your interests, tracking your deadlines and reminders, showing friends what you chose to share, running group plans and project applications, keeping people safe (blocking, reports, age rules), and answering your requests.',
      'We count simple totals (for example, how many listings were saved or how many projects got applications) to see whether the app helps. We do not sell personal data, show ads or use third-party trackers.',
      'By creating an account you consent to this use. You can withdraw consent at any time by deleting your account; we then stop using your data as described below.',
    ],
  },
  {
    heading: 'Who can see what',
    body: [
      'There are no public profiles. People find you only by typing your exact username.',
      'Your hearts and visits are visible to accepted friends, unless you make them private. Listings you save or are interested in are visible to accepted friends only if you allow it: on by default for adults, off by default for under-18s. What you register or apply for elsewhere, and your notes, are never shared.',
      'Your rating and comment on a place are for friends unless you choose Everyone. Then people you do not know see them from "A Hangoutz user", with the month and nothing else about you. Nobody can reply. An average appears only once five people have rated a place. A comment that three people report is hidden until our team has looked; the team can see who wrote it, and never tells you who reported it.',
      'Listings you send in show your organiser text, never your name or account. Project applications are seen only by you and the people running that project: they see your display name, username, your message and whether you are under 18, nothing else. People you are accepted by see nothing more about you; you see their "next steps" text.',
      'For safety, in-app project applications only go between people in the same age group (under 18, or 18 and over), unless the project is run by an organisation we have verified.',
      'A photo you add to a place is public. We redraw it on your phone first, which removes where and when it was taken, and check it there for nudity. We never show who added it. You can take it down at any time, and other people can report it.',
      'Plans are visible to the people invited and to anyone you send the plan link to. A plan you send as a message goes only to the friends you chose: all of them, your close friends, a group, or people you picked one by one. They see how many said yes, not who, and nobody is told who else was asked. It leaves their screen when it starts, or after 24 hours if it has no time. Friends who say yes join the plan and its chat, and can then see each other’s name and picture there.',
      'You can share a plan you made so that anyone signed in can try it. We make a separate copy that holds only the public places in order, how long each took, the time of day, a rough length and budget, and a title, tip or mood if you add one. It never holds your name, friends, group, start point, date, exact times, notes or what you paid. You see the exact copy before it goes up, it only goes up once the day is over, and you can take it down any time. We keep who shared it so you can take it down and we can deal with reports. Nobody else is told, and you see only how many people used it, never who.',
      'When you tell us about somewhere new, our team reads what you wrote and may add the place to Hangoutz. They see your name only if you ask us to show it, and then it reads “Found by” you. If you are under 18, or gave no age, only your friends see that. When a search or a plan finds nothing, we may keep the words and a count of how often it happened, never who it was.',
      'Your close friends list is private. Only you can read it, and we never tell anyone that they were added or removed. Someone you unfriend or block leaves the list by themselves.',
      'A pin you drop on a map is saved with that plan and shown to everyone it goes to, so choose a public spot. To name it, OneMap receives the point, without who you are. We do not keep pins you do not use.',
    ],
  },
  {
    heading: 'Who else gets it',
    body: [
      'Our service providers, only to run the app: Supabase (database, sign-in and storage) and [EMAIL PROVIDER] (sign-in emails). They may only use the data to provide their service to us.',
      'AI helps read your request in "Plan with AI". Fixed rules read it first. If they are unsure, the words of the request go to an AI model run by Cloudflare (Workers AI), which only puts them into plain English. We first take out phone numbers, emails, links, block, unit and postal numbers, and your friends’ names, and we do not send who you are. We do not log the text. The AI never picks places, times or prices. Please leave private details out of requests.',
      'To make a plan, Google Maps and OneMap receive what kind of place is wanted, where, and the points to route between. When you ask for a film, we read the cinema’s page for that day on Showfind (showfind.app). None of them are told who you are.',
      'Where you set off from (a town, a station or a postal code) goes to our server apart from your request. We look it up on OneMap, use the point to work out the journeys of that one plan, and drop it. It is not saved, logged, cached or given to an AI model, and a saved plan does not hold it. If you type a town or station for a friend who is coming, it is used the same way, for that plan only, and only you see their journey.',
      'The authorities, if the law requires it. If the app or its operator changes hands, the data may move with it under this same policy, and we will tell you first.',
    ],
  },
  {
    heading: 'Where it is stored',
    body: [
      'Data is stored with Supabase in [CONFIRM REGION, e.g. Singapore (ap-southeast-1)]. If any provider handles data outside Singapore, we require protection comparable to the PDPA.',
    ],
  },
  {
    heading: 'How long we keep it',
    body: [
      'Until you delete it or your account. Exceptions: chat messages are deleted after 90 days; reports about messages 30 days after they are resolved. The days you opened the app are deleted after 400 days. Project applications are deleted with your account, and from the project when the project is deleted.',
    ],
  },
  {
    heading: 'Your choices and rights',
    body: [
      'In Profile you can change your display name and interests, change or delete your birth year, gender and town, undo anything marked "Not for me", edit or delete your ratings and drafts, make your hearts and saved listings private, unfriend or block anyone, withdraw applications and submissions, and delete your account. Deleting your account removes your profile and everything above straight away; your name on other people’s plans becomes "Former member".',
      'Under the PDPA you can ask for a copy of your data and how it was used, and ask us to correct it. Use "Download my data" in the Privacy centre, or write to our Data Protection Officer; we reply within 30 days.',
    ],
  },
  {
    heading: 'Cookies and storage',
    body: [
      'The app stores your sign-in session and your settings on your device so you stay signed in, and plans you have not finished (what you typed, the day and the places, never where you set off from) until you delete them or the day is a week past. We use no advertising or analytics cookies, so there is nothing to opt out of.',
    ],
  },
  {
    heading: 'Young users',
    body: [
      `You must be 13 or older to use ${APP_NAME}. If you are under 18, please check with a parent or guardian. The app is built with younger users in mind: no public profiles, no stranger discovery, saved listings private by default, no direct messages with strangers, and project applications kept within your age group.`,
    ],
  },
  {
    heading: 'Security and changes',
    body: [
      'Data is encrypted in transit and at rest, and every table is protected by access rules tested in our code. No system is perfect: if a breach could harm you, we will tell you and the PDPC as the PDPA requires.',
      'If we change this policy we will update the date above and, for important changes, tell you in the app first.',
    ],
  },
];

export const TERMS: LegalSection[] = [
  {
    heading: 'Using the app',
    body: [
      `By using ${APP_NAME} you agree to these terms and our Privacy Policy. You must be 13 or older; if you are under 18, check with a parent or guardian.`,
    ],
  },
  {
    heading: 'Your account',
    body: [
      'Give a real email address and keep access to it to yourself. You are responsible for what happens on your account. Tell us if you think someone else is using it.',
    ],
  },
  {
    heading: 'Be fair',
    body: [
      'Do not use the app to harass, threaten, scam or spam anyone, to post sexual, hateful or illegal content, to pretend to be someone else, or to send fake listings or projects. Do not scrape the app, break its security or get around blocks and age rules. We may remove content and suspend accounts that do.',
    ],
  },
  {
    heading: 'Listings come from others',
    body: [
      'Listings are written by organisers, by our team or by people who send them in. We check them, but dates, prices and eligibility can change, and we do not run the events. Registration happens on the organiser’s own site and is between you and them. Always confirm details before you go, and use "Report" if something is wrong.',
      '"Verified organiser" means we confirmed that organisation runs the account. It is not an endorsement of their events.',
    ],
  },
  {
    heading: 'Sending in listings and projects',
    body: [
      'Only send in real opportunities, described in your own words, with links you are allowed to share. Do not paste someone else’s text or poster. We may edit, decline or remove anything you send in.',
      'If you run a project, you choose whom to accept and you are responsible for what happens in your project. Keep people safe: meet in public places, never ask for money or personal documents through the app, and follow any rules for working with under-18s.',
    ],
  },
  {
    heading: 'Your content',
    body: [
      'You own what you create. You give us permission to store it and show it to the people you share it with, and, for listings and projects you send in, to publish it in the app. If you send us feedback we may use it freely.',
    ],
  },
  {
    heading: 'Ending things',
    body: [
      'You can delete your account at any time in Profile. We may suspend or close accounts that break these terms. We may change or stop parts of the app; if we close it, we will give notice where we can.',
    ],
  },
  {
    heading: 'The legal bit',
    body: [
      `${APP_NAME} is provided as it is. To the extent Singapore law allows, we are not liable for events or projects run by others, for plans that go wrong, or for indirect losses. Nothing here limits rights you have under Singapore law that cannot be limited.`,
      'We may update these terms; for important changes we will tell you in the app first. These terms are governed by the laws of Singapore, and Singapore courts decide any dispute.',
    ],
  },
];

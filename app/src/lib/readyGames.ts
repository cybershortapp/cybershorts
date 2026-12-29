import AsyncStorage from '@react-native-async-storage/async-storage';

import type { PoolGame } from './extras';
import type { Story } from './types';

/**
 * Games that are always ready (built in, no server needed). Games live only inside attack chains now (Dec 2026):
 * when a story has no game of its own, the chain offers the built-in game that fits its situation best,
 * taking turns so similar chains don't keep showing the same game. Made-up names only.
 */
export const READY: PoolGame[] = [
  { id: 'ready-approve', story_id: '', style: 'approve', headline: 'A real trick used on big companies', data: {
    place: 'Rotterdam, Netherlands',
    real: [{ app: 'MESSAGES', title: 'Mum', body: 'Are you still coming for dinner tonight?' }, { app: 'BANK', title: 'Card payment', body: '£4.20 at the coffee shop' }, { app: 'CALENDAR', title: 'Team meeting', body: 'Starts in 10 minutes' }],
    call: { name: 'Marek from IT', say: "Sorry about all the alerts, there's a glitch on your account. You'll get one more prompt. Just tap Approve and they'll all stop." },
  } },
  { id: 'ready-crack', story_id: '', style: 'crack_meter', headline: 'Make a password nobody can crack', data: { words: ['Teapot', 'Purple', 'Rocket', 'Pickle', 'Lantern', 'Otter', 'Glacier', '42'] } },
  { id: 'ready-scam', story_id: '', style: 'scam_or_legit', headline: 'Messages that copy this kind of attack', data: { items: [
    { from: 'Larkfield Bank', msg: 'We have stopped a payment of £842.10. If this was not you, call our fraud team now on 07700 900461.', scam: true, why: 'Banks never ask you to call a mobile number from a text. Use the number on your card.' },
    { from: 'ParcelPoint', msg: 'Your parcel is held at our depot. Pay the £1.45 redelivery fee by midnight: parcelpoint-redeliver.info', scam: true, why: 'A tiny fee, a deadline and an odd web address are the classic parcel scam.' },
    { from: 'Larkfield Bank app', msg: 'You signed in on a new phone. If this was you, no action needed. Manage devices in the app.', scam: false, why: 'No link, no number, nothing to pay. It points you to the app you already have.' },
    { from: 'IT Support', msg: 'Your mailbox is 98% full and will be closed today. Sign in here to keep your emails: mail-upgrade-portal.com', scam: true, why: 'Real IT teams don\'t close mailboxes with a same-day link to an outside site.' },
  ] } },
  { id: 'ready-flags', story_id: '', style: 'red_flags', headline: 'An email built like the ones in this attack', data: { lines: [
    { text: 'From: Larkfield Bank Security <alerts@larkfie1d-secure.net>', flag: true, why: 'The address swaps an l for a 1 and isn\'t the bank\'s own site.' },
    { text: 'Subject: Your account will be suspended in 2 hours', flag: true, why: 'A tight deadline is there to stop you thinking it through.' },
    { text: 'Dear Customer,', flag: true, why: 'Your real bank knows your name and uses it.' },
    { text: 'We noticed unusual activity on your account this morning.', flag: false, why: '' },
    { text: 'Please confirm your card number and PIN to keep using your account.', flag: true, why: 'No bank ever asks for your PIN, by email or anywhere else.' },
    { text: 'Thank you for banking with us.', flag: false, why: '' },
  ] } },
  { id: 'ready-steps', story_id: '', style: 'order_steps', headline: 'Your details were in a breach like this one', data: {
    ask: 'Your email and password were in this leak. Tap the steps in order.',
    steps: ['Change that password, and anywhere you reused it', 'Turn on two-step sign-in for the account', 'Check recent sign-ins and connected devices', 'Watch for scam emails that mention the breach'],
    why: 'The leaked password is the open door, so you close it first before anything else.',
  } },
  { id: 'ready-hotseat', story_id: '', style: 'hot_seat', headline: 'The help desk call behind attacks like this', data: {
    caller: { name: 'Tomas Brennick', role: 'Finance team' },
    rounds: [
      { say: "Hi, it's Tomas in Finance. I've got a new phone and I'm locked out of my sign-in app. Can you reset it for me?", options: [
        { t: "I'll call you back on the number we have on file for you.", kind: 'good' },
        { t: 'No problem, I\'ve reset it. Set it up on your new phone.', kind: 'bad' },
        { t: 'Sure, just tell me your date of birth first.', kind: 'weak', reply: "It's 14 March 1988. Can we hurry?" },
      ] },
      { say: "I'm about to go into a board meeting and the payroll run is waiting on me. Please, it's urgent.", options: [
        { t: 'Who is your manager?', kind: 'weak', reply: 'Priya Holloway. She will not be happy about this.' },
        { t: 'Urgent requests still go through a call-back. That keeps you safe too.', kind: 'good' },
        { t: 'OK, I\'ll make an exception this time.', kind: 'bad' },
      ] },
      { say: "Fine, just read me the code that comes up on your screen and I'll sort the rest myself.", options: [
        { t: 'Here it is: 482 913.', kind: 'bad' },
        { t: 'What\'s your staff number?', kind: 'weak', reply: 'FN-20417. Now the code, please.' },
        { t: 'I never share codes. I\'m logging this call with security.', kind: 'good' },
      ] },
    ],
    win: 'You kept the caller out. The real Tomas was at his desk the whole time.',
    lose: 'The attackers signed in as Tomas and went straight for the payroll system.',
  } },
  { id: 'ready-patch', story_id: '', style: 'patch_or_panic', headline: 'A serious flaw like this one', data: { questions: [
    { q: 'Your phone says an urgent security update is ready. What do you do?', options: ['Install it today', 'Wait a few months to see if it is safe', 'Ignore it, phones are safe anyway'], answer: 0, why: 'Updates close the holes attackers are already using. Installing soon is the best defence.' },
    { q: 'A pop-up on a website says your phone is infected and to install a cleaner app. What is it?', options: ['A real warning from your phone', 'A scam to get you to install something', 'A message from your mobile network'], answer: 1, why: 'Real updates come from your phone\'s settings, never from a website pop-up.' },
    { q: 'Which device most needs automatic updates turned on?', options: ['Only your laptop', 'Only your phone', 'Every device that connects to the internet'], answer: 2, why: 'Routers, phones, laptops and smart gadgets all get flaws. Automatic updates fix them without you remembering.' },
  ] } },
  { id: 'ready-overshare', story_id: '', style: 'overshare', headline: 'What scammers learn from public posts', data: {
    name: 'Ellie Marchetti', handle: '@ellie.marchetti', job: 'Office manager at Brightwell Logistics',
    bio: { text: 'Proud mum of two, dog mum to Biscuit. Born 12.04.91. Brightwell Logistics family!', what: 'Full date of birth', why: 'Birth dates are used to pass security checks with banks and phone companies.' },
    posts: [
      { emoji: '🐶', caption: 'Biscuit turns 6 today! Best first pet ever', risky: true, what: 'First pet\'s name', why: 'A very common security question answer.' },
      { emoji: '✈️', caption: 'Two weeks in Lisbon from Saturday, house all locked up!', risky: true, what: 'Away dates', why: 'Tells criminals when the house is empty and when a "boss" can\'t be reached.' },
      { emoji: '🎓', caption: 'Throwback to St Aldric\'s High, class of 2009', risky: true, what: 'Old school', why: 'Another common security question.' },
      { emoji: '🪪', caption: 'First day with my new staff pass, look at that photo!', risky: true, what: 'Work badge', why: 'A badge photo helps someone make a fake one or pose as staff.' },
      { emoji: '🌅', caption: 'Lovely sunset walk this evening', risky: false },
      { emoji: '🏡', caption: 'Finally got the keys to 14 Rowan Close!', risky: true, what: 'Home address', why: 'Your address makes fake letters and calls far more convincing.' },
      { emoji: '🍝', caption: 'Homemade pasta night, nailed it', risky: false },
    ],
  } },
];

const byId = (id: string) => READY.find((g) => g.id === id)!;

// built-in games opened in chains lately, newest first, so similar chains take turns
const RECENT_KEY = 'chain-games-recent';
let recent: string[] = [];
AsyncStorage.getItem(RECENT_KEY)
  .then((v) => {
    if (v) recent = JSON.parse(v);
  })
  .catch(() => {});

/** Remember a game style played in a chain. */
export function markChainGame(style: string) {
  recent = [style, ...recent.filter((x) => x !== style)].slice(0, 10);
  AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recent)).catch(() => {});
}

/** The built-in games that fit what happened in this story, best fit first. */
function fits(story: Story): string[] {
  const text = `${story.headline} ${story.technical ?? ''}`.toLowerCase();
  const stages = (story.attack_chain ?? []).map((s) => s.stage);
  const has = (re: RegExp) => re.test(text);
  if (has(/\b(help ?desk|vishing|voice phishing|social engineer\w*|impersonat\w*|posing as|fake it support)\b/)) return ['ready-hotseat', 'ready-approve', 'ready-scam'];
  if (has(/\b(mfa|2fa|multi-factor|two-factor|push notification|prompt bomb\w*|mfa fatigue|sign-in prompt|authenticator|session (cookie|token)s?)\b/)) return ['ready-approve', 'ready-hotseat', 'ready-crack'];
  if (has(/\b(romance|pig.butchering|ceo fraud|business email compromise|identity theft|doxx\w*|osint|investment scam)\b/)) return ['ready-overshare', 'ready-scam', 'ready-flags'];
  if (has(/\b(phish\w*|smish\w*|scam\w*|fake (text|email|message|website|invoice)s?|lookalike|spoof\w*)\b/)) return ['ready-flags', 'ready-scam', 'ready-overshare'];
  if (has(/\b(breach\w*|leak\w*|exposed|stolen data|data theft|customer data)\b/) || stages.includes('Exfiltration')) return ['ready-steps', 'ready-crack', 'ready-scam'];
  if (has(/\b(password|brute.?force|credential stuffing|cracked|infostealer)\b/) || stages.includes('Credential Access')) return ['ready-crack', 'ready-steps', 'ready-approve'];
  if (story.zero_day || has(/\b(zero.day|vulnerabilit\w*|flaw|patch\w*|exploit\w*|update|cve-\d+)\b/)) return ['ready-patch', 'ready-steps', 'ready-crack'];
  return ['ready-patch', 'ready-steps', 'ready-crack'];
}

/** The built-in game for this story's chain: a good fit, and not the one played most recently. */
export function readyFor(story: Story): PoolGame {
  const options = fits(story);
  const age = (id: string) => {
    const i = recent.indexOf(byId(id).style);
    return i < 0 ? 99 : i; // never played in a chain = best
  };
  // the best-fitting game unless it was one of the last two played; then the next fit that wasn't
  const pick = options.find((id) => age(id) >= 2) ?? [...options].sort((a, b) => age(b) - age(a))[0];
  return byId(pick);
}

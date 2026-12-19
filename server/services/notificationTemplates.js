import { APP_NAME, APP_LOGO_URL, SAFETY_CENTER_URL } from '../constants.js';

const pick = (variants) => {
  if (!Array.isArray(variants) || variants.length === 0) return null;
  return variants[Math.floor(Math.random() * variants.length)];
};

const resolve = (value, ...args) => (typeof value === 'function' ? value(...args) : value);

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const team = `The ${APP_NAME} Team`;

const safetyCenterLink = () => (SAFETY_CENTER_URL
  ? `<a href="${escapeHtml(SAFETY_CENTER_URL)}">Safety Center</a>`
  : 'Safety Center');

const layout = (body) => `<!doctype html>
<html>
<head><meta charset="UTF-8" /><title>${escapeHtml(APP_NAME)}</title></head>
<body style="margin:0;padding:24px;background:#fafafa;font-family:Arial,Helvetica,sans-serif;color:#2e2e2e;font-size:15px;line-height:1.6;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;">
    ${APP_LOGO_URL ? `<div style="text-align:center;margin-bottom:24px;"><img src="${escapeHtml(APP_LOGO_URL)}" alt="${escapeHtml(APP_NAME)}" width="56" height="56" style="object-fit:contain;" /></div>` : ''}
    ${body}
  </div>
</body>
</html>`;

const greet = (recipient) => `<p>Hey ${escapeHtml(recipient?.firstName || 'there')},</p>`;

const signOff = (closing) => `<p>${closing},<br>${escapeHtml(team)}</p>`;

const dateDetails = ({ date, time, location }, labels = {}) => `<ul>
  <li>📅 ${labels.date || 'Date'}: ${escapeHtml(date)}</li>
  <li>🕒 ${labels.time || 'Time'}: ${escapeHtml(time)}</li>
  <li>📍 Location: ${escapeHtml(location)}</li>
</ul>`;

const pushFrom = (variant, ...args) => ({
  title: resolve(variant.title, ...args),
  subtitle: resolve(variant.body, ...args),
});

const NEW_MATCH_PUSH = [
  { title: '🎉 You’ve got a match!', body: `Open ${APP_NAME} to see who’s waiting.` },
  { title: '💌 It’s a match!', body: 'Tap to view.' },
  { title: 'Someone just matched with you 👀', body: 'Tap to go on a date!' },
  { title: (name) => `${name} matched with you!`, body: 'Tap to plan a date' },
];

const NEW_MATCH_EMAIL = [
  {
    subject: (name) => `You and ${name} just matched! 💫`,
    body: (name) => `<p>It's a match! You and ${escapeHtml(name)} both said yes.</p><p>Matches stay open for 72 hours — plenty of time to plan something fun.</p>`,
    closing: 'Warmly',
  },
  {
    subject: (name) => `You and ${name} just matched! 💫`,
    body: (name) => `<p>You and ${escapeHtml(name)} both said yes — it's a match.</p><p>This connection will stay open for 72 hours, giving you time to plan something that works.</p>`,
    closing: 'Warmly',
  },
  {
    subject: () => 'A new match 💫',
    body: (name) => `<p>You've got a new match with ${escapeHtml(name)}.</p><p>You'll have 72 hours to plan a date before the match closes.</p>`,
    closing: 'With care',
  },
  {
    subject: () => "You've got a match 💫",
    body: (name) => `<p>You and ${escapeHtml(name)} just matched.</p><p>Matches stay active for 72 hours, so there's time to plan something that works for both of you.</p>`,
    closing: 'With care',
  },
];

const NEW_DATE_REQUEST_PUSH = [
  { title: '📅 Someone wants to take you out!', body: 'Check your date requests.' },
  { title: (name) => `📅 ${name} wants to take you out!`, body: 'Check your date requests.' },
  { title: (name) => `📅 ${name} wants to take you out!`, body: 'Tap to confirm your date' },
  { title: 'You’ve got a fresh date request waiting…', body: 'Don’t let it go cold!' },
  { title: 'Someone thinks you’d make the perfect +1.', body: 'See who!' },
];

const NEW_ADMIRER_PUSH = [
  '👀 Someone’s crushing on you… find out who!',
  'You’ve got a new admirer. Curious?',
  `💕 Someone’s been checking you out—open ${APP_NAME} to see who!`,
  'Your admirers list just got a little longer.',
  '❤️ Someone just liked you—see who’s interested!',
  `You’ve got a new like! Open ${APP_NAME} to find out who.`,
  '✨ Someone’s into you… curious?',
];

const MULTIPLE_ADMIRERS_PUSH = [
  (count) => `👀 There are ${count} people who have liked you — want to see who?`,
  (count) => `You’ve got ${count} new likes waiting ✨ Tap to view.`,
  (count) => `${count} people are into you 👀 Curious?`,
  (count) => `Your profile just got ${count} new likes 💫`,
  (count) => `${count} people liked you — take a look.`,
  (count) => `Interest is building: ${count} new likes 👀`,
  (count) => `You’ve caught ${count} people’s attention ✨`,
  (count) => `${count} admirers just came in 💘 See who’s interested.`,
];

const DATE_CONFIRMATION_PUSH = [
  ({ partnerName, date, time, location }) => `Date confirmed! You will be going out with ${partnerName} on ${date} at ${time} at ${location}. Get ready to build a new connection!`,
  ({ partnerName, date, time, location }) => `Your date with ${partnerName} is confirmed for ${date} at ${time} at ${location}. Get ready to build a new connection!`,
  () => '🎉 It’s official—your date is confirmed! You’ve got plans 📅 now go crush it.',
  () => 'Ready to meet IRL? Your date is set. 🥂',
  () => 'Done deal ✅ time to get excited for your upcoming date!',
];

const DATE_CANCELLATION_PUSH = [
  { title: (name) => `${name} can’t make it this time`, body: 'But new matches await!' },
  { title: (name) => `Your plans with ${name} got canceled`, body: 'But new matches await!' },
];

const DATE_RESCHEDULE_PUSH = [
  (name) => `${name} rescheduled your date 📅 check out the new plans.`,
  (name) => `Plans updated! Your date with ${name} has been rescheduled.`,
  (name) => `${name} picked a new date or time for your date!`,
  () => `Your date’s been rescheduled — check ${APP_NAME} for details.`,
];

const NEW_MESSAGE_PUSH = [
  () => '💬 You’ve got a new message—don’t leave them hanging.',
  () => 'A match sent you a message—see what they said!',
  () => '📩 New message alert! Time to reply.',
  (name) => `${name} sent you a message! Tap to see what they said`,
];

const DATE_REMINDER_12H_PUSH = [
  { title: '⏰ Big day!', body: 'Don’t forget your date tonight.' },
  { title: 'You’ve got plans 🥂', body: (name) => `Your first date with ${name} is coming up!` },
  { title: 'Ready to meet IRL?', body: 'Your date is around the corner.' },
  { title: 'Your first date is today…', body: 'Time to shine ✨' },
];

const MATCH_EXPIRING_PUSH = [
  () => '⌛ Your match is about to expire—make a move before it’s gone!',
  () => 'This spark won’t last forever… reconnect before time runs out.',
  () => '🔥 One of your matches is slipping away. Don’t lose your chance!',
  () => 'Your match is expiring soon—send a date request before it’s too late!',
  (name) => `Your match with ${name} is about to expire, send a date request before it’s too late!`,
  (name) => `Don’t let ${name} get away! Tap here to send a date request`,
];

const DATE_REQUEST_EXPIRING_8H_PUSH = [
  () => '⌛ You’ve got a date request expiring soon—accept before it disappears.',
  () => 'Time’s running out! Someone’s request is about to expire.',
  () => 'A date request is expiring today. What’s your answer?',
  () => 'Don’t leave them hanging—respond before this request vanishes!',
  (name) => `${name}’s date request is expiring soon. Respond before it disappears!`,
];

const DATE_REQUEST_EXPIRING_1H_PUSH = [
  (name) => `Only 1 hour until ${name}’s date request disappears. Tap to accept before it’s too late!`,
];

const smsSignature = `- ${APP_NAME}`;

const NotificationTemplates = Object.freeze({
  newMatch: ({ matchName }) => {
    const push = pushFrom(pick(NEW_MATCH_PUSH), matchName);
    const emailVariant = pick(NEW_MATCH_EMAIL);
    return {
      ...push,
      inAppText: `You matched with ${matchName}!`,
      email: (recipient) => ({
        subject: resolve(emailVariant.subject, matchName),
        html: layout(`${greet(recipient)}${emailVariant.body(matchName)}${signOff(emailVariant.closing)}`),
      }),
    };
  },

  newDateRequest: ({ senderName, dateType, locationName }) => ({
    ...pushFrom(pick(NEW_DATE_REQUEST_PUSH), senderName),
    inAppText: `${senderName} sent you a ${dateType} date request at ${locationName}`,
    email: (recipient) => ({
      subject: `${senderName} wants to meet you 🌷`,
      html: layout(`${greet(recipient)}<p>${escapeHtml(senderName)} sent you a date request!</p><p>Open the app to review the request. On ${escapeHtml(APP_NAME)}, dates move forward with clear interest on both sides.</p>${signOff('With kindness')}`),
    }),
  }),

  newAdmirer: ({ admirerName }) => ({
    title: 'New Admirer',
    subtitle: pick(NEW_ADMIRER_PUSH),
    inAppText: `${admirerName || 'Someone'} liked your profile!`,
  }),

  multipleAdmirers: ({ count }) => ({
    title: 'New Likes',
    subtitle: pick(MULTIPLE_ADMIRERS_PUSH)(count),
  }),

  dateConfirmation: ({ partnerName, date, time, location }) => ({
    title: 'Date Confirmed',
    subtitle: pick(DATE_CONFIRMATION_PUSH)({ partnerName, date, time, location }),
    inAppText: `Your date with ${partnerName} is confirmed.`,
    sms: `Your date with ${partnerName} is confirmed!\n\n📅 Date: ${date}\n🕒 Time: ${time}\n📍 Location: ${location}\n\nWe’ll send another reminder before you head out.\n${smsSignature}`,
    email: (recipient) => ({
      subject: `Your date with ${partnerName} is confirmed ✨`,
      html: layout(`${greet(recipient)}<p>You're all set — your date with ${escapeHtml(partnerName)} is confirmed!</p><p>Here's what's on the calendar:</p>${dateDetails({ date, time, location })}<p>Before you go, take a moment to visit our ${safetyCenterLink()}. It's full of informative, supportive reminders to help you feel confident and comfortable meeting up.</p><p>Everything's set. We hope you have the best time.</p>${signOff('Warmly')}`),
    }),
  }),

  dateCancellation: ({ partnerName, declined = false }) => ({
    ...pushFrom(pick(DATE_CANCELLATION_PUSH), partnerName),
    inAppText: declined ? `${partnerName} declined your date request.` : `${partnerName} cancelled your date.`,
    email: (recipient) => ({
      subject: `${partnerName} had to cancel your date 📅`,
      html: layout(`${greet(recipient)}<p>Sometimes plans shift — ${escapeHtml(partnerName)} had to cancel your upcoming date.</p><p>The right moments often arrive in their own time, and there's no shortage of meaningful connections waiting for you here.</p>${signOff('With care')}`),
    }),
  }),

  dateReschedule: ({
    partnerName, date, time, location, isTimeChange = false,
  }) => ({
    title: 'Date Rescheduled',
    subtitle: pick(DATE_RESCHEDULE_PUSH)(partnerName),
    inAppText: `${partnerName} rescheduled your date.`,
    email: (recipient) => ({
      subject: `Your date with ${partnerName} has been rescheduled 🕰️`,
      html: layout(`${greet(recipient)}<p>Your date with ${escapeHtml(partnerName)} has a new ${isTimeChange ? 'time' : 'date and time'}!</p>${dateDetails({ date, time, location }, { date: 'New Date' })}<p>Take a moment to check the app and see if this new ${isTimeChange ? 'time' : 'date'} works for you.</p>${signOff('Warmly')}`),
    }),
  }),

  newMessage: ({ senderName, includeEmail = false }) => ({
    title: 'New Message',
    subtitle: pick(NEW_MESSAGE_PUSH)(senderName),
    inAppText: `${senderName} sent you a message.`,
    ...(includeEmail && {
      email: (recipient) => ({
        subject: `You've got a new message from ${senderName} 💌`,
        html: layout(`${greet(recipient)}<p>${escapeHtml(senderName)} just sent you a message — it may be about your date plans. Open the app when you're ready to take a look.</p>${signOff('Warmly')}`),
      }),
    }),
  }),

  dateReminder: ({
    reminderType, partnerName, date, time, location,
  }) => {
    if (reminderType === '12h') {
      return {
        ...pushFrom(pick(DATE_REMINDER_12H_PUSH), partnerName),
        inAppText: `Your date with ${partnerName} is coming up soon!`,
        sms: `Your date with ${partnerName} is coming up soon.\n\n📅 Date: ${date}\n🕒 Time: ${time}\n📍 Location: ${location}\n\n${smsSignature}`,
        email: (recipient) => ({
          subject: `Your date with ${partnerName} is coming up soon 💕`,
          html: layout(`${greet(recipient)}<p>Just a reminder — your date with ${escapeHtml(partnerName)} is almost here!</p>${dateDetails({ date, time, location })}<p>Before you go, take a moment to visit our ${safetyCenterLink()}. It's full of friendly reminders to help you feel comfortable, confident, and ready to connect.</p><p>Take a deep breath, show up as you are, and see what might spark.</p>${signOff('Warm wishes')}`),
        }),
      };
    }

    if (reminderType === '1h') {
      return {
        title: 'Date in 1 Hour!',
        subtitle: `Your date with ${partnerName} is in 1 hour at ${location}!`,
        sms: `Your date with ${partnerName} is almost here!\n\n📅 Date: ${date}\n🕒 Time: ${time}\n📍 Location: ${location}\n\nWe hope you have the best time!\n${smsSignature}`,
      };
    }

    if (reminderType === '24h') {
      return {
        title: 'Date Tomorrow',
        subtitle: `Reminder! You have a date with ${partnerName} tomorrow at ${time} at ${location}. Tap to view details`,
      };
    }

    return {
      title: 'Date in 6 Hours',
      subtitle: `Reminder! You have a date with ${partnerName} today at ${time} at ${location}. Tap to view details`,
    };
  },

  matchExpiring: ({ partnerName }) => ({
    title: 'Match Expiring Soon',
    subtitle: pick(MATCH_EXPIRING_PUSH)(partnerName),
  }),

  dateRequestExpiring: ({ senderName, reminderType }) => ({
    title: 'Date Request Expiring',
    subtitle: pick(reminderType === '1h' ? DATE_REQUEST_EXPIRING_1H_PUSH : DATE_REQUEST_EXPIRING_8H_PUSH)(senderName),
  }),
});

export { escapeHtml, layout as emailLayout };
export default NotificationTemplates;
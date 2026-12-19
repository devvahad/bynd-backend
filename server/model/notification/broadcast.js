import { Types } from 'mongoose';
import { ResponseUtility } from '../../utility/index.js';
import UserModel from '../user/index.js';
import NotificationModel from './index.js';
import FirebaseNotificationService from '../../services/firebaseNotification.js';
import EmailServices from '../../services/email.js';
import AwsSNSService from '../../services/awsSNS.js';
import { emailLayout, escapeHtml } from '../../services/notificationTemplates.js';
import { logger } from '../../services/logger.js';
import {
  APP_NAME,
  TYPE_OF_NOTIFICATIONS,
  NOTIFICATION_CATEGORIES,
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_SMS_COUNTRY_CODE,
  BROADCAST_BATCH_SIZE,
} from '../../constants.js';

const VALID_CHANNELS = new Set(['push', 'email', 'sms']);
const VALID_DEVICES = new Set(['ios', 'android']);

const validationError = (message) => ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message });

const validatePayload = ({ channels, pushMessage, emailMessage, smsMessage }) => {
  if (!Array.isArray(channels) || channels.length === 0) {
    throw ResponseUtility.MISSING_PROPS({ message: 'At least one notification channel must be selected.' });
  }
  const invalid = channels.filter((channel) => !VALID_CHANNELS.has(channel));
  if (invalid.length) throw validationError(`Invalid channels: ${invalid.join(', ')}.`);

  if (channels.includes('push') && !pushMessage?.body) {
    throw ResponseUtility.MISSING_PROPS({ message: 'Push message body is required.' });
  }
  if (channels.includes('email') && (!emailMessage?.subject || !emailMessage?.body)) {
    throw ResponseUtility.MISSING_PROPS({ message: 'Email subject and body are required.' });
  }
  if (channels.includes('sms') && !smsMessage?.body) {
    throw ResponseUtility.MISSING_PROPS({ message: 'SMS message body is required.' });
  }
  if (pushMessage?.body && (pushMessage.body.length < 20 || pushMessage.body.length > 150)) {
    throw validationError('Push message must be between 20 and 150 characters.');
  }
  if (smsMessage?.body && (smsMessage.body.length < 20 || smsMessage.body.length > 150)) {
    throw validationError('SMS message must be between 20 and 150 characters.');
  }
  if (emailMessage?.subject && emailMessage.subject.length > 45) {
    throw validationError('Email subject must not exceed 45 characters.');
  }
  if (emailMessage?.preheader && emailMessage.preheader.length > 80) {
    throw validationError('Email preheader must not exceed 80 characters.');
  }
  if (emailMessage?.body && emailMessage.body.length > 600) {
    throw validationError('Email body must not exceed 600 characters.');
  }
};

const buildAudienceQuery = (targetAudience, userIds) => {
  const query = { deleted: false, blocked: false };
  if (targetAudience === 'premium') query.isPremium = true;
  if (targetAudience === 'free') query.isPremium = { $ne: true };
  if (targetAudience === 'specific') {
    const invalid = userIds.filter((id) => !Types.ObjectId.isValid(id));
    if (!userIds.length || invalid.length) {
      throw validationError(invalid.length ? `Invalid userIds: ${invalid.join(', ')}.` : 'userIds are required for a specific audience.');
    }
    query._id = { $in: userIds.map((id) => new Types.ObjectId(id)) };
  }
  return query;
};

const promotionPrefs = (user) => ({
  ...DEFAULT_NOTIFICATION_PREFERENCES[NOTIFICATION_CATEGORIES.PROMOTIONS_AND_OFFERS],
  ...(user.notificationPreferences?.[NOTIFICATION_CATEGORIES.PROMOTIONS_AND_OFFERS] || {}),
});

const buildEmailHtml = (user, { preheader, body }) => emailLayout(`
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>` : ''}
  <p>Hi ${escapeHtml(user.firstName || 'there')},</p>
  <p>${escapeHtml(body).replace(/\n/g, '<br/>')}</p>
  <p>With gratitude,<br/><strong>The ${escapeHtml(APP_NAME)} Team</strong></p>
  <p style="margin-top:30px;font-size:12px;color:#777777;text-align:center;">You are receiving this email because you enabled promotional notifications.<br/>© ${new Date().getFullYear()} ${escapeHtml(APP_NAME)}. All rights reserved.</p>
`);

const resolvePhone = (user) => {
  if (!user.phoneNumber) return null;
  const raw = String(user.phoneNumber).trim();
  if (raw.startsWith('+')) return raw;
  const code = String(user.phoneCode || DEFAULT_SMS_COUNTRY_CODE).trim();
  return `${code.startsWith('+') ? code : `+${code}`}${raw}`;
};

export default async ({
  channels = [],
  pushMessage = {},
  emailMessage = {},
  smsMessage = {},
  userIds = [],
  targetAudience = 'all',
}) => {
  validatePayload({ channels, pushMessage, emailMessage, smsMessage });

  const users = await UserModel.find(buildAudienceQuery(targetAudience, userIds))
    .select('fcmToken device deviceToken deviceType email emailVerified phoneNumber phoneCode firstName notificationPreferences')
    .lean();

  if (!users.length) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'No valid users found for notification.' });
  }

  const results = {
    push: { sent: 0, failed: 0, skipped: 0 },
    email: { sent: 0, failed: 0, skipped: 0 },
    sms: { sent: 0, failed: 0, skipped: 0 },
    inApp: { saved: 0, failed: 0 },
    totalUsers: users.length,
  };
  const notifiedUsers = new Set();
  const smsSentTo = new Set();
  const inAppText = pushMessage.body || emailMessage.body || smsMessage.body;
  const inAppTitle = pushMessage.title || emailMessage.subject || APP_NAME;

  const sendPush = async (user) => {
    const token = user.fcmToken || user.deviceToken;
    const device = String(user.device || user.deviceType || '').toLowerCase();
    if (!token || !VALID_DEVICES.has(device)) {
      results.push.skipped += 1;
      return;
    }
    try {
      await FirebaseNotificationService({
        deviceId: token,
        device,
        title: pushMessage.title || APP_NAME,
        subtitle: pushMessage.body,
        type: TYPE_OF_NOTIFICATIONS.PROMOTION,
        payload: { type: TYPE_OF_NOTIFICATIONS.PROMOTION, event: 'ADMIN_BROADCAST' },
      });
      results.push.sent += 1;
      notifiedUsers.add(String(user._id));
    } catch (err) {
      results.push.failed += 1;
      logger.warn(`Broadcast push failed for user ${user._id}: ${err.message}`);
    }
  };

  const sendEmail = async (user) => {
    if (!user.email || !user.emailVerified) {
      results.email.skipped += 1;
      return;
    }
    try {
      await EmailServices({ to: user.email, subject: emailMessage.subject, html: buildEmailHtml(user, emailMessage) });
      results.email.sent += 1;
      notifiedUsers.add(String(user._id));
    } catch (err) {
      results.email.failed += 1;
      logger.warn(`Broadcast email failed for user ${user._id}: ${err.message}`);
    }
  };

  const sendSms = async (user) => {
    const phone = resolvePhone(user);
    if (!phone || smsSentTo.has(phone)) {
      results.sms.skipped += 1;
      return;
    }
    smsSentTo.add(phone);
    const smsResult = await AwsSNSService.sendSMS({ phoneNumber: phone, message: smsMessage.body });
    if (smsResult?.success) {
      results.sms.sent += 1;
      notifiedUsers.add(String(user._id));
    } else {
      results.sms.failed += 1;
    }
  };

  for (let i = 0; i < users.length; i += BROADCAST_BATCH_SIZE) {
    const batch = users.slice(i, i + BROADCAST_BATCH_SIZE);

    await Promise.all(batch.map(async (user) => {
      const prefs = promotionPrefs(user);
      const tasks = [];
      if (channels.includes('push') && prefs.push) tasks.push(sendPush(user));
      if (channels.includes('email') && prefs.email) tasks.push(sendEmail(user));
      if (channels.includes('sms') && prefs.sms) tasks.push(sendSms(user));
      await Promise.allSettled(tasks);
    }));

    try {
      const inserted = await NotificationModel.insertMany(
        batch.map((user) => ({
          userId: user._id,
          title: inAppTitle,
          subtitle: inAppText,
          type: TYPE_OF_NOTIFICATIONS.PROMOTION,
          event: 'ADMIN_BROADCAST',
          isBroadcast: true,
        })),
        { ordered: false },
      );
      results.inApp.saved += inserted.length;
    } catch (err) {
      const saved = err?.insertedDocs?.length || 0;
      results.inApp.saved += saved;
      results.inApp.failed += batch.length - saved;
      logger.error(`Broadcast in-app save failed: ${err.message}`);
    }
  }

  const report = (channel) => (channels.includes(channel)
    ? `Sent: ${results[channel].sent}, Failed: ${results[channel].failed}, Skipped: ${results[channel].skipped}`
    : 'Not sent');

  return ResponseUtility.SUCCESS({
    message: 'Broadcast notifications sent successfully.',
    data: {
      summary: {
        totalUsers: results.totalUsers,
        notifiedUsers: notifiedUsers.size,
        channels,
        targetAudience,
      },
      results,
      deliveryReport: {
        push: report('push'),
        email: report('email'),
        sms: report('sms'),
        inApp: `Saved: ${results.inApp.saved}, Failed: ${results.inApp.failed}`,
      },
    },
  });
};
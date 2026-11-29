import mongoose from 'mongoose';
import NotificationModel from '../model/notification/index.js';
import { UserModel } from '../model/index.js';
import FirebaseNotificationService from './firebaseNotification.js';
import EmailServices from './email.js';
import AwsSNSService from './awsSNS.js';
import { logger } from './logger.js';
import {
  NOTIFICATION_CHANNELS,
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_CATEGORY_GROUPS,
  DEFAULT_SMS_COUNTRY_CODE,
} from '../constants.js';

const VALID_DEVICES = new Set(['ios', 'android']);

const emptyResults = () => ({
  push: { sent: false, error: null },
  email: { sent: false, error: null },
  sms: { sent: false, error: null },
  inApp: { saved: false, error: null },
});

const isChannelEnabled = (user, category, channel) => {
  if (!category) return channel === NOTIFICATION_CHANNELS.PUSH;
  const groupedCategory = NOTIFICATION_CATEGORY_GROUPS[channel]?.[category] || category;
  const defaults = DEFAULT_NOTIFICATION_PREFERENCES[groupedCategory] || {};
  const stored = user.notificationPreferences?.[groupedCategory] || {};
  return { ...defaults, ...stored }[channel] === true;
};

const resolvePushTarget = (user) => {
  const token = user.fcmToken || user.deviceToken;
  const device = String(user.device || user.deviceType || '').toLowerCase();
  if (!token || !VALID_DEVICES.has(device)) return null;
  return { token, device };
};

const resolvePhone = (user) => {
  if (!user.phoneNumber) return null;
  const raw = String(user.phoneNumber).trim();
  if (raw.startsWith('+')) return raw;
  const code = String(user.phoneCode || DEFAULT_SMS_COUNTRY_CODE).trim();
  return `${code.startsWith('+') ? code : `+${code}`}${raw}`;
};

const buildEventKey = (payload, event) => event
  || [payload?.event, payload?.reminderType, payload?.expiresIn].filter(Boolean).join(':')
  || undefined;

const toObjectId = (value) => (value && mongoose.Types.ObjectId.isValid(String(value))
  ? new mongoose.Types.ObjectId(String(value))
  : undefined);

const UnifiedNotificationService = async ({
  userId,
  category,
  title,
  subtitle,
  type,
  reference,
  picture,
  payload,
  event,
  sourceRef,
  inAppTitle,
  inAppText,
  email,
  sms,
  saveToDb = true,
}) => {
  const results = emptyResults();

  if (!userId || !title) {
    return { success: false, error: 'userId and title are required.', results };
  }

  try {
    const user = await UserModel.findOne({ _id: userId, blocked: false, deleted: false })
      .select('notificationPreferences fcmToken device deviceToken deviceType email emailVerified phoneNumber phoneCode firstName')
      .lean();

    if (!user) {
      return { success: false, error: 'User not found or unavailable', results };
    }

    const eventKey = buildEventKey(payload, event);
    const referenceId = toObjectId(reference);

    if (saveToDb && referenceId) {
      const alreadySent = await NotificationModel.exists({
        userId, type, reference: referenceId, event: eventKey ?? null,
      });
      if (alreadySent) {
        logger.info(`UnifiedNotificationService: skipped duplicate ${eventKey || type} for user ${userId}`);
        return { success: true, skipped: true, results };
      }
    }

    const tasks = [];

    if (saveToDb) {
      tasks.push(
        NotificationModel.create({
          userId,
          title: inAppTitle || title,
          subtitle: inAppText || subtitle,
          type,
          reference: referenceId,
          picture,
          event: eventKey,
          sourceRef: toObjectId(sourceRef),
        })
          .then(() => { results.inApp.saved = true; })
          .catch((err) => {
            results.inApp.error = err.message;
            logger.error(`UnifiedNotificationService: failed to save notification for user ${userId}: ${err.message}`);
          }),
      );
    }

    const pushTarget = isChannelEnabled(user, category, NOTIFICATION_CHANNELS.PUSH) ? resolvePushTarget(user) : null;
    if (pushTarget) {
      tasks.push(
        FirebaseNotificationService({
          deviceId: pushTarget.token,
          device: pushTarget.device,
          title,
          subtitle,
          type,
          reference,
          picture,
          payload,
        })
          .then(() => { results.push.sent = true; })
          .catch((err) => {
            results.push.error = err.message;
            logger.warn(`UnifiedNotificationService: push failed for user ${userId}: ${err.message}`);
          }),
      );
    }

    if (email && user.email && user.emailVerified && isChannelEnabled(user, category, NOTIFICATION_CHANNELS.EMAIL)) {
      const content = typeof email === 'function' ? email(user) : email;
      if (content?.subject && content?.html) {
        tasks.push(
          EmailServices({
            to: user.email, subject: content.subject, html: content.html, text: content.text,
          })
            .then(() => { results.email.sent = true; })
            .catch((err) => {
              results.email.error = err.message;
              logger.warn(`UnifiedNotificationService: email failed for user ${userId}: ${err.message}`);
            }),
        );
      }
    }

    const smsMessage = typeof sms === 'function' ? sms(user) : sms;
    if (smsMessage && isChannelEnabled(user, category, NOTIFICATION_CHANNELS.SMS)) {
      const phone = resolvePhone(user);
      if (phone) {
        tasks.push(
          AwsSNSService.sendSMS({ phoneNumber: phone, message: smsMessage })
            .then((result) => {
              results.sms.sent = !!result?.success;
              if (!result?.success) results.sms.error = result?.message || 'SMS sending failed';
            })
            .catch((err) => {
              results.sms.error = err.message;
              logger.warn(`UnifiedNotificationService: sms failed for user ${userId}: ${err.message}`);
            }),
        );
      }
    }

    await Promise.allSettled(tasks);

    return { success: true, results, user: { id: user._id, name: user.firstName } };
  } catch (err) {
    logger.error(`UnifiedNotificationService error for user ${userId}: ${err.message}`);
    return { success: false, error: err.message, results };
  }
};

export default UnifiedNotificationService;
import crypto from 'crypto';
import UserModel from './index.js';
import { ResponseUtility } from '../../utility/index.js';
import EmailServices from '../../services/email.js';
import { emailLayout, escapeHtml } from '../../services/notificationTemplates.js';
import {
  HOST,
  APP_NAME,
  EMAIL_REGEX,
  EMAIL_VERIFICATION_MAX_ATTEMPTS,
  EMAIL_VERIFICATION_ATTEMPT_WINDOW_MS,
  EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
  EMAIL_VERIFICATION_TOKEN_EXPIRY_MS,
} from '../../constants.js';

const buildVerificationLink = (userId, token) => {
  const base = HOST.replace(/\/+$/, '');
  const params = new URLSearchParams({ id: String(userId), emailToken: token });
  return `${base}/api/users/verify-email?${params.toString()}`;
};

const buildEmailHtml = ({ firstName, link }) => emailLayout(`
  <p>Hey ${escapeHtml(firstName || 'there')},</p>
  <p>Thank you for updating your email address. Please click the button below to verify your email:</p>
  <p style="text-align:center;margin:28px 0;">
    <a href="${escapeHtml(link)}" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:24px;">Verify Email Address</a>
  </p>
  <p style="font-size:13px;color:#666666;">This link expires in ${Math.round(EMAIL_VERIFICATION_TOKEN_EXPIRY_MS / 60000)} minutes. If you didn't request this, you can ignore this email.</p>
`);

export default async ({ id, email }) => {
  if (!id) {
    throw ResponseUtility.GENERIC_ERR({ code: 401, httpStatus: 401, message: 'User ID missing from authentication context.' });
  }

  const user = await UserModel.findOne({ _id: id, deleted: false })
    .select('email emailVerified firstName emailVerificationAttempts lastEmailVerificationAttempt');

  if (!user) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'User not found.' });
  }

  const targetEmail = String(email || user.email || '').trim().toLowerCase();

  if (!targetEmail) {
    throw ResponseUtility.MISSING_PROPS({ message: 'Email is required.' });
  }

  if (!EMAIL_REGEX.test(targetEmail)) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'Please enter a valid email address.' });
  }

  const now = Date.now();
  const lastAttempt = user.lastEmailVerificationAttempt || 0;

  if (lastAttempt && now - lastAttempt < EMAIL_VERIFICATION_RESEND_COOLDOWN_MS) {
    const secondsLeft = Math.ceil((EMAIL_VERIFICATION_RESEND_COOLDOWN_MS - (now - lastAttempt)) / 1000);
    throw ResponseUtility.GENERIC_ERR({
      code: 429,
      httpStatus: 429,
      message: `Please wait ${secondsLeft} seconds before requesting another verification email.`,
      error: { secondsLeft },
    });
  }

  if (user.email === targetEmail && user.emailVerified) {
    return ResponseUtility.SUCCESS({ message: 'Email is already verified.', data: { email: targetEmail, emailVerified: true } });
  }

  const existingUser = await UserModel.exists({ email: targetEmail, deleted: false, _id: { $ne: id } });
  if (existingUser) {
    throw ResponseUtility.GENERIC_ERR({ code: 409, httpStatus: 409, message: 'This email is already registered with another account.' });
  }

  const withinWindow = lastAttempt && now - lastAttempt < EMAIL_VERIFICATION_ATTEMPT_WINDOW_MS;
  const attempts = withinWindow ? user.emailVerificationAttempts || 0 : 0;

  if (attempts >= EMAIL_VERIFICATION_MAX_ATTEMPTS) {
    const minutesLeft = Math.ceil((EMAIL_VERIFICATION_ATTEMPT_WINDOW_MS - (now - lastAttempt)) / 60000);
    throw ResponseUtility.GENERIC_ERR({
      code: 429,
      httpStatus: 429,
      message: `You've reached the maximum verification attempts. Please try again in ${minutesLeft} minutes.`,
    });
  }

  const token = crypto.randomBytes(24).toString('hex');
  const nextAttempts = attempts + 1;

  await UserModel.updateOne(
    { _id: id },
    {
      $set: {
        email: targetEmail,
        emailToken: token,
        emailTokenDate: now + EMAIL_VERIFICATION_TOKEN_EXPIRY_MS,
        emailVerified: false,
        emailVerificationAttempts: nextAttempts,
        lastEmailVerificationAttempt: now,
        lastUpdatedAt: new Date(),
      },
    },
  );

  await EmailServices({
    to: targetEmail,
    subject: `Confirm your email for ${APP_NAME}`,
    html: buildEmailHtml({ firstName: user.firstName, link: buildVerificationLink(user._id, token) }),
  });

  return ResponseUtility.SUCCESS({
    message: 'Verification email sent successfully. Please check your inbox.',
    data: {
      email: targetEmail,
      attemptsRemaining: Math.max(0, EMAIL_VERIFICATION_MAX_ATTEMPTS - nextAttempts),
      canResendAfter: Math.round(EMAIL_VERIFICATION_RESEND_COOLDOWN_MS / 1000),
    },
  });
};
import UserModel from './index.js';
import { ResponseUtility, PropsValidationUtility } from '../../utility/index.js';
import { SUCCESS_CODE } from '../../constants.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async ({ id, email }) => {
  const { code, message } = await PropsValidationUtility({
    validProps: ['email'],
    sourceDocument: { email },
  });

  if (code !== SUCCESS_CODE) {
    throw ResponseUtility.MISSING_PROPS({ message });
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, message: 'Please provide a valid email address.' });
  }

  const existingUser = await UserModel.findOne({ email: normalizedEmail, deleted: false, _id: { $ne: id } });
  if (existingUser) {
    throw ResponseUtility.GENERIC_ERR({ code: 409, message: 'This email is already in use.' });
  }

  const currentUser = await UserModel.findOne({ _id: id, deleted: false }).select('email emailVerified').lean();
  if (!currentUser) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, message: 'User not found.' });
  }

  if (currentUser.email === normalizedEmail && currentUser.emailVerified) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, message: 'This email is already saved and verified.' });
  }

  const emailChanged = currentUser.email !== normalizedEmail;

  const user = await UserModel.findOneAndUpdate(
    { _id: id, deleted: false },
    {
      $set: {
        email: normalizedEmail,
        emailVerified: false,
        emailVerificationAttempts: 0,
        lastUpdatedAt: new Date(),
      },
      ...(emailChanged && { $unset: { emailToken: 1, emailTokenDate: 1, lastEmailVerificationAttempt: 1 } }),
    },
    { new: true },
  ).select('email emailVerified');

  return ResponseUtility.SUCCESS({
    message: 'Email address updated successfully. Please verify your email.',
    data: { email: user.email, emailVerified: user.emailVerified },
  });
};
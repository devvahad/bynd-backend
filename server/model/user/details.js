import { Types } from 'mongoose';
import UserModel from './index.js';
import LikeModel from '../like/schema.js';
import PassModel from '../like/passSchema.js';
import PromptModel from '../prompt/index.js';
import { ResponseUtility } from '../../utility/index.js';
import calculateProfilePercentage from '../../utility/profilePercentage.js';

const HIDDEN_FIELDS = [
  'password',
  'device',
  'fcmToken',
  'deviceToken',
  'emailToken',
  'emailTokenDate',
  'phoneToken',
  'phoneTokenDate',
  'phoneTokenExpiry',
  'socialId',
  'socialToken',
  'socialIdentifier',
  'changePassToken',
  'changePassTokenDate',
  'verificationCode',
  'verificationCodeExpiry',
  'passwordResetCode',
  'passwordResetExpiry',
  'tokenVersion',
  'blocked',
  'deleted',
  '__v',
];

const isValidTimezone = (timezone) => {
  if (typeof timezone !== 'string' || !timezone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
};

const UserDetailsModel = async ({
  id, userId, userRef, timezone,
}) => {
  const targetId = userRef || userId || id;

  if (!targetId || !Types.ObjectId.isValid(String(targetId))) {
    throw ResponseUtility.MISSING_PROPS();
  }

  const objectId = new Types.ObjectId(String(targetId));

  const [user] = await UserModel.aggregate([
    { $match: { _id: objectId, deleted: false, blocked: false } },
    { $unset: HIDDEN_FIELDS },
  ]);

  if (!user) {
    throw ResponseUtility.NO_USER();
  }

  const isSelf = String(targetId) === String(id || userId);

  if (!isSelf) {
    ['email', 'phoneNumber', 'phoneCode', 'notificationPreferences', 'googleId', 'appleId', 'reportedUsers', 'reportedBy', 'removedUsers', 'removedBy']
      .forEach((field) => { delete user[field]; });
  }

  if (isSelf && timezone !== undefined) {
    if (!isValidTimezone(timezone)) {
      throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'Invalid timezone.' });
    }
    if (timezone !== user.timezone) {
      await UserModel.updateOne({ _id: objectId }, { $set: { timezone } });
      user.timezone = timezone;
    }
  }

  const [likesCount, passesCount, promptsCount] = await Promise.all([
    LikeModel.countDocuments({ userRef: objectId, deleted: false }),
    PassModel.countDocuments({ userRef: objectId, deleted: false }),
    PromptModel.countDocuments({ userRef: objectId, deleted: false }),
  ]);

  user.profilePercentage = calculateProfilePercentage(user, promptsCount);
  user.likesCount = likesCount;
  user.passesCount = passesCount;

  return ResponseUtility.SUCCESS({ message: 'Profile fetched successfully', data: user });
};

export default UserDetailsModel;
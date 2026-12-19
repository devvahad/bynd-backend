import { randomUUID } from 'crypto';
import UserModel from './index.js';
import { ResponseUtility } from '../../utility/index.js';
import ImageUploadUtility, { IMAGE_VARIANTS } from '../../utility/imageUpload.js';
import S3Services from '../../services/s3.js';
import { logger } from '../../services/logger.js';
import {
  VERIFICATION_STATUS,
  VERIFICATION_ACTIONS,
  MAX_PROFILE_VERIFICATION_ATTEMPTS,
} from '../../constants.js';

const toBuffer = (photo) => {
  if (Buffer.isBuffer(photo)) return photo;
  if (Buffer.isBuffer(photo?.buffer)) return photo.buffer;
  if (photo?.data) return Buffer.from(photo.data);
  return null;
};

const removePreviousImage = async (key) => {
  const results = await Promise.allSettled(
    IMAGE_VARIANTS.map(({ bucket }) => S3Services.removeFile({ Bucket: bucket, Key: key })),
  );
  results
    .filter((result) => result.status === 'rejected')
    .forEach((result) => logger.warn(`Failed to delete old verification image ${key}: ${result.reason?.message || result.reason}`));
};

export default async ({ id, photo, verificationAction }) => {
  if (!id) {
    throw ResponseUtility.GENERIC_ERR({ code: 401, httpStatus: 401, message: 'User ID missing from authentication context.' });
  }

  const photoBuffer = toBuffer(photo);
  if (!photoBuffer || photoBuffer.length === 0) {
    throw ResponseUtility.MISSING_PROPS({ message: 'Verification photo is required.' });
  }

  if (!VERIFICATION_ACTIONS.includes(verificationAction)) {
    throw ResponseUtility.MISSING_PROPS({
      message: `Verification action is required and must be one of ${VERIFICATION_ACTIONS.map((a) => `'${a}'`).join(', ')}.`,
    });
  }

  const user = await UserModel.findOne({ _id: id, deleted: false })
    .select('verifiedByAdmin verificationAttempts verificationImage')
    .lean();

  if (!user) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'User not found.' });
  }

  if (user.verifiedByAdmin) {
    throw ResponseUtility.GENERIC_ERR({ code: 409, httpStatus: 409, message: 'Your profile is already verified.' });
  }

  if ((user.verificationAttempts || 0) >= MAX_PROFILE_VERIFICATION_ATTEMPTS) {
    throw ResponseUtility.GENERIC_ERR({
      code: 429,
      httpStatus: 429,
      message: 'You have reached the maximum number of verification attempts. Please contact support.',
    });
  }

  if (user.verificationImage?.status === VERIFICATION_STATUS.PENDING) {
    throw ResponseUtility.GENERIC_ERR({
      code: 409,
      httpStatus: 409,
      message: 'Your verification is already under review. Please wait for admin approval.',
    });
  }

  const fileName = `${process.env.NODE_ENV || 'development'}-verification-${id}-${Date.now()}-${randomUUID()}.png`;

  let uploadResult;
  try {
    uploadResult = await ImageUploadUtility(fileName, photoBuffer);
  } catch (err) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'Failed to upload verification image.', error: err.message });
  }

  if (!uploadResult?.success) {
    throw ResponseUtility.GENERIC_ERR({ message: 'Failed to upload verification image.' });
  }

  const updatedUser = await UserModel.findOneAndUpdate(
    {
      _id: id,
      deleted: false,
      'verificationImage.status': { $ne: VERIFICATION_STATUS.PENDING },
      verificationAttempts: { $not: { $gte: MAX_PROFILE_VERIFICATION_ATTEMPTS } },
    },
    {
      $set: {
        verificationImage: {
          url: fileName,
          uploadedAt: new Date(),
          status: VERIFICATION_STATUS.PENDING,
          actionType: verificationAction,
        },
        lastUpdatedAt: new Date(),
      },
      $inc: { verificationAttempts: 1 },
    },
    { new: true },
  ).select('verificationImage verificationAttempts');

  if (!updatedUser) {
    await removePreviousImage(fileName);
    throw ResponseUtility.GENERIC_ERR({
      code: 409,
      httpStatus: 409,
      message: 'Your verification is already under review. Please wait for admin approval.',
    });
  }

  if (user.verificationImage?.url) {
    removePreviousImage(user.verificationImage.url).catch(() => {});
  }

  return ResponseUtility.SUCCESS({
    message: 'Verification photo submitted successfully. It will be reviewed by our team.',
    data: {
      verificationImage: updatedUser.verificationImage,
      status: VERIFICATION_STATUS.PENDING,
      attemptsRemaining: Math.max(0, MAX_PROFILE_VERIFICATION_ATTEMPTS - updatedUser.verificationAttempts),
    },
  });
};
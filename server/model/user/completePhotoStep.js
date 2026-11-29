import UserModel from './index.js';
import { ResponseUtility } from '../../utility/index.js';
import { MIN_PHOTOS, PROFILE_PROGRESS_STEP_WEIGHT } from '../../constants.js';

export default async ({ id }) => {
  const user = await UserModel.findOne({ _id: id, deleted: false }).select('photos photosStepCompleted profileProgress').lean();

  if (!user) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'User not found.' });
  }

  if ((user.photos?.length || 0) < MIN_PHOTOS) {
    throw ResponseUtility.GENERIC_ERR({
      code: 400,
      httpStatus: 400,
      message: `At least ${MIN_PHOTOS} photos are required to continue.`,
    });
  }

  if (user.photosStepCompleted) {
    return ResponseUtility.SUCCESS({
      message: 'Photo step already completed.',
      data: { profileProgress: user.profileProgress },
    });
  }

  const updatedUser = await UserModel.findOneAndUpdate(
    { _id: id, photosStepCompleted: { $ne: true } },
    { $inc: { profileProgress: PROFILE_PROGRESS_STEP_WEIGHT }, $set: { photosStepCompleted: true, lastUpdatedAt: new Date() } },
    { new: true },
  ).select('profileProgress');

  const profileProgress = updatedUser?.profileProgress ?? user.profileProgress;

  return ResponseUtility.SUCCESS({
    message: 'Photo step completed successfully.',
    data: { profileProgress },
  });
};
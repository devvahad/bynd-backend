import UserModel from './index.js';
import { ResponseUtility } from '../../utility/index.js';
import { USER_ETHNICITIES, MAX_ETHNICITIES, PROFILE_PROGRESS_STEP_WEIGHT } from '../../constants.js';

export default async ({ id, userEthnicities = [], skipUserEthnicities = false }) => {
  if (!id) {
    throw ResponseUtility.GENERIC_ERR({ code: 401, httpStatus: 401, message: 'User ID missing from authentication context.' });
  }

  const resolvedEthnicities = skipUserEthnicities ? [] : userEthnicities;

  if (!skipUserEthnicities && (!Array.isArray(resolvedEthnicities) || resolvedEthnicities.length === 0)) {
    throw ResponseUtility.MISSING_PROPS({ message: 'Please select your ethnicity or choose skip.' });
  }

  const uniqueEthnicities = [...new Set(resolvedEthnicities)];

  if (uniqueEthnicities.length > MAX_ETHNICITIES) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: `You can select up to ${MAX_ETHNICITIES} ethnicities.` });
  }

  const invalid = uniqueEthnicities.filter((value) => !USER_ETHNICITIES.includes(value));
  if (invalid.length) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: `Invalid ethnicities: ${invalid.join(', ')}.` });
  }

  const existingUser = await UserModel.findOne({ _id: id, deleted: false })
    .select('userEthnicities skipUserEthnicities')
    .lean();

  if (!existingUser) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'User not found.' });
  }

  const wasPreviouslyCompleted = existingUser.skipUserEthnicities || (existingUser.userEthnicities?.length || 0) > 0;

  const updatedUser = await UserModel.findOneAndUpdate(
    { _id: id, deleted: false },
    {
      $set: {
        userEthnicities: uniqueEthnicities,
        skipUserEthnicities: !!skipUserEthnicities,
        lastUpdatedAt: new Date(),
      },
      ...(!wasPreviouslyCompleted && { $inc: { profileProgress: PROFILE_PROGRESS_STEP_WEIGHT } }),
    },
    { new: true },
  ).select('userEthnicities skipUserEthnicities profileProgress');

  return ResponseUtility.SUCCESS({
    message: 'Ethnicity updated successfully.',
    data: {
      userId: id,
      userEthnicities: updatedUser.userEthnicities,
      skipUserEthnicities: updatedUser.skipUserEthnicities,
      profileProgress: updatedUser.profileProgress,
    },
  });
};
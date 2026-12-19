import UserModel from './index.js';
import { ResponseUtility } from '../../utility/index.js';
import {
  FIRST_DATE_ACTIVITIES,
  MIN_FIRST_DATE_SELECTIONS,
  MAX_FIRST_DATE_SELECTIONS,
  PROFILE_PROGRESS_STEP_WEIGHT,
} from '../../constants.js';

const validatePreferences = (preferences) => {
  if (!Array.isArray(preferences)) {
    return 'firstDatePreferences must be an array.';
  }
  if (preferences.length < MIN_FIRST_DATE_SELECTIONS) {
    return `Please select at least ${MIN_FIRST_DATE_SELECTIONS} activity.`;
  }
  if (preferences.length > MAX_FIRST_DATE_SELECTIONS) {
    return `You can select a maximum of ${MAX_FIRST_DATE_SELECTIONS} activities.`;
  }
  if (new Set(preferences).size !== preferences.length) {
    return 'Duplicate activities are not allowed.';
  }
  const invalid = preferences.filter((activity) => !FIRST_DATE_ACTIVITIES.includes(activity));
  if (invalid.length) {
    return `Invalid activities: ${invalid.join(', ')}. Valid options are: ${FIRST_DATE_ACTIVITIES.join(', ')}.`;
  }
  return null;
};

export default async ({ id, firstDatePreferences }) => {
  if (!id) {
    throw ResponseUtility.GENERIC_ERR({ code: 401, httpStatus: 401, message: 'User ID missing from authentication context.' });
  }

  if (firstDatePreferences === undefined) {
    throw ResponseUtility.MISSING_PROPS({ message: 'firstDatePreferences is required.' });
  }

  const validationError = validatePreferences(firstDatePreferences);
  if (validationError) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: validationError });
  }

  const user = await UserModel.findOne({ _id: id, deleted: false })
    .select('firstDatePreferences isOnboardingCompleted')
    .lean();

  if (!user) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'User not found.' });
  }

  const wasPreviouslyCompleted = (user.firstDatePreferences?.length || 0) > 0;

  const updatedUser = await UserModel.findOneAndUpdate(
    { _id: id, deleted: false },
    {
      $set: {
        firstDatePreferences,
        isOnboardingCompleted: true,
        updatedOn: new Date(),
        lastUpdatedAt: new Date(),
      },
      ...(!wasPreviouslyCompleted && { $inc: { profileProgress: PROFILE_PROGRESS_STEP_WEIGHT } }),
    },
    { new: true },
  ).select('firstDatePreferences profileProgress isOnboardingCompleted');

  const count = firstDatePreferences.length;

  return ResponseUtility.SUCCESS({
    message: `Great! You've selected ${count} ${count === 1 ? 'activity' : 'activities'} for your first date.`,
    data: {
      firstDatePreferences: updatedUser.firstDatePreferences,
      profileProgress: updatedUser.profileProgress,
      isOnboardingCompleted: updatedUser.isOnboardingCompleted,
    },
  });
};
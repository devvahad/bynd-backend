import UserModel from './index.js';
import { ResponseUtility } from '../../utility/index.js';

export default async ({ id, enable }) => {
  if (!id) {
    throw ResponseUtility.GENERIC_ERR({ code: 401, httpStatus: 401, message: 'User ID is required.' });
  }

  if (typeof enable !== 'boolean') {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'Enable parameter must be a boolean (true/false).' });
  }

  const user = await UserModel.findOne({ _id: id, deleted: false }).select('incognitoMode incognitoEnabledAt').lean();

  if (!user) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'User not found.' });
  }

  if (!!user.incognitoMode === enable) {
    return ResponseUtility.SUCCESS({
      message: `Incognito mode is already ${enable ? 'enabled' : 'disabled'}.`,
      data: { incognitoMode: enable, changedAt: user.incognitoEnabledAt || null },
    });
  }

  const changedAt = enable ? new Date() : null;

  await UserModel.updateOne(
    { _id: id },
    { $set: { incognitoMode: enable, incognitoEnabledAt: changedAt, lastUpdatedAt: new Date() } },
  );

  return ResponseUtility.SUCCESS({
    message: `Incognito mode ${enable ? 'enabled' : 'disabled'} successfully.`,
    data: { incognitoMode: enable, changedAt },
  });
};
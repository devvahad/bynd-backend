import UserModel from './index.js';
import SendEmailVerificationService from './sendEmailVerification.js';
import { ResponseUtility } from '../../utility/index.js';

export default async ({ id }) => {
  if (!id) {
    throw ResponseUtility.GENERIC_ERR({ code: 401, httpStatus: 401, message: 'User ID missing from authentication context.' });
  }

  const user = await UserModel.findOne({ _id: id, deleted: false }).select('email emailVerified').lean();

  if (!user) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'User not found.' });
  }

  if (!user.email) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'No email address found. Please add an email first.' });
  }

  if (user.emailVerified) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'Your email is already verified.' });
  }

  return SendEmailVerificationService({ id, email: user.email });
};
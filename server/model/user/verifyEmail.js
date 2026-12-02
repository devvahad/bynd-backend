import mongoose from 'mongoose';
import UserModel from './index.js';
import { escapeHtml } from '../../services/notificationTemplates.js';
import { APP_NAME, APP_LOGO_URL } from '../../constants.js';

const renderPage = ({ title, message, color = '#2e2e2e', serif = false }) => `<!doctype html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(APP_NAME)}</title>
  <style>
    body { margin: 0; padding: 0; min-height: 100vh; display: flex; justify-content: center; align-items: center; background-color: #fafafa; font-family: Arial, Helvetica, sans-serif; text-align: center; }
    .wrapper { display: flex; flex-direction: column; align-items: center; padding: 24px; }
    .logo img { width: 55px; height: 55px; object-fit: contain; margin-bottom: 20px; }
    h1 { font-size: 22px; margin: 0 0 10px; color: ${color}; font-weight: ${serif ? 400 : 700}; ${serif ? 'font-family: Georgia, serif;' : ''} }
    p { font-size: 16px; color: #666666; margin: 0; }
  </style>
</head>
<body>
  <div class="wrapper">
    ${APP_LOGO_URL ? `<div class="logo"><img src="${escapeHtml(APP_LOGO_URL)}" alt="${escapeHtml(APP_NAME)}" /></div>` : ''}
    <h1>${escapeHtml(title)}</h1>
    ${message ? `<p>${escapeHtml(message)}</p>` : ''}
  </div>
</body>
</html>`;

export default async ({ id, emailToken }) => {
  if (!id || !emailToken || !mongoose.Types.ObjectId.isValid(String(id))) {
    return { status: 400, html: renderPage({ title: 'Invalid verification link.', color: '#d32f2f' }) };
  }

  const user = await UserModel.findOne({ _id: id, emailToken: String(emailToken), deleted: false })
    .select('emailVerified emailTokenDate')
    .lean();

  if (!user) {
    const alreadyVerified = await UserModel.exists({ _id: id, emailVerified: true, deleted: false });
    if (alreadyVerified) {
      return {
        status: 200,
        html: renderPage({ title: 'Email Already Verified', message: 'Your email is already verified.', color: '#4caf50' }),
      };
    }
    return { status: 410, html: renderPage({ title: 'Verification link has expired.' }) };
  }

  if (user.emailVerified) {
    return {
      status: 200,
      html: renderPage({ title: 'Email Already Verified', message: 'Your email is already verified.', color: '#4caf50' }),
    };
  }

  if (user.emailTokenDate && Date.now() > user.emailTokenDate) {
    return {
      status: 410,
      html: renderPage({
        title: 'Verification Link Expired',
        message: `This verification link has expired. Please request a new one from your ${APP_NAME} app settings.`,
        color: '#e1a751',
      }),
    };
  }

  await UserModel.updateOne(
    { _id: id },
    {
      $set: { emailVerified: true, emailVerificationAttempts: 0, lastUpdatedAt: new Date() },
      $unset: { emailToken: 1, emailTokenDate: 1, lastEmailVerificationAttempt: 1 },
    },
  );

  return {
    status: 200,
    html: renderPage({ title: 'Your email address has been verified', color: '#000000', serif: true }),
  };
};
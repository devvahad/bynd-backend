import PromptMongoModel from '../prompt/index.js';
import UserModel from '../user/index.js';
import { ResponseUtility } from '../../utility/index.js';
import {
  PROMPTS, PROFILE_PROGRESS_STEP_WEIGHT, MAX_PROMPTS, MAX_PROMPT_RESPONSE_LENGTH, DUPLICATE_KEY_ERROR_CODE,
} from '../../constants.js';

export const ListPromptsService = async ({ userId }) => {
  try {
    const prompts = await PromptMongoModel.find({ userRef: userId, deleted: false }).sort({ order: 1 });
    return ResponseUtility.SUCCESS({
      data: prompts.map((p) => ({
        _id: p._id,
        promptId: p.promptId,
        promptText: PROMPTS[p.promptId],
        response: p.response,
        order: p.order,
        createdOn: p.createdOn,
        updatedOn: p.updatedOn,
      })),
    });
  } catch (err) {
    throw ResponseUtility.GENERIC_ERR({ error: err.message });
  }
};

export const SkipPromptsService = async ({ id }) => {
  try {
    const deleteResult = await PromptMongoModel.deleteMany({ userRef: id });

    await UserModel.findByIdAndUpdate(id, { $set: { skipPrompts: true } });

    return ResponseUtility.SUCCESS({
      message: 'Prompts section skipped successfully.',
      data: { deletedPrompts: deleteResult.deletedCount },
    });
  } catch (err) {
    throw ResponseUtility.GENERIC_ERR({ error: err.message });
  }
};

export const CompletePromptsStepService = async ({ id }) => {
  try {
    const updatedUser = await UserModel.findOneAndUpdate(
      { _id: id, promptsStepCompleted: false },
      { $inc: { profileProgress: PROFILE_PROGRESS_STEP_WEIGHT }, $set: { promptsStepCompleted: true, lastUpdatedAt: new Date() } },
      { new: true },
    ).select('profileProgress');

    const user = updatedUser || (await UserModel.findById(id).select('profileProgress'));

    if (!user) {
      throw ResponseUtility.GENERIC_ERR({ code: 404, message: 'User not found.' });
    }

    return ResponseUtility.SUCCESS({
      message: 'Prompt step completed successfully.',
      data: { profileProgress: user.profileProgress },
    });
  } catch (err) {
    if (err instanceof Error) {
      throw ResponseUtility.GENERIC_ERR({ error: err.message });
    }
    throw err;
  }
};

const formatPrompt = (prompt) => ({
  _id: prompt._id,
  promptId: prompt.promptId,
  promptText: PROMPTS[prompt.promptId],
  response: prompt.response,
  order: prompt.order,
});

const toInteger = (value) => {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
};

export const AddPromptService = async ({ id, promptId, response, order }) => {
  const pid = toInteger(promptId);
  if (pid === null || !PROMPTS[pid]) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'Invalid prompt ID.' });
  }

  if (typeof response !== 'string' || !response.trim()) {
    throw ResponseUtility.MISSING_PROPS({ message: 'Prompt response is required.' });
  }

  const trimmedResponse = response.trim();
  if (trimmedResponse.length > MAX_PROMPT_RESPONSE_LENGTH) {
    throw ResponseUtility.GENERIC_ERR({
      code: 400,
      httpStatus: 400,
      message: `Response must be ${MAX_PROMPT_RESPONSE_LENGTH} characters or less.`,
    });
  }

  const [existingPrompt, userPromptsCount] = await Promise.all([
    PromptMongoModel.findOne({ userRef: id, promptId: pid, deleted: false }).select('_id').lean(),
    PromptMongoModel.countDocuments({ userRef: id, deleted: false }),
  ]);

  if (existingPrompt) {
    throw ResponseUtility.GENERIC_ERR({ code: 409, httpStatus: 409, message: 'You have already added this prompt.' });
  }

  if (userPromptsCount >= MAX_PROMPTS) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: `You can only add up to ${MAX_PROMPTS} prompts.` });
  }

  const promptOrder = order === undefined || order === null ? userPromptsCount : toInteger(order);
  if (promptOrder === null || promptOrder < 0 || promptOrder >= MAX_PROMPTS) {
    throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: `Order must be between 0 and ${MAX_PROMPTS - 1}.` });
  }

  try {
    await PromptMongoModel.deleteMany({ userRef: id, promptId: pid, deleted: true });

    const now = new Date();
    const newPrompt = await PromptMongoModel.create({
      userRef: id,
      promptId: pid,
      response: trimmedResponse,
      order: promptOrder,
      createdOn: now,
      updatedOn: now,
    });

    await UserModel.findByIdAndUpdate(id, { $set: { skipPrompts: false, lastUpdatedAt: now } });

    return ResponseUtility.SUCCESS({ message: 'Prompt added successfully.', data: formatPrompt(newPrompt) });
  } catch (err) {
    if (err?.code === DUPLICATE_KEY_ERROR_CODE) {
      throw ResponseUtility.GENERIC_ERR({ code: 409, httpStatus: 409, message: 'You have already added this prompt.' });
    }
    throw ResponseUtility.GENERIC_ERR({ message: err.message });
  }
};

export const UpdatePromptService = async ({ id, promptId, response, order }) => {
  if (!promptId) {
    throw ResponseUtility.MISSING_PROPS({ message: 'promptId is required.' });
  }

  const existingPrompt = await PromptMongoModel.findOne({ _id: promptId, userRef: id, deleted: false });
  if (!existingPrompt) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'Prompt not found.' });
  }

  if (response !== undefined) {
    if (typeof response !== 'string' || !response.trim()) {
      throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: 'Prompt response cannot be empty.' });
    }
    if (response.trim().length > MAX_PROMPT_RESPONSE_LENGTH) {
      throw ResponseUtility.GENERIC_ERR({
        code: 400,
        httpStatus: 400,
        message: `Response must be ${MAX_PROMPT_RESPONSE_LENGTH} characters or less.`,
      });
    }
    existingPrompt.response = response.trim();
  }

  if (order !== undefined) {
    const parsedOrder = toInteger(order);
    if (parsedOrder === null || parsedOrder < 0 || parsedOrder >= MAX_PROMPTS) {
      throw ResponseUtility.GENERIC_ERR({ code: 400, httpStatus: 400, message: `Order must be between 0 and ${MAX_PROMPTS - 1}.` });
    }
    existingPrompt.order = parsedOrder;
  }

  existingPrompt.updatedOn = new Date();
  await existingPrompt.save();

  return ResponseUtility.SUCCESS({ message: 'Prompt updated successfully.', data: formatPrompt(existingPrompt) });
};

export const DeletePromptService = async ({ id, promptId }) => {
  if (!promptId) {
    throw ResponseUtility.MISSING_PROPS({ message: 'promptId is required.' });
  }

  const existingPrompt = await PromptMongoModel.findOne({ _id: promptId, userRef: id, deleted: false });
  if (!existingPrompt) {
    throw ResponseUtility.GENERIC_ERR({ code: 404, httpStatus: 404, message: 'Prompt not found.' });
  }

  await PromptMongoModel.deleteMany({ userRef: id, promptId: existingPrompt.promptId, deleted: true });

  existingPrompt.deleted = true;
  existingPrompt.updatedOn = new Date();
  await existingPrompt.save();

  return ResponseUtility.SUCCESS({ message: 'Prompt deleted successfully.' });
};

import { MAX_PROFILE_PERCENTAGE, PROFILE_COMPLETENESS_RULES } from '../constants.js';

const calculateProfilePercentage = (user, promptsCount = 0) => {
  const ctx = { promptsCount };
  const total = PROFILE_COMPLETENESS_RULES.reduce((sum, rule) => (rule.test(user, ctx) ? sum + rule.weight : sum), 0);
  return Math.min(total, MAX_PROFILE_PERCENTAGE);
};

export default calculateProfilePercentage;
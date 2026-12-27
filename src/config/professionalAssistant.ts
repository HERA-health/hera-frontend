export const PROFESSIONAL_ASSISTANT_ENABLED =
  process.env.EXPO_PUBLIC_HERA_AI_ENABLED === 'true' ||
  (__DEV__ && process.env.EXPO_PUBLIC_HERA_AI_ENABLED === undefined);

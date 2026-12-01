import type { TFunction } from 'i18next';
import { validationEn } from './locales/en/validation.ts';

type KnownValidationMessage = keyof typeof validationEn.messages;

const KNOWN_VALIDATION_MESSAGES = new Set<string>(Object.keys(validationEn.messages));

export function translateValidationMessage(
  t: TFunction<'validation'>,
  message: string | undefined,
): string | undefined {
  if (!message) {
    return undefined;
  }
  if (KNOWN_VALIDATION_MESSAGES.has(message)) {
    const key = message as KnownValidationMessage;
    return t(`messages.${key}`, { defaultValue: message });
  }
  return message;
}

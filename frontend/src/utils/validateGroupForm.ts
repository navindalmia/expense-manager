import { getGroupFormStrings } from '../i18n/groupFormStrings';

/** Field errors for the group create/edit forms; an empty object means valid. */
export function validateGroupForm(name: string, description: string): Record<string, string> {
  const strings = getGroupFormStrings();
  const errors: Record<string, string> = {};

  if (!name.trim()) {
    errors.name = strings.nameRequired;
  }

  if (name.trim().length > 100) {
    errors.name = strings.nameTooLong;
  }

  if (description.trim().length > 500) {
    errors.description = strings.descriptionTooLong;
  }

  return errors;
}

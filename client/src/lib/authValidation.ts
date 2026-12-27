export type FieldErrors = Partial<Record<'userName', string>>;

export function validateProfileForm(userName: string): FieldErrors {
  const name = userName.trim();
  if (!name) return { userName: 'Имя не может быть пустым.' };
  if (name.length > 20) return { userName: 'Не более 20 символов.' };
  return {};
}

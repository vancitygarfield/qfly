export const demoDispatcher = Object.freeze({ email: 'dispatch@qfly.test', password: 'DispatchDemo24!' });

export function emailAddress(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw Error('Введите корректный email.');
  }
  return email;
}

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
    throw Error('Пароль должен содержать от 8 до 128 символов.');
  }
  return value;
}

export function profileFields(data) {
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
  const address = typeof data.address === 'string' ? data.address.trim() : '';
  if (name.length < 2 || name.length > 100) throw Error('Введите имя длиной от 2 до 100 символов.');
  if (phone && !/^\+?[\d\s()-]{7,22}$/.test(phone)) throw Error('Проверьте номер телефона.');
  if (address.length > 200) throw Error('Адрес должен содержать до 200 символов.');
  return { name, phone, address };
}

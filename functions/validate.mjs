// 输入规范化与有界校验。纯函数，不触碰数据库。
import { AppError } from './http.mjs';

export const USERNAME_MIN_CHARS = 3;
export const USERNAME_MAX_CHARS = 32;
export const PASSWORD_MIN_CHARS = 10;
export const PASSWORD_MAX_BYTES = 256;
export const WEAK_PASSWORDS = new Set([
  '123456', '1234567', '12345678', '123456789', '000000', '111111',
  'password', 'password1', 'password123', 'admin', 'admin123', 'qwerty',
]);
export const DISPLAY_NAME_MAX_CHARS = 40;
export const NOTE_MAX_CHARS = 20000;
export const REASON_MAX_CHARS = 500;
export const COMMENT_MAX_CHARS = 4000;
export const TITLE_MAX_CHARS = 300;

export const CATEGORIES = [
  '动物发声与识别对象',
  '检测、分类与个体识别',
  '音频表征与预训练',
  '数据、标注与基准',
  '评估、泛化与校准',
  '录音系统、信号处理与工程部署',
  '生态、行为与保护应用',
  '综述与研究指南',
];

export function canonicalUsername(raw) {
  if (typeof raw !== 'string') throw new AppError('invalid_username', 400);
  const canonical = raw.trim().toLowerCase();
  if (canonical.length < USERNAME_MIN_CHARS || canonical.length > USERNAME_MAX_CHARS) {
    throw new AppError('invalid_username', 400);
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(canonical)) throw new AppError('invalid_username', 400);
  return canonical;
}

export function validatePassword(raw) {
  if (typeof raw !== 'string') throw new AppError('invalid_password', 400);
  if ([...raw].length < PASSWORD_MIN_CHARS) throw new AppError('invalid_password', 400);
  if (new TextEncoder().encode(raw).length > PASSWORD_MAX_BYTES) throw new AppError('invalid_password', 400);
  if (WEAK_PASSWORDS.has(raw.toLowerCase())) throw new AppError('invalid_password', 400);
  return raw;
}

export function validateDisplayName(raw) {
  if (typeof raw !== 'string') throw new AppError('invalid_input', 400);
  const name = raw.trim();
  if (!name || [...name].length > DISPLAY_NAME_MAX_CHARS) throw new AppError('invalid_input', 400);
  return name;
}

export function boundedText(raw, maxChars, code = 'invalid_input') {
  if (typeof raw !== 'string') throw new AppError(code, 400);
  const text = raw.trim();
  if (!text || [...text].length > maxChars) throw new AppError(code, 400);
  return text;
}

export function optionalText(raw, maxChars) {
  if (raw == null || raw === '') return '';
  if (typeof raw !== 'string' || [...raw].length > maxChars) throw new AppError('invalid_input', 400);
  return raw.trim();
}

export function validateTitle(raw) {
  return boundedText(raw, TITLE_MAX_CHARS);
}

export function isUuid(value) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}

export function oneOf(value, allowed, code = 'invalid_input') {
  if (!allowed.includes(value)) throw new AppError(code, 400);
  return value;
}
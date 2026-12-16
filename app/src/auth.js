'use strict';
// API トークンの確認（Authorization: Bearer <token>）。
// トークンの値は保存せず、SHA-256 を api_tokens と照らし合わせる。
const crypto = require('crypto');
const { ApiToken } = require('./db');

const BEARER = /^Bearer ([A-Za-z0-9._~+/-]{8,200})$/;

function sha256(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

// 有効なトークンなら api_tokens の行を、そうでなければ null を返す
async function lookupToken(header) {
  const m = BEARER.exec(typeof header === 'string' ? header : '');
  if (!m) return null;
  const token = await ApiToken.findOne({ token_sha256: sha256(m[1]), active: true }).lean();
  return token || null;
}

module.exports = { lookupToken, sha256 };

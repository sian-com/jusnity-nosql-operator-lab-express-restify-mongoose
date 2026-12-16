'use strict';
// 一覧・個別取得の選択肢（query・populate・select・sort・limit・skip）を、
// URL の問い合わせ文字列から作る。
//
//   ?query={"dept":"営業部"}                 … JSON の文字列
//   ?query[dept]=営業部                      … ブラケット記法（Express 4 の既定の解析でオブジェクトになる）
//   ?populate=members                        … 参照先の取り込み
//   ?populate={"path":"members","match":{…}} … 取り込む参照先の絞り込み（match）

class BadRequest extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const MAX_LIMIT = 100;
const MAX_POPULATE_DEPTH = 3;

// 文字列なら JSON として解析する。ブラケット記法の値はすでにオブジェクトなのでそのまま使う
function parseJsonOrValue(raw) {
  return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function parseFilter(raw, options) {
  let filter;
  try {
    filter = parseJsonOrValue(raw);
  } catch {
    throw new BadRequest('invalid_json_query');
  }
  if (!isPlainObject(filter)) throw new BadRequest('invalid_json_query');
  // 部分一致（正規表現）の検索を許さない設定（allowRegex: false）のときの検査。
  // 受け取った値を文字列にして "$regex" を含むかだけを見る
  if (!options.allowRegex && `${raw}`.toLowerCase().includes('$regex')) {
    throw new BadRequest('invalid_json_query');
  }
  return filter;
}

function toPopulateOption(item, depth) {
  if (depth > MAX_POPULATE_DEPTH) throw new BadRequest('invalid_json_populate');
  if (typeof item === 'string' && item) return { path: item };
  if (!isPlainObject(item) || typeof item.path !== 'string' || !item.path) {
    throw new BadRequest('invalid_json_populate');
  }
  const out = { path: item.path };
  if (item.match !== undefined) {
    if (!isPlainObject(item.match)) throw new BadRequest('invalid_json_populate');
    out.match = item.match; // 取り込む参照先の絞り込み（問い合わせのオブジェクト）
  }
  if (item.select !== undefined) {
    if (typeof item.select !== 'string') throw new BadRequest('invalid_json_populate');
    out.select = item.select;
  }
  if (item.populate !== undefined) {
    const nested = Array.isArray(item.populate) ? item.populate : [item.populate];
    out.populate = nested.map((n) => toPopulateOption(n, depth + 1));
  }
  return out;
}

function parsePopulate(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    const t = raw.trim();
    if (t.startsWith('{') || t.startsWith('[')) {
      try {
        value = JSON.parse(t);
      } catch {
        throw new BadRequest('invalid_json_populate');
      }
    } else {
      value = t.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0) throw new BadRequest('invalid_json_populate');
  return list.map((item) => toPopulateOption(item, 1));
}

function parseIntParam(raw, name, min, max) {
  if (typeof raw !== 'string' || !/^\d{1,6}$/.test(raw)) throw new BadRequest(`invalid_${name}`);
  const n = Number(raw);
  if (n < min || n > max) throw new BadRequest(`invalid_${name}`);
  return n;
}

function parseListOptions(rawQuery, options) {
  const out = { query: null, populate: [], select: null, sort: null, limit: 50, skip: 0 };
  if (rawQuery.query !== undefined) out.query = parseFilter(rawQuery.query, options);
  if (rawQuery.populate !== undefined) out.populate = parsePopulate(rawQuery.populate);
  if (rawQuery.select !== undefined) {
    if (typeof rawQuery.select !== 'string') throw new BadRequest('invalid_select');
    out.select = rawQuery.select.split(',').map((s) => s.trim()).filter(Boolean).join(' ');
  }
  if (rawQuery.sort !== undefined) {
    if (typeof rawQuery.sort !== 'string' || !/^-?[A-Za-z_]{1,40}$/.test(rawQuery.sort)) {
      throw new BadRequest('invalid_sort');
    }
    out.sort = rawQuery.sort;
  }
  if (rawQuery.limit !== undefined) out.limit = parseIntParam(rawQuery.limit, 'limit', 1, MAX_LIMIT);
  if (rawQuery.skip !== undefined) out.skip = parseIntParam(rawQuery.skip, 'skip', 0, 100000);
  return out;
}

module.exports = { BadRequest, parseListOptions };

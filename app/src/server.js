'use strict';
// 教材用の最小の社員名簿 REST API（架空データ・127.0.0.1 の演習環境専用）
const express = require('express');
const { mongoose, connectWithRetry, Member, Team, LabMeta } = require('./db');
const { lookupToken } = require('./auth');
const { BadRequest, parseListOptions } = require('./listOptions');

const SERVICE = 'jusnity-nosql-operator-lab';
const VARIANT = 'vulnerable-main';
const PORT = 3000;

const app = express();
app.disable('x-powered-by');
// Express 4 の既定の問い合わせ解析（extended）：query[dept][$ne]=x は {dept: {$ne: "x"}} になる
app.set('query parser', 'extended');

app.get('/ready', async (req, res) => {
  try {
    const meta = await LabMeta.findById('seed').lean();
    const members = await Member.estimatedDocumentCount();
    if (!meta || members < 1) return res.status(503).json({ service: SERVICE, variant: VARIANT, seed: null });
    return res.json({ service: SERVICE, variant: VARIANT, seed: meta.seed });
  } catch {
    return res.status(503).json({ service: SERVICE, variant: VARIANT, seed: null });
  }
});

// 自分のトークンの確認（ここだけはトークンを確かめる）
app.get('/api/v1/whoami', async (req, res, next) => {
  try {
    const token = await lookupToken(req.get('authorization'));
    if (!token) return res.status(401).json({ error: 'authentication_required' });
    return res.json({ label: token.label, scopes: token.scopes });
  } catch (err) {
    return next(err);
  }
});

function sendError(res, err) {
  if (err instanceof BadRequest) return res.status(400).json({ error: err.code });
  // 問い合わせの実行時の誤り（型変換・未知の演算子など）も 400 にする
  return res.status(400).json({ error: 'query_failed' });
}

// 応答に出さない項目（options.private）を外して返す
function toPublic(doc, options) {
  const obj = doc.toJSON();
  for (const key of options.private) delete obj[key];
  return obj;
}

function applyOptions(q, opts) {
  if (opts.select) q.select(opts.select);
  for (const p of opts.populate) q.populate(p);
  return q;
}

// モデルを REST の一覧・個別取得として公開する。
// options.access（認証・認可のミドルウェア）を渡さなければ、誰でも呼べる。
function serveModel(router, name, Model, options) {
  const accessMiddleware = options.access ? [options.access] : [];

  router.get(`/api/v1/${name}`, ...accessMiddleware, async (req, res) => {
    let opts;
    try {
      opts = parseListOptions(req.query, options);
    } catch (err) {
      return sendError(res, err);
    }
    try {
      const q = Model.find();
      if (opts.query) q.where(opts.query); // 受け取った問い合わせをそのまま渡す
      applyOptions(q, opts);
      if (opts.sort) q.sort(opts.sort);
      q.skip(opts.skip).limit(opts.limit);
      const docs = await q.exec();
      return res.json(docs.map((d) => toPublic(d, options)));
    } catch (err) {
      return sendError(res, err);
    }
  });

  router.get(`/api/v1/${name}/:id`, ...accessMiddleware, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'invalid_id' });
    let opts;
    try {
      opts = parseListOptions(req.query, options);
    } catch (err) {
      return sendError(res, err);
    }
    try {
      const doc = await applyOptions(Model.findById(req.params.id), opts).exec();
      if (!doc) return res.status(404).json({ error: 'not_found' });
      return res.json(toPublic(doc, options));
    } catch (err) {
      return sendError(res, err);
    }
  });
}

const restOptions = {
  allowRegex: false, // 部分一致（正規表現）の検索は使わせない
  private: [], // 応答から外す項目（未設定）
};
serveModel(app, 'members', Member, restOptions);
serveModel(app, 'teams', Team, restOptions);

app.use((req, res) => res.status(404).json({ error: 'not_found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err && err.message);
  res.status(500).json({ error: 'internal_error' });
});

connectWithRetry(process.env.MONGO_URL)
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`${SERVICE} (${VARIANT}) listening on ${PORT}`));
  })
  .catch((err) => {
    console.error(`database connection failed: ${err.message}`);
    process.exit(1);
  });

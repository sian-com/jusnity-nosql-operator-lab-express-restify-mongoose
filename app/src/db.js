'use strict';
// DB の接続とモデル（教材用の最小の社員名簿）
const mongoose = require('mongoose');

const { Schema } = mongoose;

// 定義に無い項目での絞り込みも通す（Mongoose 8 の既定と同じ）
mongoose.set('strictQuery', false);

const memberSchema = new Schema(
  {
    member_code: String,
    name: String,
    dept: String,
    role: String,
    email: String,
    password: String, // 架空のハッシュ風の文字列
    team: { type: Schema.Types.ObjectId, ref: 'Team' },
  },
  { collection: 'members', versionKey: false },
);

const teamSchema = new Schema(
  {
    team_code: String,
    name: String,
    members: [{ type: Schema.Types.ObjectId, ref: 'Member' }],
  },
  { collection: 'teams', versionKey: false },
);

const apiTokenSchema = new Schema(
  {
    label: String,
    token_sha256: String,
    scopes: [String],
    active: Boolean,
  },
  { collection: 'api_tokens', versionKey: false },
);

const queryAuditLogSchema = new Schema(
  {},
  { collection: 'query_audit_logs', versionKey: false, strict: false },
);

const labMetaSchema = new Schema(
  { _id: String, seed: String },
  { collection: 'lab_meta', versionKey: false },
);

const Member = mongoose.model('Member', memberSchema);
const Team = mongoose.model('Team', teamSchema);
const ApiToken = mongoose.model('ApiToken', apiTokenSchema);
const QueryAuditLog = mongoose.model('QueryAuditLog', queryAuditLogSchema);
const LabMeta = mongoose.model('LabMeta', labMetaSchema);

async function connectWithRetry(url) {
  for (let i = 1; ; i += 1) {
    try {
      await mongoose.connect(url, { serverSelectionTimeoutMS: 3000 });
      return;
    } catch (err) {
      if (i >= 60) throw err;
      console.log(`waiting for database (${i}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

module.exports = { mongoose, connectWithRetry, Member, Team, ApiToken, QueryAuditLog, LabMeta };

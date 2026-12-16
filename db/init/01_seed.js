// 教材用の架空データ（初回起動時に1回だけ流れる）。実在の人物・組織・認証情報ではない。
const labDb = db.getSiblingDB("lab_directory");

// アプリ用の DB 利用者（この DB の読み書きだけ）
labDb.createUser({
  user: "lab_app",
  pwd: "lab_app_demo_pass",
  roles: [{ role: "readWrite", db: "lab_directory" }],
});

const teams = [
  { _id: ObjectId("65a000000000000000000001"), team_code: "T-01", name: "営業チーム" },
  { _id: ObjectId("65a000000000000000000002"), team_code: "T-02", name: "開発チーム" },
  { _id: ObjectId("65a000000000000000000003"), team_code: "T-03", name: "総務チーム" },
];

// password は架空のハッシュ風の文字列（演習用。どこにも使われていない値）
const members = [
  { _id: ObjectId("65b000000000000000000001"), member_code: "M-001", name: "山田 太郎", dept: "営業部", role: "lead", email: "taro.yamada@example.invalid", password: "demo-hash$v1$3c9e41a7d2b05f68", team: teams[0]._id },
  { _id: ObjectId("65b000000000000000000002"), member_code: "M-002", name: "佐藤 花子", dept: "営業部", role: "member", email: "hanako.sato@example.invalid", password: "demo-hash$v1$8a17f0c3e95b2d46", team: teams[0]._id },
  { _id: ObjectId("65b000000000000000000003"), member_code: "M-003", name: "鈴木 一郎", dept: "開発部", role: "lead", email: "ichiro.suzuki@example.invalid", password: "demo-hash$v1$f24b6d903a7ce158", team: teams[1]._id },
  { _id: ObjectId("65b000000000000000000004"), member_code: "M-004", name: "高橋 美咲", dept: "開発部", role: "member", email: "misaki.takahashi@example.invalid", password: "demo-hash$v1$5e0c8b2f7d41a963", team: teams[1]._id },
  { _id: ObjectId("65b000000000000000000005"), member_code: "M-005", name: "田中 次郎", dept: "総務部", role: "lead", email: "jiro.tanaka@example.invalid", password: "demo-hash$v1$b7d3195e0fa2c84d", team: teams[2]._id },
  { _id: ObjectId("65b000000000000000000006"), member_code: "M-006", name: "伊藤 さくら", dept: "総務部", role: "member", email: "sakura.ito@example.invalid", password: "demo-hash$v1$0d6a2e8c4b97f135", team: teams[2]._id },
];

teams[0].members = [members[0]._id, members[1]._id];
teams[1].members = [members[2]._id, members[3]._id];
teams[2].members = [members[4]._id, members[5]._id];

labDb.teams.insertMany(teams);
labDb.members.insertMany(members);

// API トークン（値そのものは保存せず SHA-256 だけを持つ）。どれも教材用の固定値
//   lab-token-viewer-0001  … 名簿の閲覧用（有効）
//   lab-token-viewer-0000  … 名簿の閲覧用の旧トークン（入れ替え済みで無効）
//   lab-token-metrics-0001 … 別用途（稼働状況の参照用）のトークン
labDb.api_tokens.insertMany([
  { label: "directory-viewer", token_sha256: "7525171dc01028659614df0b68129705077b31094f615a12eaf006432457b320", scopes: ["directory:read"], active: true },
  { label: "directory-viewer-retired", token_sha256: "a3192352e9b9e15370c352e123a80762fc2cf970120f04c5783cc6311fae5c25", scopes: ["directory:read"], active: false },
  { label: "metrics-reader", token_sha256: "4103337209d558875cac8fe89ec43892c54fba88dd009e8f4098275f698d233a", scopes: ["metrics:read"], active: true },
]);
labDb.api_tokens.createIndex({ token_sha256: 1 }, { unique: true });

// 拒否した問い合わせの記録用（修正前のアプリは何も書かない）
labDb.createCollection("query_audit_logs");

labDb.lab_meta.insertOne({ _id: "seed", seed: "directory-v1" });

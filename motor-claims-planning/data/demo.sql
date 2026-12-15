-- Run once against an empty, disposable SQLite file. All people and policies are invented.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE actors (
  id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('customer','officer','garage')), label TEXT NOT NULL
);
INSERT INTO actors VALUES
 ('C1','customer','Demo Father'),('C2','customer','Demo Neighbour'),
 ('O1','officer','Officer Blue'),('O2','officer','Officer Green'),
 ('G1','garage','Demo Glass & Body'),('G2','garage','Demo Repairs');
CREATE TABLE credentials (
  actor_id TEXT PRIMARY KEY REFERENCES actors, username TEXT NOT NULL UNIQUE,
  salt_hex TEXT NOT NULL, hash_hex TEXT NOT NULL
);
CREATE TABLE sessions (
  token_sha256 TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES actors, expires_at TEXT NOT NULL
);
INSERT INTO credentials VALUES ('C1','father','917c834cbd08b603a629270d47b3aedd','b7ca7f99c3c71b1ef96a3fc223d1ee4399cfde11ac89550af56a751cedcd8f48d56ef998315ad8f8fe3259179bc87f33ae1e0a392506c97b271160d0bf66e715');
INSERT INTO credentials VALUES ('C2','neighbour','ce07d575573b8ad2559580590171c42e','91e47660f522504eee34094ebc41b7a2364adc1888a0a9f9be5e537b14829224f0f01fb4aa3a4244fc819d3b67764f7fd495123328e694fed6b33850c3cc2226');
INSERT INTO credentials VALUES ('O1','officer.blue','2fa2730e88cbd6b796a6b367df86fa94','f4ef411758dc95d1d378b2fa2ec84f51240f1273f3bf5b28ea81019f74eb7aea472c559563d7ff258ca3984a220633e46e703c07c91c3fa7d61f32f2f6347f87');
INSERT INTO credentials VALUES ('O2','officer.green','81d06d78c862d100fd1dccfae36092be','89d7ee69c0f53d999c78e154409c454adfe613fef576ad4d2a6ad92d981bde07a00ba969277fc80ec0cfd06a86e982e61b756e4133494a6ebd382600bdd7450c');
INSERT INTO credentials VALUES ('G1','garage.glass','95782754e613f3c11c7acdc4e51d4f82','3b8f25996e4331d4bd9784043662e5438057c7085ec216768e1a48169dbf61ca6061f54508eccbe8e62878de76dc7ad1edff2dcfc42dd69f5670a026534bf067');
INSERT INTO credentials VALUES ('G2','garage.repair','0c02efd2fc79dc02a0b6357abc6881a3','80b37109ab990fd0e16fa2f0e1f6628ba0fbdc8743f4255b81e0e0ce272034d0ef7a34d55701854f1dd378d5e940328dd021b6cc41234880c38690e94f6df675');
CREATE TABLE policies (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES actors, vehicle TEXT NOT NULL,
  valid_from TEXT NOT NULL, valid_through TEXT NOT NULL, collision INTEGER NOT NULL, glass INTEGER NOT NULL,
  driver_rule TEXT NOT NULL CHECK(driver_rule IN ('permitted','holder_only'))
);
INSERT INTO policies VALUES
 ('P1','C1','DEMO-CAR-A','2026-01-01','2026-12-31',1,1,'permitted'),
 ('P2','C1','DEMO-CAR-B','2026-01-01','2026-12-31',1,0,'holder_only'),
 ('P3','C2','DEMO-CAR-C','2026-01-01','2026-12-31',1,1,'permitted');
-- Synthetic starter product copied into a newly registered customer's own policy.
CREATE TABLE signup_product (
  code TEXT PRIMARY KEY, valid_from TEXT NOT NULL, valid_through TEXT NOT NULL,
  collision INTEGER NOT NULL, glass INTEGER NOT NULL, driver_rule TEXT NOT NULL
);
INSERT INTO signup_product VALUES ('START-MOTOR','2026-01-01','2026-12-31',1,1,'permitted');
CREATE TABLE drafts (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES actors, version INTEGER NOT NULL DEFAULT 1,
  policy_id TEXT REFERENCES policies, incident_type TEXT CHECK(incident_type IN ('collision','windscreen')),
  occurred_at TEXT, location TEXT, description TEXT, driver_name TEXT, driver_relation TEXT
  CHECK(driver_relation IN ('holder','other')), permission TEXT CHECK(permission IN ('yes','no','unknown')),
  drivable TEXT CHECK(drivable IN ('yes','no','unknown')), created_at TEXT NOT NULL
);
CREATE TABLE photos (
  id TEXT PRIMARY KEY, draft_id TEXT NOT NULL REFERENCES drafts, media_type TEXT NOT NULL, bytes BLOB NOT NULL
);
CREATE TABLE claims (
  id TEXT PRIMARY KEY, draft_id TEXT NOT NULL UNIQUE REFERENCES drafts,
  status TEXT NOT NULL CHECK(status IN ('submitted','in_review','info_requested','approved','rejected')),
  version INTEGER NOT NULL DEFAULT 1, officer_id TEXT REFERENCES actors, garage_id TEXT REFERENCES actors,
  priority TEXT NOT NULL CHECK(priority IN ('high','normal')), submitted_at TEXT NOT NULL
);
CREATE TABLE requests (
  id TEXT PRIMARY KEY, claim_id TEXT NOT NULL REFERENCES claims, question TEXT NOT NULL, answer TEXT
);
CREATE UNIQUE INDEX one_open_request ON requests(claim_id) WHERE answer IS NULL;
CREATE TABLE estimates (
  claim_id TEXT PRIMARY KEY REFERENCES claims, garage_id TEXT NOT NULL REFERENCES actors,
  amount_sen INTEGER NOT NULL CHECK(amount_sen>0), note TEXT NOT NULL
);
CREATE TABLE events (
  seq INTEGER PRIMARY KEY, claim_id TEXT NOT NULL REFERENCES claims, kind TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES actors, at TEXT NOT NULL, from_status TEXT, to_status TEXT, detail TEXT NOT NULL
);
-- Officer queue has two pending items; the older, drivable glass case ranks second.
INSERT INTO drafts VALUES
 ('D10','C1',1,'P1','windscreen','2026-12-14T00:30:00Z','Demo Bay 1','Small glass chip','Demo Father','holder',NULL,'yes','2026-12-14T01:00:00Z'),
 ('D11','C2',1,'P3','collision','2026-12-14T02:00:00Z','Demo Bay 2','Front wheel damaged','Demo Neighbour','holder',NULL,'no','2026-12-14T02:10:00Z');
INSERT INTO claims VALUES
 ('CL10','D10','submitted',1,NULL,NULL,'normal','2026-12-14T01:05:00Z'),
 ('CL11','D11','submitted',1,NULL,NULL,'high','2026-12-14T02:15:00Z');
INSERT INTO events(claim_id,kind,actor_id,at,from_status,to_status,detail) VALUES
 ('CL10','submitted','C1','2026-12-14T01:05:00Z',NULL,'submitted','Report submitted'),
 ('CL11','submitted','C2','2026-12-14T02:15:00Z',NULL,'submitted','Report submitted');
COMMIT;

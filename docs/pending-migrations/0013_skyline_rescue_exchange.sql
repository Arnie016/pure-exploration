-- Local draft, deliberately outside automatic migrations. Requires approved transactional maintenance.
-- Rebuild constraints while retaining all request IDs and applied markers.
CREATE TABLE skyline_coin_buys_rescue (
 member TEXT NOT NULL REFERENCES skyline_members(id), request_id TEXT NOT NULL,
 item TEXT NOT NULL CHECK(item IN ('net','smoke','rescue_kit')),
 price INTEGER NOT NULL CHECK((item='net' AND price=200) OR (item='smoke' AND price=150) OR (item='rescue_kit' AND price=700)),
 applied INTEGER NOT NULL DEFAULT 0 CHECK(applied IN (0,1)), created INTEGER NOT NULL,
 PRIMARY KEY(member,request_id)
);
INSERT INTO skyline_coin_buys_rescue SELECT * FROM skyline_coin_buys_v2;
DROP TABLE skyline_coin_buys_v2;
ALTER TABLE skyline_coin_buys_rescue RENAME TO skyline_coin_buys_v2;
CREATE TABLE skyline_production_coin_buys_rescue (
 member TEXT NOT NULL REFERENCES skyline_production_members(id), request_id TEXT NOT NULL,
 item TEXT NOT NULL CHECK(item IN ('net','smoke','rescue_kit')),
 price INTEGER NOT NULL CHECK((item='net' AND price=200) OR (item='smoke' AND price=150) OR (item='rescue_kit' AND price=700)),
 applied INTEGER NOT NULL DEFAULT 0 CHECK(applied IN (0,1)), created INTEGER NOT NULL,
 PRIMARY KEY(member,request_id)
);
INSERT INTO skyline_production_coin_buys_rescue SELECT * FROM skyline_production_coin_buys_v2;
DROP TABLE skyline_production_coin_buys_v2;
ALTER TABLE skyline_production_coin_buys_rescue RENAME TO skyline_production_coin_buys_v2;

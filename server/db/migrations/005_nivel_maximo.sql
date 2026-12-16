ALTER TABLE games DROP CONSTRAINT games_level_check;
ALTER TABLE games ADD CONSTRAINT games_level_check CHECK (level BETWEEN 1 AND 20);

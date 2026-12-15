-- Los jugadores existentes ya consumieron su oportunidad.
ALTER TABLE players ADD COLUMN replay_allowed boolean NOT NULL DEFAULT false;

CREATE TABLE game_attempts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id integer NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  game_id integer UNIQUE REFERENCES games (id),
  result jsonb,
  revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

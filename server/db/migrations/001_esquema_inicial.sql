-- Esquema inicial de Huellas mágicas de Navidad.

-- Jugadores. El nombre es único sin distinguir mayúsculas ("Ana" y "ana" son la misma persona).
CREATE TABLE players (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        varchar(24) NOT NULL CHECK (char_length(btrim(name)) > 0),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX players_name_lower_key ON players (lower(name));

-- Partidas guardadas.
CREATE TABLE games (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id    integer NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  score        integer NOT NULL CHECK (score >= 0),
  max_combo    integer NOT NULL DEFAULT 0 CHECK (max_combo >= 0),
  hits         integer NOT NULL DEFAULT 0 CHECK (hits >= 0),
  level        smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 12),
  duration_ms  integer NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  input_mode   varchar(10) NOT NULL DEFAULT 'mouse' CHECK (input_mode IN ('mouse', 'touch', 'camera')),
  played_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX games_player_best_idx ON games (player_id, score DESC, played_at);
CREATE INDEX games_played_at_idx ON games (played_at);
CREATE INDEX games_score_idx ON games (score DESC, played_at);

-- Mensajes que aparecen al atrapar huellas (se pueden editar sin tocar el código).
CREATE TABLE christmas_messages (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  emoji       varchar(16) NOT NULL,
  title       varchar(80) NOT NULL,
  body        varchar(280) NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

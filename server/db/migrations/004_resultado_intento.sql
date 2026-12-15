-- Algunas bases aplicaron 003 antes de que incluyera el resultado del intento.
ALTER TABLE game_attempts ADD COLUMN IF NOT EXISTS result jsonb;

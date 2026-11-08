-- game_options.format was first created as "PitchSize"; it belongs on "MatchFormat".
-- Conditional so databases that already ran the earlier, edited version of the create migration stay valid.
DO $$
BEGIN
  IF (SELECT udt_name FROM information_schema.columns
      WHERE table_name = 'game_options' AND column_name = 'format') = 'PitchSize' THEN
    ALTER TABLE "game_options" ALTER COLUMN "format" TYPE "MatchFormat" USING "format"::text::"MatchFormat";
  END IF;
END $$;

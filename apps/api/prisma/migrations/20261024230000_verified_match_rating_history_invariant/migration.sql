-- Migration: 20261024230000_verified_match_rating_history_invariant
--
-- Data Invariant:
-- Every VERIFIED match in FootConnect must have either ZERO or TWO rating histories, NEVER ONE.
--
-- State semantics:
--   - 0 rating histories: A repairable pre-application state.
--     The match result is marked VERIFIED (e.g. unanimous captain consensus or deadline auto-verification),
--     but the rating delta transaction has not yet completed or was interrupted before ratings were written.
--     This state is non-fatal and safely repairable by invoking ratingsService.applyVerifiedResult or admin replay.
--   - 2 rating histories: Fully applied atomic state.
--     Exactly one RatingHistory row for the home team and one for the away team, reflecting zero-sum delta.
--   - 1 rating history (or > 2): Fatal invariant violation.
--     Represents an atomicity failure or corrupted partial write.
--
-- Data invariant verification check:
DO $$
DECLARE
    v_violation_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO v_violation_count
    FROM (
        SELECT m.id, COUNT(rh.id) AS history_count
        FROM matches m
        LEFT JOIN rating_histories rh ON rh."matchId" = m.id
        WHERE m.status = 'VERIFIED'
        GROUP BY m.id
        HAVING COUNT(rh.id) NOT IN (0, 2)
    ) violations;

    IF v_violation_count > 0 THEN
        RAISE EXCEPTION 'Data invariant violation: found % VERIFIED match(es) with neither 0 nor 2 rating histories', v_violation_count;
    END IF;
END $$;

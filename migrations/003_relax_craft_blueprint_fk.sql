-- API-sourced recipes use stable external IDs that are not always
-- persisted in blueprints; craft history already snapshots the name.
alter table craft_completions
  drop constraint if exists craft_completions_blueprint_id_fkey;

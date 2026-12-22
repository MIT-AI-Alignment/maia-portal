-- When a forecasting question was asked, so Home's feed can place it. Questions from before this have none.
alter table portal.questions add column if not exists at text;

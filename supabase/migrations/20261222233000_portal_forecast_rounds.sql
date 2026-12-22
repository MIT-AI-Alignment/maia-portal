-- Forecasting rounds: questions answered with a number or a date as well as yes or no, and a range with each answer.
alter table portal.questions add column if not exists round text, add column if not exists ask jsonb,
	add column if not exists answer double precision, add column if not exists today text, add column if not exists settles text;
alter table portal.forecasts add column if not exists low double precision, add column if not exists high double precision;
